import type { ExtractedTweet, MediaItem, QuotedTweet } from '../../shared/types';

const EXACT_AD_TEXT_RE = /^(Ad|Promoted|Sponsored|广告|推广|赞助|プロモーション)$/i;
const SOCIAL_AD_RE = /(Promoted|Sponsored|广告|推广|赞助|プロモーション)/i;
const ARIA_AD_RE = /(?:^|\s)(Promoted|Sponsored|Ad)(?:\s|$)|(广告|推广|赞助)/i;

const TRANSLATION_OVERLAY_SELECTOR = [
  '.immersive-translate-target-wrapper',
  '.immersive-translate-target-inner',
  '[data-immersive-translate-translation-element-mark]',
  '[data-imt-trans]',
].join(', ');

/**
 * X (Twitter) 2026 DOM Extractor
 *
 * Adapted and modernized from mu-zi-lee/thattweet-vite's DomExtractor:
 * - Fixes canonical /status/<id> URL extraction (ignores /photo/N, /analytics, quoted links)
 * - Extracts exact publication timestamp from <time datetime="...">
 * - Adapts to 2026 X Chinese/English aria-labels (转帖/喜欢次数/书签/查看) & unlike/unretweet states
 * - Handles 2026 ScrollSnap-SwipeableList multi-photo carousels and upgrades image quality to name=large
 * - Strips Immersive Translate overlays & preserves inline Twemoji alt text
 * - Separates main tweet fields from embedded quote tweets
 */
export class DomExtractor {
  /**
   * Detect promoted / ad tweets without false-positiving on regular tweet copy.
   */
  static isAdvertisement(articleElement: Element): boolean {
    const socialContext = articleElement.querySelector('[data-testid="socialContext"]');
    if (socialContext) {
      const text = socialContext.textContent?.trim() || '';
      if (EXACT_AD_TEXT_RE.test(text) || SOCIAL_AD_RE.test(text)) {
        return true;
      }
    }

    const ariaCandidates = articleElement.querySelectorAll('[aria-label]');
    for (const el of ariaCandidates) {
      if (el.closest('[data-testid="tweetText"]')) continue;
      const label = el.getAttribute('aria-label')?.trim() || '';
      if (ARIA_AD_RE.test(label) && !/add/i.test(label)) {
        return true;
      }
    }

    // 2026 X Home ads render an exact "Ad" / "广告" / "推广" span in the tweet header row,
    // outside tweetText and card.wrapper.
    const spans = articleElement.querySelectorAll('span');
    for (const span of spans) {
      if (
        span.closest('[data-testid="tweetText"]') ||
        span.closest('[data-testid="card.wrapper"]') ||
        span.closest('[data-testid="User-Name"]')
      ) {
        continue;
      }
      const text = span.textContent?.trim() || '';
      if (EXACT_AD_TEXT_RE.test(text)) {
        return true;
      }
    }

    const hasPlacementTracking = !!articleElement.querySelector('[data-testid="placementTracking"]');
    const hasTime = !!articleElement.querySelector('time');
    if (hasPlacementTracking && !hasTime) {
      return true;
    }

    return false;
  }

  /**
   * Locate embedded quote tweet container (if present) so main tweet selectors do not mix fields.
   */
  static findQuoteContainer(articleElement: Element): Element | null {
    const explicitQuote = articleElement.querySelector('[data-testid="quoteTweet"]');
    if (explicitQuote) return explicitQuote;

    const candidates = articleElement.querySelectorAll('div[role="link"][tabindex="0"]');
    for (const candidate of candidates) {
      if (candidate.closest('[data-testid="card.wrapper"]')) continue;
      const hasUser = !!candidate.querySelector('[data-testid="User-Name"]');
      const hasTextOrMedia =
        !!candidate.querySelector('[data-testid="tweetText"]') ||
        !!candidate.querySelector('[data-testid="tweetPhoto"]') ||
        !!candidate.querySelector('time');
      if (hasUser && hasTextOrMedia) {
        return candidate;
      }
    }

    return null;
  }

  /**
   * Fast tweet ID lookup for re-applying recorded visual markers when X's virtual list recycles DOM.
   */
  static extractTweetIdFast(articleElement: Element): string | null {
    const quoteContainer = this.findQuoteContainer(articleElement);
    const links = Array.from(articleElement.querySelectorAll('a[href*="/status/"]')).filter(
      (link) => !(quoteContainer && quoteContainer.contains(link))
    );

    for (const link of links) {
      if (!link.querySelector('time')) continue;
      const match = (link.getAttribute('href') || '').match(/\/status\/(\d+)/i);
      if (match) return match[1];
    }

    for (const link of links) {
      const href = link.getAttribute('href') || '';
      if (/\/status\/\d+\/?(?:\?.*)?$/i.test(href)) {
        const match = href.match(/\/status\/(\d+)/i);
        if (match) return match[1];
      }
    }

    for (const link of links) {
      const match = (link.getAttribute('href') || '').match(/\/status\/(\d+)/i);
      if (match) return match[1];
    }

    return null;
  }

  static extractTweetFromElement(
    articleElement: Element,
    origin: string = 'https://x.com',
    options?: { allowAds?: boolean }
  ): ExtractedTweet | null {
    if (!options?.allowAds && this.isAdvertisement(articleElement)) return null;

    const quoteContainer = this.findQuoteContainer(articleElement);
    const isInsideQuote = (el: Element | null): boolean =>
      !!(el && quoteContainer && quoteContainer.contains(el));

    // 1. Canonical Tweet URL, ID, and publication timestamp
    const { tweetId, tweetUrl, publishedAt } = this.extractStatusInfo(
      articleElement,
      quoteContainer,
      origin
    );
    if (!tweetId || !tweetUrl) return null;

    // 2. Author info (handle, name, avatar, verified, numeric ID)
    const author = this.extractAuthor(articleElement, tweetUrl, quoteContainer);

    // 3. Clean text extraction (X Article full view / preview card / Longform / standard tweetText)
    const { text, isLongform, isTruncated, isArticle, articleTitle } = this.extractText(
      articleElement,
      quoteContainer
    );

    // 4. Media extraction (photos incl. ScrollSnap carousels, videos, GIFs)
    const media = this.extractMedia(articleElement, quoteContainer);

    // 5. Quoted tweet preview
    const quotedTweet = quoteContainer ? this.extractQuotedTweet(quoteContainer, origin) : undefined;

    // 6. Link card metadata
    const { cardTitle, cardDomain } = this.extractCardMeta(articleElement, quoteContainer);

    // 7. Social context & reply-to
    const socialContextEl = articleElement.querySelector('[data-testid="socialContext"]');
    const socialContext =
      socialContextEl && !isInsideQuote(socialContextEl)
        ? socialContextEl.textContent?.trim() || undefined
        : undefined;
    const replyToUser = this.extractReplyToUser(articleElement, quoteContainer);

    // 8. Engagement counts (2026 Chinese & English labels + unlike/unretweet/removeBookmark)
    const replyCount = this.parseEngagementCount(
      articleElement,
      quoteContainer,
      ['[data-testid="reply"]'],
      ['reply', 'replies', '回复']
    );
    const retweetCount = this.parseEngagementCount(
      articleElement,
      quoteContainer,
      ['[data-testid="retweet"]', '[data-testid="unretweet"]'],
      ['repost', 'reposts', 'retweet', 'retweets', '转帖', '转发']
    );
    const likeCount = this.parseEngagementCount(
      articleElement,
      quoteContainer,
      ['[data-testid="like"]', '[data-testid="unlike"]'],
      ['like', 'likes', '喜欢']
    );
    const bookmarkCount = this.parseEngagementCount(
      articleElement,
      quoteContainer,
      ['[data-testid="bookmark"]', '[data-testid="removeBookmark"]'],
      ['bookmark', 'bookmarks', '书签']
    );
    const viewCount = this.parseEngagementCount(
      articleElement,
      quoteContainer,
      ['a[href*="/analytics"]', '[data-testid="app-search-tweet-stats-analytics"]'],
      ['view', 'views', '查看', '浏览']
    );

    if (!text && !articleTitle && media.length === 0 && !quotedTweet && !cardTitle) {
      return null;
    }

    return {
      id: tweetId,
      tweetUrl,
      authorId: author.authorId,
      authorHandle: author.authorHandle,
      authorName: author.authorName,
      authorAvatarUrl: author.authorAvatarUrl,
      isVerified: author.isVerified,
      text,
      isTruncated,
      isLongform,
      isArticle,
      articleTitle,
      publishedAt,
      media,
      quotedTweet,
      cardTitle,
      cardDomain,
      replyToUser,
      socialContext,
      replyCount,
      retweetCount,
      likeCount,
      bookmarkCount,
      viewCount,
    };
  }

  private static extractStatusInfo(
    articleElement: Element,
    quoteContainer: Element | null,
    origin: string
  ): { tweetId: string | null; tweetUrl: string | null; publishedAt?: number } {
    const links = Array.from(articleElement.querySelectorAll('a[href*="/status/"]')).filter(
      (link) => !(quoteContainer && quoteContainer.contains(link))
    );

    const normalizeStatusUrl = (href: string): { id: string; url: string } | null => {
      const match = href.match(/(?:https?:\/\/(?:x|twitter)\.com)?\/([^/?#]+)\/status\/(\d+)/i);
      if (!match) return null;
      const handle = match[1];
      const id = match[2];
      const cleanOrigin = origin.replace(/\/+$/, '');
      return { id, url: `${cleanOrigin}/${handle}/status/${id}` };
    };

    // Priority 1: Link wrapping <time> (most reliable canonical link on both Home and Status pages)
    for (const link of links) {
      const timeEl = link.querySelector('time');
      if (!timeEl) continue;
      const href = link.getAttribute('href') || '';
      const normalized = normalizeStatusUrl(href);
      if (normalized) {
        const dt = timeEl.getAttribute('datetime');
        const ts = dt ? Date.parse(dt) : NaN;
        return {
          tweetId: normalized.id,
          tweetUrl: normalized.url,
          publishedAt: Number.isFinite(ts) ? ts : undefined,
        };
      }
    }

    // Priority 2: Direct canonical link without /photo/, /video/, /analytics suffix
    let fallback: { id: string; url: string } | null = null;
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const normalized = normalizeStatusUrl(href);
      if (!normalized) continue;
      const isCanonical = /\/status\/\d+\/?(?:\?.*)?$/i.test(href);
      if (isCanonical) {
        fallback = normalized;
        break;
      }
      if (!fallback) {
        fallback = normalized;
      }
    }

    if (!fallback) {
      return { tweetId: null, tweetUrl: null };
    }

    // Grab <time datetime> outside quoteContainer if link didn't wrap it
    let publishedAt: number | undefined;
    const times = Array.from(articleElement.querySelectorAll('time')).filter(
      (t) => !(quoteContainer && quoteContainer.contains(t))
    );
    if (times[0]) {
      const dt = times[0].getAttribute('datetime');
      const ts = dt ? Date.parse(dt) : NaN;
      if (Number.isFinite(ts)) publishedAt = ts;
    }

    return {
      tweetId: fallback.id,
      tweetUrl: fallback.url,
      publishedAt,
    };
  }

  private static extractAuthor(
    articleElement: Element,
    tweetUrl: string,
    quoteContainer: Element | null
  ): {
    authorId: string;
    authorHandle: string;
    authorName: string;
    authorAvatarUrl?: string;
    isVerified: boolean;
  } {
    let authorHandle = '';
    let authorName = '';
    let authorAvatarUrl: string | undefined;
    let numericAuthorId: string | null = null;

    const urlMatch = tweetUrl.match(/(?:x\.com|twitter\.com)\/([^/]+)\/status\//i);
    if (urlMatch && urlMatch[1] !== 'i') {
      authorHandle = urlMatch[1];
    }

    const userNameEl = Array.from(articleElement.querySelectorAll('[data-testid="User-Name"]')).find(
      (el) => !(quoteContainer && quoteContainer.contains(el))
    );

    if (userNameEl) {
      const links = Array.from(userNameEl.querySelectorAll('a[href^="/"]'));
      if (links[0]) {
        authorName = this.readCleanText(links[0]).trim();
      }
      if (!authorName) {
        const firstSpan = userNameEl.querySelector('span');
        if (firstSpan) authorName = this.readCleanText(firstSpan).trim();
      }

      if (!authorHandle) {
        const spans = userNameEl.querySelectorAll('span');
        for (const span of spans) {
          const t = span.textContent?.trim() || '';
          if (t.startsWith('@') && t.length > 1) {
            authorHandle = t.slice(1);
            break;
          }
        }
      }
    }

    if (!authorHandle) {
      const avatarContainer = Array.from(
        articleElement.querySelectorAll('[data-testid^="UserAvatar-Container-"]')
      ).find((el) => !(quoteContainer && quoteContainer.contains(el)));
      const testid = avatarContainer?.getAttribute('data-testid') || '';
      if (testid.startsWith('UserAvatar-Container-')) {
        authorHandle = testid.slice('UserAvatar-Container-'.length);
      }
    }

    const isVerified = !!(
      userNameEl && userNameEl.querySelector('[data-testid="icon-verified"]')
    );

    const avatarSelectors = [
      '[data-testid="Tweet-User-Avatar"] img',
      'img[src*="profile_images"]',
      'img[src*="default_profile_images"]',
    ];
    for (const selector of avatarSelectors) {
      const img = Array.from(articleElement.querySelectorAll(selector)).find(
        (el) => !(quoteContainer && quoteContainer.contains(el))
      );
      const src = img?.getAttribute('src') || img?.getAttribute('data-src');
      if (src && (src.includes('profile_images') || src.includes('default_profile_images'))) {
        authorAvatarUrl = src.replace('_normal.', '_bigger.');
        const idMatch = src.match(/profile_images\/(\d+)\//);
        if (idMatch) numericAuthorId = idMatch[1];
        break;
      }
    }

    return {
      authorId: numericAuthorId || authorHandle || 'unknown',
      authorHandle: authorHandle || 'unknown',
      authorName: authorName || authorHandle || 'Unknown',
      authorAvatarUrl,
      isVerified,
    };
  }

  private static extractText(
    articleElement: Element,
    quoteContainer: Element | null
  ): {
    text: string;
    isLongform: boolean;
    isTruncated: boolean;
    isArticle?: boolean;
    articleTitle?: string;
  } {
    const isNotQuote = (el: Element | null): boolean =>
      !!(el && !(quoteContainer && quoteContainer.contains(el)));

    // 1. X Article Full Read View (/status/<id>)
    const articleReadView = articleElement.querySelector('[data-testid="twitterArticleReadView"]');
    if (isNotQuote(articleReadView) && articleReadView) {
      const titleEl = articleReadView.querySelector('[data-testid="twitter-article-title"]');
      const title = titleEl ? this.readCleanText(titleEl).trim() : '';
      const blocks = Array.from(articleReadView.querySelectorAll('[data-text="true"]'))
        .map((el) => this.readCleanText(el).trim())
        .filter(Boolean);
      const body =
        blocks.length > 0 ? blocks.join('\n\n') : this.readCleanText(articleReadView).trim();
      const combined = title && !body.startsWith(title) ? `${title}\n\n${body}` : body || title;
      if (combined) {
        return {
          text: combined,
          isLongform: true,
          isTruncated: false,
          isArticle: true,
          articleTitle: title || undefined,
        };
      }
    }

    const longformEl = articleElement.querySelector('[data-testid="longformRichTextComponent"]');
    if (isNotQuote(longformEl) && longformEl) {
      const fragments = Array.from(longformEl.querySelectorAll('[data-text="true"]'))
        .map((el) => this.readCleanText(el).trim())
        .filter(Boolean);
      const text =
        fragments.length > 0 ? fragments.join('\n\n') : this.readCleanText(longformEl).trim();
      if (text) {
        return { text, isLongform: true, isTruncated: false, isArticle: true };
      }
    }

    const draftEl = articleElement.querySelector('.public-DraftEditor-content');
    if (isNotQuote(draftEl) && draftEl) {
      const fragments = Array.from(draftEl.querySelectorAll('[data-text="true"]'))
        .map((el) => this.readCleanText(el).trim())
        .filter(Boolean);
      if (fragments.length > 0) {
        return { text: fragments.join('\n\n'), isLongform: true, isTruncated: false, isArticle: true };
      }
    }

    // 2. Standard tweetText (outside quoteContainer; merge multiple blocks if expanded long post splits nodes)
    const rawTweetTextEls = Array.from(articleElement.querySelectorAll('[data-testid="tweetText"]')).filter(
      (el) => !(quoteContainer && quoteContainer.contains(el))
    );
    const topTweetTextEls = rawTweetTextEls.filter(
      (el) => !rawTweetTextEls.some((other) => other !== el && other.contains(el))
    );
    const standardText = topTweetTextEls
      .map((el) => this.readCleanText(el).trim())
      .filter(Boolean)
      .join('\n\n');

    // 3. 2026 X Article Preview Card (used in Home, Profile, and /articles feeds — has NO tweetText!)
    const articlePreview = this.extractArticlePreviewCard(articleElement, quoteContainer);
    if (articlePreview) {
      const parts = [standardText, articlePreview.articleTitle, articlePreview.excerpt].filter(
        Boolean
      );
      return {
        text: parts.join('\n\n'),
        isLongform: true,
        isTruncated: true,
        isArticle: true,
        articleTitle: articlePreview.articleTitle,
      };
    }

    const hasShowMore = Array.from(
      articleElement.querySelectorAll('[data-testid="tweet-text-show-more-link"]')
    ).some((el) => !(quoteContainer && quoteContainer.contains(el)));

    return {
      text: standardText,
      isLongform: standardText.length > 400,
      isTruncated: hasShowMore,
    };
  }

  /**
   * Extract title & excerpt from 2026 X Article preview cards (both with and without cover image).
   */
  private static extractArticlePreviewCard(
    articleElement: Element,
    quoteContainer: Element | null
  ): { articleTitle?: string; excerpt?: string } | null {
    const isNotQuote = (el: Element | null): boolean =>
      !!(el && !(quoteContainer && quoteContainer.contains(el)));

    const coverEl = articleElement.querySelector('[data-testid="article-cover-image"]');
    const badgeEl = Array.from(
      articleElement.querySelectorAll(
        '[role="img"][aria-label="文章"], [role="img"][aria-label="Article"], [role="img"][aria-label="記事"]'
      )
    ).find((el) => isNotQuote(el));

    const anchor = (isNotQuote(coverEl) ? coverEl : null) || badgeEl;
    if (!anchor) return null;

    // Walk up from anchor to the largest card container that does NOT swallow User-Name or action group
    let cardRoot: Element | null = anchor.parentElement;
    let bestTexts: string[] = [];

    while (cardRoot && cardRoot !== articleElement) {
      if (
        cardRoot.querySelector('[data-testid="User-Name"]') ||
        cardRoot.querySelector('[role="group"]')
      ) {
        break;
      }

      const candidateBlocks = Array.from(cardRoot.querySelectorAll('div[dir="auto"]')).filter(
        (el) =>
          !el.closest('[data-testid="User-Name"]') &&
          !el.closest('[role="group"]') &&
          !el.closest('[data-testid="article-cover-image"]') &&
          !el.closest('[role="img"]') &&
          !(quoteContainer && quoteContainer.contains(el))
      );
      if (candidateBlocks.length > 0) {
        // Keep only leaf-most dir="auto" blocks (avoid nested duplicates)
        const leafBlocks = candidateBlocks.filter(
          (el) => !candidateBlocks.some((other) => other !== el && el.contains(other))
        );
        const texts = leafBlocks
          .map((el) => this.readCleanText(el).trim())
          .filter((t) => t.length > 0 && !/^(文章|Article|記事)$/i.test(t));

        if (texts.length >= bestTexts.length && texts.length > 0) {
          bestTexts = texts;
        }
      }
      cardRoot = cardRoot.parentElement;
    }

    if (bestTexts.length > 0) {
      const [articleTitle, ...rest] = bestTexts;
      const excerpt = rest.join('\n\n') || undefined;
      return { articleTitle, excerpt };
    }

    return null;
  }

  /**
   * Read clean text from a DOM element:
   * - Removes third-party translation overlays (e.g. Immersive Translate)
   * - Preserves inline emoji <img alt="..."> characters
   */
  static readCleanText(element: Element): string {
    const clone = element.cloneNode(true) as Element;

    clone.querySelectorAll(TRANSLATION_OVERLAY_SELECTOR).forEach((el) => el.remove());

    clone.querySelectorAll('img').forEach((img) => {
      const alt = img.getAttribute('alt') || '';
      const src = img.getAttribute('src') || '';
      if (alt && (src.includes('emoji') || alt.length <= 4)) {
        img.replaceWith(element.ownerDocument.createTextNode(alt));
      } else {
        img.remove();
      }
    });

    return (clone.textContent || '').replace(/\r\n/g, '\n');
  }

  private static extractQuotedTweet(
    quoteContainer: Element,
    origin: string
  ): QuotedTweet | undefined {
    const userEl = quoteContainer.querySelector('[data-testid="User-Name"]');
    let authorName: string | undefined;
    let authorHandle: string | undefined;

    if (userEl) {
      const spans = Array.from(userEl.querySelectorAll('span'));
      for (const span of spans) {
        const t = this.readCleanText(span).trim();
        if (!t || t === '·') continue;
        if (t.startsWith('@') && !authorHandle) {
          authorHandle = t.slice(1);
        } else if (!authorName && !t.startsWith('@')) {
          authorName = t;
        }
      }
    }

    const textEl = quoteContainer.querySelector('[data-testid="tweetText"]');
    const text = textEl ? this.readCleanText(textEl).trim() : '';

    let url: string | undefined;
    const statusLink = quoteContainer.querySelector('a[href*="/status/"]');
    const href = statusLink?.getAttribute('href') || '';
    const match = href.match(/(?:https?:\/\/(?:x|twitter)\.com)?\/([^/?#]+)\/status\/(\d+)/i);
    if (match) {
      url = `${origin.replace(/\/+$/, '')}/${match[1]}/status/${match[2]}`;
      if (!authorHandle && match[1] !== 'i') authorHandle = match[1];
    }

    let publishedAt: number | undefined;
    const dt = quoteContainer.querySelector('time')?.getAttribute('datetime');
    if (dt) {
      const ts = Date.parse(dt);
      if (Number.isFinite(ts)) publishedAt = ts;
    }

    if (!text && !authorHandle && !authorName) return undefined;

    return { authorName, authorHandle, text, url, publishedAt };
  }

  private static extractCardMeta(
    articleElement: Element,
    quoteContainer: Element | null
  ): { cardTitle?: string; cardDomain?: string } {
    const card = Array.from(articleElement.querySelectorAll('[data-testid="card.wrapper"]')).find(
      (el) => !(quoteContainer && quoteContainer.contains(el))
    );
    if (!card) return {};

    const detail = card.querySelector('[data-testid="card.layoutSmall.detail"], [data-testid="card.layoutLarge.detail"]') || card;
    const texts = Array.from(detail.querySelectorAll('span'))
      .map((s) => this.readCleanText(s).trim())
      .filter((s) => s.length > 0);

    const unique = Array.from(new Set(texts));
    if (unique.length === 0) return {};

    const domainCandidate = unique.find((t) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(t));
    const titleCandidate = unique.find((t) => t !== domainCandidate && t.length > 3);

    return {
      cardTitle: titleCandidate,
      cardDomain: domainCandidate,
    };
  }

  private static extractReplyToUser(
    articleElement: Element,
    quoteContainer: Element | null
  ): string | undefined {
    const spans = articleElement.querySelectorAll('span');
    for (const span of spans) {
      if (quoteContainer && quoteContainer.contains(span)) continue;
      if (span.closest('[data-testid="tweetText"]')) continue;
      const text = span.textContent || '';
      const match = text.match(/(?:Replying to|回复)\s*@([A-Za-z0-9_]+)/i);
      if (match) return match[1];
    }
    return undefined;
  }

  static upgradeMediaUrl(rawUrl: string): string {
    try {
      const url = new URL(rawUrl);
      if (url.hostname.includes('twimg.com') && url.pathname.includes('/media/')) {
        if (!url.searchParams.has('format')) {
          url.searchParams.set('format', 'jpg');
        }
        url.searchParams.set('name', 'large');
        return url.toString();
      }
      return rawUrl;
    } catch {
      if (!rawUrl.includes('?')) return `${rawUrl}?format=jpg&name=large`;
      if (rawUrl.includes('name=')) return rawUrl.replace(/name=[^&]+/, 'name=large');
      return `${rawUrl}&name=large`;
    }
  }

  private static extractMedia(
    articleElement: Element,
    quoteContainer: Element | null
  ): MediaItem[] {
    const media: MediaItem[] = [];
    const seen = new Set<string>();

    const imageSelectors = [
      '[data-testid="tweetPhoto"] img',
      '[data-testid="article-cover-image"] img',
      '[data-testid="ScrollSnap-SwipeableList"] img[src*="pbs.twimg.com/media"]',
      'img[src*="pbs.twimg.com/media"]',
    ];

    for (const selector of imageSelectors) {
      const imgs = articleElement.querySelectorAll(selector);
      for (const img of imgs) {
        if (quoteContainer && quoteContainer.contains(img)) continue;
        const src = img.getAttribute('src') || img.getAttribute('data-src');
        if (!src) continue;
        if (src.includes('profile_images') || src.includes('emoji')) continue;

        const base = src.split('?')[0];
        if (seen.has(base)) continue;
        seen.add(base);

        const largeUrl = this.upgradeMediaUrl(src);
        const alt = img.getAttribute('alt') || undefined;
        const isGenericAlt =
          !alt ||
          alt === 'Image' ||
          alt === '图像' ||
          alt === '文章封面图片' ||
          alt === 'Article cover image';
        media.push({
          type: 'image',
          url: largeUrl,
          previewUrl: src,
          alt: isGenericAlt ? undefined : alt,
        });
      }
    }

    const videoSelectors = [
      '[data-testid="videoPlayer"]',
      '[data-testid="videoComponent"]',
      'video',
    ];

    for (const selector of videoSelectors) {
      const nodes = articleElement.querySelectorAll(selector);
      for (const el of nodes) {
        if (quoteContainer && quoteContainer.contains(el)) continue;
        const videoEl = el.tagName === 'VIDEO' ? el : el.querySelector('video');
        if (!videoEl) continue;

        const poster = videoEl.getAttribute('poster');
        const siblingImg = el.querySelector('img[src*="pbs.twimg.com"]')?.getAttribute('src');
        const rawThumb = poster || siblingImg || '';
        const previewUrl = rawThumb && !rawThumb.startsWith('blob:') ? rawThumb : '';

        let source =
          videoEl.querySelector('source')?.getAttribute('src') || videoEl.getAttribute('src') || '';
        if (source.startsWith('blob:')) source = '';

        const key = (source || previewUrl).split('?')[0];
        if (!key || seen.has(key)) continue;
        seen.add(key);

        const isGif =
          source.includes('tweet_video') || previewUrl.includes('tweet_video_thumb');

        media.push({
          type: isGif ? 'gif' : 'video',
          url: source || previewUrl,
          previewUrl,
        });
      }
    }

    return media;
  }

  static parseCompactNumber(raw: string): number {
    const cleaned = raw.replace(/,/g, '').trim();
    const match = cleaned.match(/(\d+(?:\.\d+)?)\s*([KMB万亿])?/i);
    if (!match) return 0;
    let value = parseFloat(match[1]);
    if (!Number.isFinite(value)) return 0;

    const unit = (match[2] || '').toUpperCase();
    if (unit === 'K') value *= 1_000;
    else if (unit === 'M') value *= 1_000_000;
    else if (unit === 'B') value *= 1_000_000_000;
    else if (unit === '万') value *= 10_000;
    else if (unit === '亿') value *= 100_000_000;

    return Math.floor(value);
  }

  private static parseEngagementCount(
    articleElement: Element,
    quoteContainer: Element | null,
    selectors: string[],
    keywords: string[]
  ): number {
    let el: Element | null = null;
    for (const selector of selectors) {
      const candidate = Array.from(articleElement.querySelectorAll(selector)).find(
        (node) => !(quoteContainer && quoteContainer.contains(node))
      );
      if (candidate) {
        el = candidate;
        break;
      }
    }
    const escapedKws = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const labelRegex = new RegExp(
      `(\\d[\\d,.]*\\s*[KMB万亿]?)\\s*(?:次)?\\s*(?:${escapedKws})`,
      'i'
    );

    if (el) {
      const label = el.getAttribute('aria-label') || '';
      if (label) {
        const match = label.match(labelRegex);
        if (match) {
          return this.parseCompactNumber(match[1]);
        }
      }

      const visibleText = el.textContent?.trim() || '';
      if (visibleText) {
        return this.parseCompactNumber(visibleText);
      }
    }

    // Fallback: X action bar group summary aria-label (e.g. "7 回复、28 次转帖、128 喜欢、236 书签")
    const groupEl = Array.from(articleElement.querySelectorAll('[role="group"][aria-label]')).find(
      (node) => !(quoteContainer && quoteContainer.contains(node))
    );
    const groupLabel = groupEl?.getAttribute('aria-label') || '';
    if (groupLabel) {
      const match = groupLabel.match(labelRegex);
      if (match) {
        return this.parseCompactNumber(match[1]);
      }
    }

    return 0;
  }
}

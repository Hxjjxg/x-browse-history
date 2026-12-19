import { DomExtractor } from './domExtractor';
import { classifyPageContext, shouldRecordOnPage } from './pageContext';
import type { HistorySettings, ViewedTweetPayload } from '../../shared/types';

interface ActiveViewEntry {
  article: Element;
  startedAt: number;
  timerId: number | null;
  committed: boolean;
}

const STYLE_ID = 'x-browse-history-styles';
const BADGE_ID = 'x-browse-history-floating-pill';
const PILL_POS_STORAGE_KEY = 'xbh_floating_pill_pos_v1';

interface SavedPillPos {
  left: number;
  top: number;
}

function isXDarkTheme(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'dim') return true;
  if (attr === 'light') return false;

  const colorScheme = document.documentElement.style.colorScheme || '';
  if (colorScheme.includes('dark')) return true;

  if (document.body) {
    const bg = window.getComputedStyle(document.body).backgroundColor;
    const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      const r = parseInt(match[1], 10);
      const g = parseInt(match[2], 10);
      const b = parseInt(match[3], 10);
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      return luminance < 128;
    }
  }
  return false;
}

function loadSavedPillPos(): SavedPillPos | null {
  try {
    const raw = window.localStorage.getItem(PILL_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.left === 'number' && typeof parsed?.top === 'number') {
      return { left: parsed.left, top: parsed.top };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function savePillPos(pos: SavedPillPos): void {
  try {
    window.localStorage.setItem(PILL_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage errors
  }
}

/**
 * DOM + Viewport History Observer for X (2026 UI)
 *
 * Improvements over ThatTweet's original DomObserver:
 * - Uses IntersectionObserver + dwell timer so only posts actually scrolled into view are recorded
 * - Tracks dwell duration and SPA page transitions
 * - Uses a subtle theme-aware left stripe instead of a boxy 2px blue outline
 * - Places compact status pill at bottom-left to avoid X's 2026 bottom-right Grok + Chat buttons
 */
export class HistoryObserver {
  private settings: HistorySettings;
  private onRecorded: (payload: ViewedTweetPayload) => void;
  private onOpenHistory: () => void;

  private mutationObserver: MutationObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private observedArticles = new WeakSet<Element>();
  private activeViews = new Map<Element, ActiveViewEntry>();
  private sessionRecordedIds = new Map<string, { recordedAt: number; textLen: number }>();
  private knownRecordedIds = new Set<string>();

  private scanTimer: number | null = null;
  private urlCheckTimer: number | null = null;
  private lastHref = '';
  private sessionCount = 0;

  // Cooldown so hovering slightly in/out doesn't spam visit logs within 30s
  private readonly reVisitCooldownMs = 30_000;

  constructor(
    settings: HistorySettings,
    onRecorded: (payload: ViewedTweetPayload) => void,
    onOpenHistory: () => void
  ) {
    this.settings = settings;
    this.onRecorded = onRecorded;
    this.onOpenHistory = onOpenHistory;
  }

  start(): void {
    if (!document.body) {
      window.requestAnimationFrame(() => this.start());
      return;
    }

    this.lastHref = window.location.href;
    this.injectStyles();
    this.renderFloatingBadge();

    if (!this.settings.enabled) return;

    this.setupIntersectionObserver();
    this.attachArticles();

    this.mutationObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes.length > 0) {
          this.scheduleAttach();
          break;
        }
      }
    });
    this.mutationObserver.observe(document.body, { childList: true, subtree: true });

    // Watch SPA URL transitions on X
    this.urlCheckTimer = window.setInterval(() => {
      if (window.location.href !== this.lastHref) {
        this.lastHref = window.location.href;
        this.scheduleAttach();
      }
    }, 600);
  }

  stop(): void {
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = null;
    }
    if (this.scanTimer !== null) {
      window.clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.urlCheckTimer !== null) {
      window.clearInterval(this.urlCheckTimer);
      this.urlCheckTimer = null;
    }
    for (const entry of this.activeViews.values()) {
      if (entry.timerId !== null) window.clearTimeout(entry.timerId);
    }
    this.activeViews.clear();
  }

  seedKnownRecordedIds(ids: string[]): void {
    for (const id of ids) {
      if (id) this.knownRecordedIds.add(id);
    }
    if (this.settings.persistRecordedMark && this.settings.showHighlightStripe) {
      this.reapplyPersistedMarks();
    }
  }

  updateSettings(next: HistorySettings): void {
    const wasEnabled = this.settings.enabled;
    const ratioChanged = this.settings.minVisibleRatio !== next.minVisibleRatio;
    const persistChanged = this.settings.persistRecordedMark !== next.persistRecordedMark;
    this.settings = next;

    this.injectStyles();
    this.renderFloatingBadge();

    if (persistChanged) {
      this.reapplyPersistedMarks();
    }

    if (!next.enabled && wasEnabled) {
      this.stop();
      this.renderFloatingBadge();
      return;
    }

    if (next.enabled && !wasEnabled) {
      this.observedArticles = new WeakSet<Element>();
      this.start();
      return;
    }

    if (next.enabled && ratioChanged) {
      this.stop();
      this.observedArticles = new WeakSet<Element>();
      this.start();
    }
  }

  private setupIntersectionObserver(): void {
    const threshold = Math.max(0.1, Math.min(0.95, this.settings.minVisibleRatio));
    const thresholds = Array.from(new Set([0, 0.05, 0.15, threshold, 0.75])).sort((a, b) => a - b);
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const minVisiblePx = Math.min(260, Math.max(120, window.innerHeight * 0.35));
        for (const entry of entries) {
          const article = entry.target;
          // Tall X Articles / long threads can exceed 3x viewport height so intersectionRatio stays < 0.35
          const isVisiblyReadable =
            entry.isIntersecting &&
            (entry.intersectionRatio >= threshold || entry.intersectionRect.height >= minVisiblePx);
          if (isVisiblyReadable) {
            this.handleArticleEnter(article);
          } else {
            this.handleArticleLeave(article);
          }
        }
      },
      { threshold: thresholds }
    );
  }

  private scheduleAttach(): void {
    if (this.scanTimer !== null) window.clearTimeout(this.scanTimer);
    this.scanTimer = window.setTimeout(() => {
      this.attachArticles();
    }, 80);
  }

  private attachArticles(): void {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (const article of articles) {
      // Immediately restore mark on newly mounted / virtual-list-recycled tweets
      if (
        this.settings.persistRecordedMark &&
        this.settings.showHighlightStripe &&
        article.getAttribute('data-xbh-recorded') !== 'true'
      ) {
        const fastId = DomExtractor.extractTweetIdFast(article);
        if (fastId && this.knownRecordedIds.has(fastId)) {
          article.setAttribute('data-xbh-recorded', 'true');
        }
      }

      if (this.intersectionObserver && this.settings.enabled && !this.observedArticles.has(article)) {
        this.observedArticles.add(article);
        this.intersectionObserver.observe(article);
      }
    }
  }

  private reapplyPersistedMarks(): void {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (const article of articles) {
      if (!this.settings.persistRecordedMark) {
        // When persistence is turned off, clear marks that were not recorded in this exact mounted node
        const fastId = DomExtractor.extractTweetIdFast(article);
        if (fastId && !this.sessionRecordedIds.has(fastId)) {
          article.removeAttribute('data-xbh-recorded');
        }
        continue;
      }

      if (this.settings.showHighlightStripe && article.getAttribute('data-xbh-recorded') !== 'true') {
        const fastId = DomExtractor.extractTweetIdFast(article);
        if (fastId && this.knownRecordedIds.has(fastId)) {
          article.setAttribute('data-xbh-recorded', 'true');
        }
      }
    }
  }

  private handleArticleEnter(article: Element): void {
    if (!this.settings.enabled) return;
    if (this.activeViews.has(article)) return;

    const context = classifyPageContext(window.location.href);
    const isMainStatusPage = context.pageType === 'status';
    const dwellMs = isMainStatusPage ? Math.min(250, this.settings.minDwellMs) : this.settings.minDwellMs;

    const viewEntry: ActiveViewEntry = {
      article,
      startedAt: Date.now(),
      timerId: null,
      committed: false,
    };

    viewEntry.timerId = window.setTimeout(() => {
      viewEntry.timerId = null;
      this.commitArticleView(viewEntry);
    }, Math.max(100, dwellMs));

    this.activeViews.set(article, viewEntry);
  }

  private handleArticleLeave(article: Element): void {
    const entry = this.activeViews.get(article);
    if (!entry) return;
    if (entry.timerId !== null) {
      window.clearTimeout(entry.timerId);
      entry.timerId = null;
    }
    this.activeViews.delete(article);
  }

  private commitArticleView(entry: ActiveViewEntry): void {
    if (entry.committed || !document.contains(entry.article)) return;

    const context = classifyPageContext(window.location.href);
    const tweet = DomExtractor.extractTweetFromElement(entry.article, window.location.origin);
    if (!tweet) return;

    if (!shouldRecordOnPage(tweet.id, context, this.settings.recordStatusReplies)) {
      return;
    }

    // Tag replies viewed under a status thread with parent post reference
    if (context.pageType === 'status' && context.mainStatusId && tweet.id !== context.mainStatusId) {
      tweet.isReply = true;
      tweet.parentTweetId = context.mainStatusId;
      if (context.mainStatusUrl) {
        tweet.parentTweetUrl = context.mainStatusUrl;
      }
      if (!tweet.replyToUser && context.mainStatusAuthor) {
        tweet.replyToUser = context.mainStatusAuthor;
      }
    } else if (tweet.replyToUser) {
      tweet.isReply = true;
    }

    const now = Date.now();
    const prevMeta = this.sessionRecordedIds.get(tweet.id);
    const dwellMs = Math.max(this.settings.minDwellMs, now - entry.startedAt);

    // Mark visual stripe immediately and remember in live known set
    entry.article.setAttribute('data-xbh-recorded', 'true');
    entry.committed = true;
    this.knownRecordedIds.add(tweet.id);

    // Cooldown check: still allow immediate update if text grew significantly
    // (e.g., user clicked from X Article preview card into full article, or expanded "Show more")
    const textGrew = prevMeta ? tweet.text.length > prevMeta.textLen + 20 : false;
    if (prevMeta && now - prevMeta.recordedAt < this.reVisitCooldownMs && !textGrew) {
      return;
    }

    const isNewInSession = !prevMeta;
    this.sessionRecordedIds.set(tweet.id, {
      recordedAt: now,
      textLen: Math.max(tweet.text.length, prevMeta?.textLen || 0),
    });
    if (isNewInSession) {
      this.sessionCount += 1;
      this.renderFloatingBadge();
    }

    this.onRecorded({
      tweet,
      viewedAt: now,
      dwellMs,
      pageType: context.pageType,
      pageUrl: context.pageUrl,
    });
  }

  private injectStyles(): void {
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }

    const dark = isXDarkTheme();
    const stripeColor = dark ? 'rgba(29, 155, 240, 0.72)' : 'rgba(29, 155, 240, 0.55)';

    style.textContent = this.settings.showHighlightStripe
      ? `
        article[data-testid="tweet"][data-xbh-recorded="true"] {
          box-shadow: inset 3px 0 0 ${stripeColor} !important;
          transition: box-shadow 0.25s ease !important;
        }
      `
      : '';
  }

  private renderFloatingBadge(): void {
    const existing = document.getElementById(BADGE_ID);
    if (!this.settings.showFloatingBadge) {
      existing?.remove();
      return;
    }

    let pill = existing as HTMLButtonElement | null;
    if (!pill) {
      pill = document.createElement('button');
      pill.id = BADGE_ID;
      pill.type = 'button';
      pill.title = '打开 X 浏览历史（可拖动调整位置）';

      let dragMoved = false;
      let startX = 0;
      let startY = 0;
      let originLeft = 0;
      let originTop = 0;

      pill.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragMoved = false;
        startX = e.clientX;
        startY = e.clientY;
        const rect = pill!.getBoundingClientRect();
        originLeft = rect.left;
        originTop = rect.top;
        pill!.setPointerCapture(e.pointerId);
      });

      pill.addEventListener('pointermove', (e) => {
        if (!pill!.hasPointerCapture(e.pointerId)) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!dragMoved && Math.hypot(dx, dy) < 5) return;
        dragMoved = true;

        const rect = pill!.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
        const nextLeft = Math.min(maxLeft, Math.max(8, originLeft + dx));
        const nextTop = Math.min(maxTop, Math.max(8, originTop + dy));

        pill!.style.left = `${Math.round(nextLeft)}px`;
        pill!.style.top = `${Math.round(nextTop)}px`;
        pill!.style.right = 'auto';
        pill!.style.bottom = 'auto';
      });

      pill.addEventListener('pointerup', (e) => {
        if (pill!.hasPointerCapture(e.pointerId)) {
          pill!.releasePointerCapture(e.pointerId);
        }
        if (dragMoved) {
          const rect = pill!.getBoundingClientRect();
          savePillPos({ left: Math.round(rect.left), top: Math.round(rect.top) });
        }
      });

      pill.addEventListener('click', (e) => {
        if (dragMoved) {
          e.preventDefault();
          e.stopPropagation();
          dragMoved = false;
          return;
        }
        this.onOpenHistory();
      });

      document.body.appendChild(pill);
    }

    const isLight = !isXDarkTheme();
    const savedPos = loadSavedPillPos();

    const positionStyle: Partial<CSSStyleDeclaration> = savedPos
      ? {
          left: `${Math.min(Math.max(8, savedPos.left), Math.max(8, window.innerWidth - 130))}px`,
          top: `${Math.min(Math.max(8, savedPos.top), Math.max(8, window.innerHeight - 44))}px`,
          right: 'auto',
          bottom: 'auto',
        }
      : {
          // Bottom-right beside X's 2026 Grok/Chat buttons, staying clear of both the left account switcher and right floating buttons
          bottom: '16px',
          right: '88px',
          left: 'auto',
          top: 'auto',
        };

    Object.assign(pill.style, {
      position: 'fixed',
      ...positionStyle,
      zIndex: '9998',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: '6px 12px',
      borderRadius: '9999px',
      fontSize: '12px',
      fontWeight: '600',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      cursor: 'pointer',
      userSelect: 'none',
      touchAction: 'none',
      backdropFilter: 'blur(12px)',
      transition: 'opacity 0.2s ease',
      border: isLight ? '1px solid rgba(15, 20, 25, 0.12)' : '1px solid rgba(255, 255, 255, 0.14)',
      backgroundColor: isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(22, 24, 28, 0.88)',
      color: isLight ? '#0f1419' : '#e7e9ea',
      boxShadow: isLight
        ? '0 4px 16px rgba(15, 20, 25, 0.08)'
        : '0 4px 16px rgba(0, 0, 0, 0.45)',
    });

    const dotColor = this.settings.enabled ? '#1d9bf0' : '#71767b';
    const statusText = this.settings.enabled
      ? `History · ${this.sessionCount}`
      : 'History · Paused';

    pill.innerHTML = `<span style="width:7px;height:7px;border-radius:9999px;background:${dotColor};display:inline-block;"></span><span>${statusText}</span>`;
  }
}

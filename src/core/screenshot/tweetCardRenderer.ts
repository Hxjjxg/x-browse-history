import type { ExtractedTweet } from '../../shared/types';

export type ShareCardTheme = 'light' | 'dim' | 'dark';
export type ShareCardFrame = 'transparent' | 'matte';

export interface ShareCardOptions {
  theme: ShareCardTheme;
  frame: ShareCardFrame;
  showMetrics: boolean;
  showTimestamp: boolean;
  fetchImageDataUrl?: (url: string) => Promise<string | null>;
}

export interface RenderedShareCard {
  canvas: HTMLCanvasElement;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

interface ThemePalette {
  cardBg: string;
  matteBg: string;
  cardBorder: string;
  primaryText: string;
  secondaryText: string;
  accent: string;
  mediaBorder: string;
  mediaPlaceholder: string;
  quoteBg: string;
  quoteBorder: string;
  badgeBg: string;
  badgeText: string;
  shadowColor: string;
}

const PALETTES: Record<ShareCardTheme, ThemePalette> = {
  light: {
    cardBg: '#FFFFFF',
    matteBg: '#EFF3F4',
    cardBorder: 'rgba(15, 20, 25, 0.08)',
    primaryText: '#0F1419',
    secondaryText: '#536471',
    accent: '#1D9BF0',
    mediaBorder: 'rgba(15, 20, 25, 0.10)',
    mediaPlaceholder: '#F7F9F9',
    quoteBg: '#FFFFFF',
    quoteBorder: '#CFD9DE',
    badgeBg: 'rgba(15, 20, 25, 0.06)',
    badgeText: '#0F1419',
    shadowColor: 'rgba(15, 20, 25, 0.09)',
  },
  dim: {
    cardBg: '#15202B',
    matteBg: '#1E2D3D',
    cardBorder: 'rgba(255, 255, 255, 0.10)',
    primaryText: '#F7F9F9',
    secondaryText: '#8B98A5',
    accent: '#1D9BF0',
    mediaBorder: 'rgba(255, 255, 255, 0.14)',
    mediaPlaceholder: '#1E2732',
    quoteBg: '#192734',
    quoteBorder: '#38444D',
    badgeBg: 'rgba(255, 255, 255, 0.09)',
    badgeText: '#F7F9F9',
    shadowColor: 'rgba(0, 0, 0, 0.35)',
  },
  dark: {
    cardBg: '#000000',
    matteBg: '#16181C',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    primaryText: '#E7E9EA',
    secondaryText: '#71767B',
    accent: '#1D9BF0',
    mediaBorder: 'rgba(255, 255, 255, 0.16)',
    mediaPlaceholder: '#16181C',
    quoteBg: '#0A0A0A',
    quoteBorder: '#2F3336',
    badgeBg: 'rgba(255, 255, 255, 0.10)',
    badgeText: '#E7E9EA',
    shadowColor: 'rgba(0, 0, 0, 0.55)',
  },
};

const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Roboto, Helvetica, Arial, sans-serif';

// Layout constants derived directly from official X mobile share_card PNG (1080px @ 3x)
const CARD_WIDTH = 1080;
const CARD_RADIUS = 54;
const PAD_X = 42;
const PAD_TOP = 42;
const PAD_BOTTOM = 48;
const CONTENT_WIDTH = CARD_WIDTH - PAD_X * 2; // 996px
const AVATAR_SIZE = 132;
const MATTE_PAD = 48;

const X_LOGO_PATH =
  'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z';

const VERIFIED_BG_PATH =
  'M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z';

const VERIFIED_CHECK_PATH =
  'M9.64 16.59l-3.79-3.79 1.42-1.42 2.37 2.38 6.08-6.08 1.42 1.42-7.5 7.49z';

const ICON_PATHS = {
  reply:
    'M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z',
  retweet:
    'M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z',
  like:
    'M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z',
  views:
    'M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z',
  bookmark:
    'M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z',
};

export function formatXCardCount(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(num));
}

function formatPublishedTimestamp(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const yyyy = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${hh}:${mm} · ${yyyy}年${m}月${day}日`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSvgPath(
  ctx: CanvasRenderingContext2D,
  pathStr: string,
  x: number,
  y: number,
  size: number,
  fillStyle: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.fillStyle = fillStyle;
  ctx.fill(new Path2D(pathStr));
  ctx.restore();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const targetRatio = dw / dh;
  const imgRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

interface TextSegment {
  text: string;
  isAccent: boolean;
}

function tokenizeAccentSegments(line: string): TextSegment[] {
  const regex = /(https?:\/\/\S+|@[A-Za-z0-9_]{1,30}|#[\p{L}\p{N}_]+)/gu;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index), isAccent: false });
    }
    segments.push({ text: match[0], isAccent: true });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex), isAccent: false });
  }
  return segments;
}

/**
 * Splits text into lines respecting CJK characters, ASCII words, and Unicode surrogate pairs (emoji).
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const output: string[] = [];
  const rawParagraphs = text.replace(/\r\n/g, '\n').split('\n');

  for (const paragraph of rawParagraphs) {
    if (paragraph.trim() === '') {
      output.push('');
      continue;
    }

    // Tokenize into indivisible ASCII word tokens and single Unicode codepoints for CJK/spaces/emoji
    const tokens: string[] = [];
    const chars = Array.from(paragraph);
    let wordBuf = '';

    const isAsciiWordChar = (ch: string) => /[A-Za-z0-9_@#:/.?&=%+-]/.test(ch);
    const isLineStartForbiddenPunct = (ch: string) =>
      /^[，。、；：！？）》」』】…—·,.!?;:\)\]\}"'’”]$/.test(ch);

    for (const ch of chars) {
      if (isAsciiWordChar(ch)) {
        wordBuf += ch;
      } else {
        if (wordBuf) {
          tokens.push(wordBuf);
          wordBuf = '';
        }
        // Keep closing/trailing punctuation attached to the preceding token so lines never start with "，" or "。"
        if (isLineStartForbiddenPunct(ch) && tokens.length > 0 && tokens[tokens.length - 1] !== ' ') {
          tokens[tokens.length - 1] += ch;
        } else {
          tokens.push(ch);
        }
      }
    }
    if (wordBuf) tokens.push(wordBuf);

    let currentLine = '';

    for (const token of tokens) {
      if (currentLine === '' && token === ' ') continue;
      const candidate = currentLine + token;

      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else if (currentLine === '') {
        // Single token (like a long URL) exceeds maxWidth: split by codepoint
        let chunk = '';
        for (const ch of Array.from(token)) {
          if (ctx.measureText(chunk + ch).width <= maxWidth || chunk === '') {
            chunk += ch;
          } else {
            output.push(chunk);
            chunk = ch;
          }
        }
        currentLine = chunk;
      } else {
        output.push(currentLine.trimEnd());
        currentLine = token === ' ' ? '' : token;
        // Re-check if the new token itself exceeds maxWidth
        if (ctx.measureText(currentLine).width > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(currentLine)) {
            if (ctx.measureText(chunk + ch).width <= maxWidth || chunk === '') {
              chunk += ch;
            } else {
              output.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        }
      }
    }

    if (currentLine) {
      output.push(currentLine.trimEnd());
    }
  }

  return output;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  let out = '';
  for (const ch of chars) {
    if (ctx.measureText(`${out}${ch}…`).width > maxWidth) break;
    out += ch;
  }
  return `${out}…`;
}

async function loadImageSafe(
  url: string | undefined,
  fetchImageDataUrl?: (url: string) => Promise<string | null>
): Promise<HTMLImageElement | null> {
  if (!url) return null;

  const tryLoad = (src: string, useCors: boolean): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      if (useCors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  // Prefer extension background proxy (guaranteed CORS-clean data URL, no tainted canvas)
  if (fetchImageDataUrl && /^https?:\/\//i.test(url)) {
    try {
      const dataUrl = await fetchImageDataUrl(url);
      if (dataUrl) {
        const img = await tryLoad(dataUrl, false);
        if (img) return img;
      }
    } catch {
      // Fallback below
    }
  }

  // Fallback: direct CORS fetch
  const corsImg = await tryLoad(url, true);
  return corsImg;
}

export async function renderTweetShareCard(
  tweet: ExtractedTweet,
  options: ShareCardOptions
): Promise<RenderedShareCard> {
  const palette = PALETTES[options.theme];
  const isMatte = options.frame === 'matte';

  // Upgrade avatar from _normal (48px) to _400x400 so 132px avatar renders razor sharp
  const hdAvatarUrl = tweet.authorAvatarUrl
    ? tweet.authorAvatarUrl.replace(/_normal(\.[a-z]+)$/i, '_400x400$1')
    : undefined;

  const mediaItems = tweet.media.slice(0, 4);

  // Load avatar + media images in parallel
  const [avatarImg, ...loadedMediaRaw] = await Promise.all([
    loadImageSafe(hdAvatarUrl, options.fetchImageDataUrl),
    ...mediaItems.map((m) => loadImageSafe(m.previewUrl || m.url, options.fetchImageDataUrl)),
  ]);

  const loadedMedia = mediaItems.map((item, idx) => ({
    item,
    img: loadedMediaRaw[idx] || null,
  }));

  // Clean body text (avoid repeating article title twice)
  let bodyText = (tweet.text || '').trim();
  const articleTitle = tweet.articleTitle?.trim();
  if (articleTitle && bodyText.startsWith(articleTitle)) {
    bodyText = bodyText.slice(articleTitle.length).trim();
  }
  // Only cap at browser canvas safety ceiling so expanded long posts render in full without truncation
  const MAX_SAFE_BODY_CHARS = 12000;
  if (bodyText.length > MAX_SAFE_BODY_CHARS) {
    bodyText = `${bodyText.slice(0, MAX_SAFE_BODY_CHARS - 1).trimEnd()}…`;
  }

  // Measurement scratch canvas
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 10;
  measureCanvas.height = 10;
  const mctx = measureCanvas.getContext('2d')!;

  const BODY_FONT = `400 46px ${FONT_FAMILY}`;
  const BODY_LINE_H = 66;
  const BLANK_LINE_H = 38;
  const ARTICLE_TITLE_FONT = `700 52px ${FONT_FAMILY}`;
  const ARTICLE_TITLE_LINE_H = 68;
  const QUOTE_FONT = `400 38px ${FONT_FAMILY}`;
  const QUOTE_LINE_H = 54;

  let articleTitleLines: string[] = [];
  if (articleTitle) {
    mctx.font = ARTICLE_TITLE_FONT;
    articleTitleLines = wrapCanvasText(mctx, articleTitle, CONTENT_WIDTH);
  }

  let bodyLines: string[] = [];
  if (bodyText) {
    mctx.font = BODY_FONT;
    bodyLines = wrapCanvasText(mctx, bodyText, CONTENT_WIDTH);
  }

  let quoteLines: string[] = [];
  const quoteText = tweet.quotedTweet?.text?.trim() || '';
  if (tweet.quotedTweet && quoteText) {
    mctx.font = QUOTE_FONT;
    quoteLines = wrapCanvasText(mctx, quoteText, CONTENT_WIDTH - 64).slice(0, 6);
  }

  // Compute dynamic card height
  let y = PAD_TOP;

  // 1. Header height (avatar 132px)
  y += AVATAR_SIZE;

  // 2. Reply context line if reply
  if (tweet.replyToUser) {
    y += 28 + 44;
  }

  // 3. Article title block
  if (articleTitleLines.length > 0) {
    y += 34;
    if (tweet.isArticle) {
      y += 46 + 18; // "𝕏 文章" pill
    }
    y += articleTitleLines.length * ARTICLE_TITLE_LINE_H;
  }

  // 4. Body text block (guard against exceeding Chrome's 16384px max safe canvas height)
  const MAX_SAFE_BODY_LINES = 200;
  if (bodyLines.length > MAX_SAFE_BODY_LINES) {
    bodyLines = [...bodyLines.slice(0, MAX_SAFE_BODY_LINES - 1), `${bodyLines[MAX_SAFE_BODY_LINES - 1]}…`];
  }
  if (bodyLines.length > 0) {
    y += articleTitleLines.length > 0 ? 24 : 36;
    for (const line of bodyLines) {
      y += line === '' ? BLANK_LINE_H : BODY_LINE_H;
    }
  }

  // 5. Media block height
  let mediaHeight = 0;
  if (loadedMedia.length > 0) {
    y += 32;
    if (loadedMedia.length === 1) {
      const img = loadedMedia[0].img;
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const naturalH = Math.round((CONTENT_WIDTH * img.naturalHeight) / img.naturalWidth);
        mediaHeight = Math.max(360, Math.min(1080, naturalH));
      } else {
        mediaHeight = 560;
      }
    } else if (loadedMedia.length === 2) {
      mediaHeight = 560;
    } else {
      mediaHeight = 640;
    }
    y += mediaHeight;
  }

  // 6. Quoted Tweet block height
  let quoteHeight = 0;
  if (tweet.quotedTweet) {
    y += 30;
    quoteHeight = 32 + 46 + 32; // padding + author row
    if (quoteLines.length > 0) {
      quoteHeight += 16 + quoteLines.length * QUOTE_LINE_H;
    }
    y += quoteHeight;
  }

  // 7. Optional timestamp line
  const timestampStr =
    options.showTimestamp && tweet.publishedAt ? formatPublishedTimestamp(tweet.publishedAt) : '';
  if (timestampStr) {
    y += 34 + 44;
  }

  // 8. Footer engagement bar (matching official share_card_official.png)
  if (options.showMetrics) {
    y += 42 + 52;
  }

  const cardHeight = y + PAD_BOTTOM;
  const totalWidth = isMatte ? CARD_WIDTH + MATTE_PAD * 2 : CARD_WIDTH;
  const totalHeight = isMatte ? cardHeight + MATTE_PAD * 2 : cardHeight;

  const canvas = document.createElement('canvas');
  canvas.width = totalWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d')!;

  // Background fill (transparent outside card by default, or matte frame when selected)
  if (isMatte) {
    ctx.fillStyle = palette.matteBg;
    ctx.fillRect(0, 0, totalWidth, totalHeight);
  }

  const cardX = isMatte ? MATTE_PAD : 0;
  const cardY = isMatte ? MATTE_PAD : 0;

  // Card surface with rounded corners
  ctx.save();
  if (isMatte) {
    ctx.shadowColor = palette.shadowColor;
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 10;
  }
  roundedRectPath(ctx, cardX, cardY, CARD_WIDTH, cardHeight, CARD_RADIUS);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  // Clip everything inside the rounded card
  ctx.save();
  roundedRectPath(ctx, cardX, cardY, CARD_WIDTH, cardHeight, CARD_RADIUS);
  ctx.clip();

  // Subtle inner hairline border for dark/dim cards or matte mode
  if (options.theme !== 'light' || isMatte) {
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    roundedRectPath(ctx, cardX + 1, cardY + 1, CARD_WIDTH - 2, cardHeight - 2, CARD_RADIUS - 1);
    ctx.stroke();
  }

  let curY = cardY + PAD_TOP;
  const leftX = cardX + PAD_X;

  // === 1. Header: Avatar + Display Name + Verified + @handle + X Logo ===
  const avatarCenterX = leftX + AVATAR_SIZE / 2;
  const avatarCenterY = curY + AVATAR_SIZE / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, AVATAR_SIZE / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatarImg) {
    drawImageCover(ctx, avatarImg, leftX, curY, AVATAR_SIZE, AVATAR_SIZE);
  } else {
    ctx.fillStyle = '#1D9BF0';
    ctx.fillRect(leftX, curY, AVATAR_SIZE, AVATAR_SIZE);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 58px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (tweet.authorName || tweet.authorHandle || 'X').slice(0, 1).toUpperCase();
    ctx.fillText(initial, avatarCenterX, avatarCenterY + 2);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Subtle avatar border
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, AVATAR_SIZE / 2, 0, Math.PI * 2);
  ctx.strokeStyle = palette.mediaBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top-right X Logo (68x68, right padding 48px, vertically centered in header)
  const logoSize = 68;
  const logoX = cardX + CARD_WIDTH - 48 - logoSize;
  const logoY = curY + Math.round((AVATAR_SIZE - logoSize) / 2);
  drawSvgPath(ctx, X_LOGO_PATH, logoX, logoY, logoSize, palette.primaryText);

  // Author Name + Verified Badge + @handle
  const nameX = leftX + AVATAR_SIZE + 30;
  const maxNameWidth = logoX - nameX - (tweet.isVerified ? 72 : 24);

  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 48px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.primaryText;
  const displayName = truncateText(ctx, tweet.authorName || tweet.authorHandle, maxNameWidth);
  const nameBaselineY = curY + 56;
  ctx.fillText(displayName, nameX, nameBaselineY);

  if (tweet.isVerified) {
    const nameWidth = ctx.measureText(displayName).width;
    const badgeSize = 44;
    const badgeX = nameX + nameWidth + 12;
    const badgeY = nameBaselineY - 37;
    drawSvgPath(ctx, VERIFIED_BG_PATH, badgeX, badgeY, badgeSize, '#1D9BF0');
    drawSvgPath(ctx, VERIFIED_CHECK_PATH, badgeX, badgeY, badgeSize, '#FFFFFF');
  }

  ctx.font = `400 42px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.secondaryText;
  const handleText = truncateText(ctx, `@${tweet.authorHandle}`, logoX - nameX - 24);
  ctx.fillText(handleText, nameX, curY + 114);

  curY += AVATAR_SIZE;

  // === 2. Reply-to line ===
  if (tweet.replyToUser) {
    curY += 28;
    ctx.font = `400 38px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.secondaryText;
    const prefix = '回复 ';
    ctx.fillText(prefix, leftX, curY + 34);
    const pw = ctx.measureText(prefix).width;
    ctx.fillStyle = palette.accent;
    ctx.fillText(`@${tweet.replyToUser}`, leftX + pw, curY + 34);
    curY += 44;
  }

  // === 3. Article Title Block ===
  if (articleTitleLines.length > 0) {
    curY += 34;
    if (tweet.isArticle) {
      const pillW = 148;
      const pillH = 44;
      roundedRectPath(ctx, leftX, curY, pillW, pillH, 12);
      ctx.fillStyle = palette.badgeBg;
      ctx.fill();
      drawSvgPath(ctx, X_LOGO_PATH, leftX + 16, curY + 10, 24, palette.badgeText);
      ctx.font = `600 28px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.badgeText;
      ctx.fillText('文章', leftX + 52, curY + 32);
      curY += pillH + 18;
    }

    ctx.font = ARTICLE_TITLE_FONT;
    ctx.fillStyle = palette.primaryText;
    for (const line of articleTitleLines) {
      ctx.fillText(line, leftX, curY + 50);
      curY += ARTICLE_TITLE_LINE_H;
    }
  }

  // === 4. Body Text ===
  if (bodyLines.length > 0) {
    curY += articleTitleLines.length > 0 ? 24 : 36;
    ctx.font = BODY_FONT;

    for (const line of bodyLines) {
      if (line === '') {
        curY += BLANK_LINE_H;
        continue;
      }
      let segX = leftX;
      const baselineY = curY + 46;
      const segments = tokenizeAccentSegments(line);
      for (const seg of segments) {
        ctx.fillStyle = seg.isAccent ? palette.accent : palette.primaryText;
        ctx.fillText(seg.text, segX, baselineY);
        segX += ctx.measureText(seg.text).width;
      }
      curY += BODY_LINE_H;
    }
  }

  // === 5. Media Grid ===
  if (loadedMedia.length > 0 && mediaHeight > 0) {
    curY += 32;
    const mediaRadius = 32;
    const gap = 6;

    ctx.save();
    roundedRectPath(ctx, leftX, curY, CONTENT_WIDTH, mediaHeight, mediaRadius);
    ctx.clip();

    ctx.fillStyle = palette.mediaPlaceholder;
    ctx.fillRect(leftX, curY, CONTENT_WIDTH, mediaHeight);

    const drawTile = (
      entry: { item: ExtractedTweet['media'][number]; img: HTMLImageElement | null },
      x: number,
      yPos: number,
      w: number,
      h: number
    ) => {
      if (entry.img) {
        drawImageCover(ctx, entry.img, x, yPos, w, h);
      } else {
        ctx.fillStyle = palette.mediaPlaceholder;
        ctx.fillRect(x, yPos, w, h);
        ctx.fillStyle = palette.secondaryText;
        ctx.font = `600 34px ${FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(entry.item.type === 'video' ? 'VIDEO' : 'IMAGE', x + w / 2, yPos + h / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }

      if (entry.item.type === 'video' || entry.item.type === 'gif') {
        if (entry.item.type === 'video') {
          const cx = x + w / 2;
          const cy = yPos + h / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 52, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(29, 155, 240, 0.9)';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - 14, cy - 22);
          ctx.lineTo(cx + 24, cy);
          ctx.lineTo(cx - 14, cy + 22);
          ctx.closePath();
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.restore();
        } else {
          roundedRectPath(ctx, x + 20, yPos + h - 62, 82, 42, 10);
          ctx.fillStyle = 'rgba(15, 20, 25, 0.78)';
          ctx.fill();
          ctx.font = `700 26px ${FONT_FAMILY}`;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('GIF', x + 39, yPos + h - 32);
        }
      }
    };

    if (loadedMedia.length === 1) {
      drawTile(loadedMedia[0], leftX, curY, CONTENT_WIDTH, mediaHeight);
    } else if (loadedMedia.length === 2) {
      const halfW = (CONTENT_WIDTH - gap) / 2;
      drawTile(loadedMedia[0], leftX, curY, halfW, mediaHeight);
      drawTile(loadedMedia[1], leftX + halfW + gap, curY, halfW, mediaHeight);
    } else if (loadedMedia.length === 3) {
      const halfW = (CONTENT_WIDTH - gap) / 2;
      const halfH = (mediaHeight - gap) / 2;
      drawTile(loadedMedia[0], leftX, curY, halfW, mediaHeight);
      drawTile(loadedMedia[1], leftX + halfW + gap, curY, halfW, halfH);
      drawTile(loadedMedia[2], leftX + halfW + gap, curY + halfH + gap, halfW, halfH);
    } else {
      const halfW = (CONTENT_WIDTH - gap) / 2;
      const halfH = (mediaHeight - gap) / 2;
      drawTile(loadedMedia[0], leftX, curY, halfW, halfH);
      drawTile(loadedMedia[1], leftX + halfW + gap, curY, halfW, halfH);
      drawTile(loadedMedia[2], leftX, curY + halfH + gap, halfW, halfH);
      drawTile(loadedMedia[3], leftX + halfW + gap, curY + halfH + gap, halfW, halfH);
    }

    ctx.restore();

    // Hairline border around media container
    roundedRectPath(ctx, leftX + 1, curY + 1, CONTENT_WIDTH - 2, mediaHeight - 2, mediaRadius - 1);
    ctx.strokeStyle = palette.mediaBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    curY += mediaHeight;
  }

  // === 6. Quoted Tweet Card ===
  if (tweet.quotedTweet && quoteHeight > 0) {
    curY += 30;
    roundedRectPath(ctx, leftX, curY, CONTENT_WIDTH, quoteHeight, 32);
    ctx.fillStyle = palette.quoteBg;
    ctx.fill();
    ctx.strokeStyle = palette.quoteBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    let qy = curY + 32;
    const qx = leftX + 32;
    const qName = tweet.quotedTweet.authorName || tweet.quotedTweet.authorHandle || '引用推文';
    ctx.font = `700 38px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.primaryText;
    ctx.fillText(qName, qx, qy + 34);

    if (tweet.quotedTweet.authorHandle) {
      const qNameW = ctx.measureText(qName).width;
      ctx.font = `400 36px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.secondaryText;
      const qHandle = truncateText(
        ctx,
        `@${tweet.quotedTweet.authorHandle}`,
        CONTENT_WIDTH - 64 - qNameW - 16
      );
      ctx.fillText(qHandle, qx + qNameW + 14, qy + 34);
    }
    qy += 46;

    if (quoteLines.length > 0) {
      qy += 16;
      ctx.font = QUOTE_FONT;
      ctx.fillStyle = palette.primaryText;
      for (const line of quoteLines) {
        ctx.fillText(line, qx, qy + 38);
        qy += QUOTE_LINE_H;
      }
    }

    curY += quoteHeight;
  }

  // === 7. Optional Timestamp ===
  if (timestampStr) {
    curY += 34;
    ctx.font = `400 38px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.secondaryText;
    ctx.fillText(timestampStr, leftX, curY + 34);
    curY += 44;
  }

  // === 8. Footer Engagement Row (matching official share_card_official.png) ===
  if (options.showMetrics) {
    curY += 42;
    const metrics: Array<{ icon: keyof typeof ICON_PATHS; label: string }> = [
      { icon: 'reply', label: formatXCardCount(tweet.replyCount) },
      { icon: 'retweet', label: formatXCardCount(tweet.retweetCount) },
      { icon: 'like', label: formatXCardCount(tweet.likeCount) },
    ];
    if (tweet.viewCount > 0) {
      metrics.push({ icon: 'views', label: formatXCardCount(tweet.viewCount) });
    }
    metrics.push({ icon: 'bookmark', label: formatXCardCount(tweet.bookmarkCount) });

    const iconSize = 48;
    const iconTextGap = 16;
    ctx.font = `400 40px ${FONT_FAMILY}`;

    const widths = metrics.map((m) => iconSize + iconTextGap + ctx.measureText(m.label).width);
    const totalItemsW = widths.reduce((sum, w) => sum + w, 0);
    const availableW = CONTENT_WIDTH - 8;
    const spacing =
      metrics.length > 1 ? Math.max(20, (availableW - totalItemsW) / (metrics.length - 1)) : 0;

    let mx = leftX + 4;
    const rowTopY = curY + 2;

    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      drawSvgPath(ctx, ICON_PATHS[m.icon], mx, rowTopY, iconSize, palette.secondaryText);
      ctx.fillStyle = palette.secondaryText;
      ctx.textBaseline = 'middle';
      ctx.fillText(m.label, mx + iconSize + iconTextGap, rowTopY + iconSize / 2 + 2);
      mx += widths[i] + spacing;
    }
    ctx.textBaseline = 'alphabetic';
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export share card PNG'))),
      'image/png'
    );
  });

  const dataUrl = canvas.toDataURL('image/png');

  return {
    canvas,
    blob,
    dataUrl,
    width: totalWidth,
    height: totalHeight,
  };
}

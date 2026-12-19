import type { ExtractedTweet } from '../../shared/types';
import {
  renderTweetShareCard,
  type RenderedShareCard,
  type ShareCardFrame,
  type ShareCardTheme,
} from './tweetCardRenderer';

const MODAL_HOST_ID = 'xbh-share-card-modal-host';

function detectDefaultCardTheme(): ShareCardTheme {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return 'dark';
  if (attr === 'dim') return 'dim';
  if (attr === 'light') return 'light';

  if (document.body) {
    const bg = window.getComputedStyle(document.body).backgroundColor;
    const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      const r = parseInt(match[1], 10);
      const g = parseInt(match[2], 10);
      const b = parseInt(match[3], 10);
      if (r < 12 && g < 12 && b < 12) return 'dark';
      if (r < 40 && g < 55 && b < 70) return 'dim';
    }
  }
  return 'light';
}

async function fetchImageViaExtension(url: string): Promise<string | null> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'FETCH_IMAGE_DATA_URL',
        payload: { url },
      });
      if (res?.ok && typeof res.dataUrl === 'string') {
        return res.dataUrl;
      }
    } catch {
      // Fallback below
    }
  }
  return null;
}

export function openShareCardModal(
  tweet: ExtractedTweet,
  initialTheme?: ShareCardTheme
): void {
  // Close any existing modal first
  document.getElementById(MODAL_HOST_ID)?.remove();

  const host = document.createElement('div');
  host.id = MODAL_HOST_ID;
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.zIndex = '2147483646';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  let theme: ShareCardTheme = initialTheme || detectDefaultCardTheme();
  let frame: ShareCardFrame = 'transparent';
  let showMetrics = true;
  let showTimestamp = false;
  let currentRendered: RenderedShareCard | null = null;
  let renderSeq = 0;

  const isSheetDark = theme !== 'light';

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.58);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Roboto, sans-serif;
      animation: xbhFadeIn 0.16s ease-out;
    }
    @keyframes xbhFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .sheet {
      width: 100%;
      max-width: 456px;
      max-height: 94vh;
      overflow-y: auto;
      border-radius: 26px;
      background: ${isSheetDark ? '#16181C' : '#FFFFFF'};
      color: ${isSheetDark ? '#E7E9EA' : '#0F1419'};
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
      border: 1px solid ${isSheetDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,20,25,0.08)'};
      display: flex;
      flex-direction: column;
      padding: 12px 18px 14px;
      gap: 14px;
    }
    .handle-bar {
      width: 40px;
      height: 4px;
      border-radius: 999px;
      background: ${isSheetDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,20,25,0.18)'};
      margin: 0 auto 2px;
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 2px;
    }
    .title {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .subtitle {
      font-size: 11px;
      color: ${isSheetDark ? '#71767B' : '#536471'};
      margin-left: 8px;
      font-weight: 500;
    }
    .close-btn {
      width: 30px;
      height: 30px;
      border-radius: 999px;
      border: none;
      background: transparent;
      color: ${isSheetDark ? '#8B98A5' : '#536471'};
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .close-btn:hover {
      background: ${isSheetDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,20,25,0.07)'};
      color: ${isSheetDark ? '#FFFFFF' : '#0F1419'};
    }
    .stage {
      background: ${isSheetDark ? '#0B0D10' : '#EFF3F4'};
      border-radius: 20px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      min-height: 200px;
      max-height: 58vh;
      overflow-y: auto;
      overflow-x: hidden;
      position: relative;
    }
    .preview-img {
      width: 100%;
      max-width: 372px;
      height: auto;
      flex-shrink: 0;
      display: block;
      margin: 0 auto;
      border-radius: 14px;
      filter: drop-shadow(0 6px 20px rgba(15, 20, 25, 0.10));
      transition: opacity 0.15s ease;
    }
    .loading {
      font-size: 13px;
      color: ${isSheetDark ? '#8B98A5' : '#536471'};
      padding: 40px 0;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .chip-group {
      display: inline-flex;
      background: ${isSheetDark ? 'rgba(255,255,255,0.06)' : '#EFF3F4'};
      padding: 3px;
      border-radius: 999px;
      gap: 2px;
    }
    .chip {
      border: none;
      background: transparent;
      color: ${isSheetDark ? '#8B98A5' : '#536471'};
      font-size: 12px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .chip.active {
      background: ${isSheetDark ? '#2F3336' : '#FFFFFF'};
      color: ${isSheetDark ? '#E7E9EA' : '#0F1419'};
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
    }
    .toggle-chip {
      border: 1px solid ${isSheetDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,20,25,0.12)'};
      background: transparent;
      color: ${isSheetDark ? '#8B98A5' : '#536471'};
      font-size: 12px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .toggle-chip.active {
      border-color: rgba(29, 155, 240, 0.45);
      background: rgba(29, 155, 240, 0.12);
      color: #1D9BF0;
    }
    .actions {
      display: flex;
      flex-direction: column;
      border-top: 1px solid ${isSheetDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,20,25,0.07)'};
      padding-top: 6px;
      gap: 2px;
    }
    .action-row {
      width: 100%;
      border: none;
      background: transparent;
      color: ${isSheetDark ? '#E7E9EA' : '#0F1419'};
      padding: 13px 10px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
      transition: background 0.14s ease;
    }
    .action-row:hover {
      background: ${isSheetDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,20,25,0.05)'};
    }
    .action-row:disabled {
      opacity: 0.45;
      cursor: wait;
    }
    .action-row svg {
      width: 21px;
      height: 21px;
      flex-shrink: 0;
      color: ${isSheetDark ? '#E7E9EA' : '#0F1419'};
    }
    .action-hint {
      margin-left: auto;
      font-size: 12px;
      color: #1D9BF0;
      font-weight: 600;
    }
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';

  backdrop.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-label="帖子截图卡片">
      <div class="handle-bar"></div>
      <div class="top-bar">
        <div>
          <span class="title">截图</span>
          <span class="subtitle" data-role="dims">1080px HD</span>
        </div>
        <button type="button" class="close-btn" data-role="close" title="关闭 (Esc)">✕</button>
      </div>

      <div class="stage" data-role="stage">
        <div class="loading" data-role="loading">正在生成高清截图卡片…</div>
        <img class="preview-img" data-role="preview" alt="X 帖子截图预览" style="display:none;" />
      </div>

      <div class="controls">
        <div class="chip-group" data-role="theme-group">
          <button type="button" class="chip" data-theme="light">浅色</button>
          <button type="button" class="chip" data-theme="dim">暗淡</button>
          <button type="button" class="chip" data-theme="dark">纯黑</button>
        </div>
        <div class="chip-group" data-role="frame-group">
          <button type="button" class="chip" data-frame="transparent">透明圆角</button>
          <button type="button" class="chip" data-frame="matte">灰底边距</button>
        </div>
        <button type="button" class="toggle-chip" data-toggle="metrics">互动数据</button>
        <button type="button" class="toggle-chip" data-toggle="timestamp">时间</button>
      </div>

      <div class="actions">
        <button type="button" class="action-row" data-role="download" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          <span>保存到本地</span>
          <span class="action-hint" data-role="download-status"></span>
        </button>

        <button type="button" class="action-row" data-role="copy" disabled>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span>复制到剪贴板</span>
          <span class="action-hint" data-role="copy-status"></span>
        </button>
      </div>
    </div>
  `;

  shadow.appendChild(style);
  shadow.appendChild(backdrop);

  const previewImg = shadow.querySelector('[data-role="preview"]') as HTMLImageElement;
  const loadingEl = shadow.querySelector('[data-role="loading"]') as HTMLElement;
  const dimsEl = shadow.querySelector('[data-role="dims"]') as HTMLElement;
  const downloadBtn = shadow.querySelector('[data-role="download"]') as HTMLButtonElement;
  const copyBtn = shadow.querySelector('[data-role="copy"]') as HTMLButtonElement;
  const downloadStatus = shadow.querySelector('[data-role="download-status"]') as HTMLElement;
  const copyStatus = shadow.querySelector('[data-role="copy-status"]') as HTMLElement;
  const closeBtn = shadow.querySelector('[data-role="close"]') as HTMLButtonElement;

  const cleanup = () => {
    window.removeEventListener('keydown', onKeyDown);
    host.remove();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };
  window.addEventListener('keydown', onKeyDown);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanup();
  });
  closeBtn.addEventListener('click', cleanup);

  const syncControlStates = () => {
    shadow.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme') === theme);
    });
    shadow.querySelectorAll('[data-frame]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-frame') === frame);
    });
    shadow
      .querySelector('[data-toggle="metrics"]')
      ?.classList.toggle('active', showMetrics);
    shadow
      .querySelector('[data-toggle="timestamp"]')
      ?.classList.toggle('active', showTimestamp);
  };

  const renderNow = async () => {
    const seq = ++renderSeq;
    syncControlStates();
    previewImg.style.opacity = '0.55';
    downloadBtn.disabled = true;
    copyBtn.disabled = true;
    downloadStatus.textContent = '';
    copyStatus.textContent = '';

    try {
      const rendered = await renderTweetShareCard(tweet, {
        theme,
        frame,
        showMetrics,
        showTimestamp,
        fetchImageDataUrl: fetchImageViaExtension,
      });
      if (seq !== renderSeq) return;
      currentRendered = rendered;
      previewImg.src = rendered.dataUrl;
      previewImg.style.display = 'block';
      previewImg.style.opacity = '1';
      loadingEl.style.display = 'none';
      dimsEl.textContent = `${rendered.width} × ${rendered.height} PNG`;
      downloadBtn.disabled = false;
      copyBtn.disabled = false;
    } catch (err) {
      if (seq !== renderSeq) return;
      loadingEl.style.display = 'block';
      loadingEl.textContent = `生成失败：${err instanceof Error ? err.message : '未知错误'}`;
    }
  };

  shadow.querySelectorAll('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      theme = (btn.getAttribute('data-theme') as ShareCardTheme) || 'light';
      renderNow();
    });
  });

  shadow.querySelectorAll('[data-frame]').forEach((btn) => {
    btn.addEventListener('click', () => {
      frame = (btn.getAttribute('data-frame') as ShareCardFrame) || 'transparent';
      renderNow();
    });
  });

  shadow.querySelector('[data-toggle="metrics"]')?.addEventListener('click', () => {
    showMetrics = !showMetrics;
    renderNow();
  });

  shadow.querySelector('[data-toggle="timestamp"]')?.addEventListener('click', () => {
    showTimestamp = !showTimestamp;
    renderNow();
  });

  downloadBtn.addEventListener('click', () => {
    if (!currentRendered) return;
    const url = URL.createObjectURL(currentRendered.blob);
    const a = document.createElement('a');
    a.href = url;
    const safeHandle = (tweet.authorHandle || 'x').replace(/[^a-zA-Z0-9_-]/g, '');
    a.download = `x-post-${safeHandle}-${tweet.id}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    downloadStatus.textContent = '已保存 ✓';
    window.setTimeout(() => {
      downloadStatus.textContent = '';
    }, 2200);
  });

  copyBtn.addEventListener('click', async () => {
    if (!currentRendered) return;
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('当前页面不支持图片剪贴板');
      }
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': currentRendered.blob }),
      ]);
      copyStatus.textContent = '已复制 ✓';
      window.setTimeout(() => {
        copyStatus.textContent = '';
      }, 2200);
    } catch {
      copyStatus.textContent = '复制失败，请点保存';
    }
  });

  renderNow();
}

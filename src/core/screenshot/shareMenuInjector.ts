import { DomExtractor } from '../domReader/domExtractor';
import { openShareCardModal } from './shareCardModal';

const MENU_ITEM_ID = 'xbh-share-menu-screenshot-item';

// Viewfinder + camera icon matching X mobile Share -> Screenshot (截图)
const SCREENSHOT_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="18.75" height="18.75" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 8V6a2 2 0 0 1 2-2h2"></path>
    <path d="M16 4h2a2 2 0 0 1 2 2v2"></path>
    <path d="M20 16v2a2 2 0 0 1-2 2h-2"></path>
    <path d="M8 20H6a2 2 0 0 1-2-2v-2"></path>
    <circle cx="12" cy="12" r="3.2"></circle>
  </svg>
`;

const SHARE_MENU_TEXT_HINTS = [
  '复制链接',
  '通过聊天发送',
  '帖子分享途径',
  '通过私信发送',
  'copy link',
  'share post via',
  'send via direct message',
  'send via chat',
  'リンクをコピー',
];

function isShareButton(el: HTMLElement): boolean {
  const btn = el.closest('button');
  if (!btn) return false;
  if (!btn.closest('article[data-testid="tweet"]')) return false;
  if (!btn.closest('[role="group"]')) return false;

  const label = (btn.getAttribute('aria-label') || '').toLowerCase();
  return (
    label.includes('分享') ||
    label.includes('share') ||
    label.includes('共有') ||
    label.includes('compartir') ||
    label.includes('partager')
  );
}

function isShareDropdownMenu(menu: Element): boolean {
  const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
  if (items.length === 0) return false;
  const combined = items
    .map((el) => (el.textContent || '').trim().toLowerCase())
    .join('\n');
  return SHARE_MENU_TEXT_HINTS.some((hint) => combined.includes(hint));
}

function dismissXMenu(): void {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
  );
  // Also click transparent layers backdrop if X keeps it mounted
  const layers = document.getElementById('layers');
  if (layers) {
    const dismissBackdrop = layers.querySelector('[data-testid="mask"]') as HTMLElement | null;
    dismissBackdrop?.click();
  }
}

/**
 * Injects a native-styled "截图" (Screenshot) menu item into X's Share dropdown menu,
 * replicating X mobile's Share -> Screenshot card generator on desktop web X.
 */
export class ShareMenuInjector {
  private lastShareArticle: Element | null = null;
  private lastShareClickedAt = 0;
  private observer: MutationObserver | null = null;
  private boundOnClick: (e: MouseEvent) => void;

  constructor() {
    this.boundOnClick = this.handleDocumentClick.bind(this);
  }

  start(): void {
    document.addEventListener('click', this.boundOnClick, true);

    this.observer = new MutationObserver(() => {
      this.tryInjectIntoOpenMenus();
    });

    const target = document.body || document.documentElement;
    this.observer.observe(target, { childList: true, subtree: true });
  }

  stop(): void {
    document.removeEventListener('click', this.boundOnClick, true);
    this.observer?.disconnect();
    this.observer = null;
  }

  private handleDocumentClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (!isShareButton(target)) return;

    const article = target.closest('article[data-testid="tweet"]');
    if (!article) return;

    this.lastShareArticle = article;
    this.lastShareClickedAt = Date.now();

    // Check immediately on next microtasks in case menu mounts synchronously
    window.setTimeout(() => this.tryInjectIntoOpenMenus(), 40);
    window.setTimeout(() => this.tryInjectIntoOpenMenus(), 160);
  }

  private tryInjectIntoOpenMenus(): void {
    if (!this.lastShareArticle) return;
    if (Date.now() - this.lastShareClickedAt > 4000) return;

    const menus = document.querySelectorAll('[role="menu"]');
    for (const menu of menus) {
      if (menu.querySelector(`#${MENU_ITEM_ID}`)) continue;
      if (!isShareDropdownMenu(menu)) continue;

      const templateItem = menu.querySelector('[role="menuitem"]') as HTMLElement | null;
      if (!templateItem || !templateItem.parentElement) continue;

      const item = this.buildMenuItem(templateItem, this.lastShareArticle);
      templateItem.parentElement.appendChild(item);
    }
  }

  private buildMenuItem(templateItem: HTMLElement, article: Element): HTMLElement {
    const clone = templateItem.cloneNode(true) as HTMLElement;
    clone.id = MENU_ITEM_ID;
    clone.setAttribute('data-xbh-action', 'screenshot');

    // Replace icon SVG while preserving X's wrapper alignment & theme text color
    const existingSvg = clone.querySelector('svg');
    if (existingSvg && existingSvg.parentElement) {
      const iconHost = existingSvg.parentElement;
      const computedColor = window.getComputedStyle(existingSvg).color;
      iconHost.innerHTML = SCREENSHOT_ICON_SVG;
      const newSvg = iconHost.querySelector('svg');
      if (newSvg && computedColor) {
        newSvg.style.color = computedColor;
      }
    }

    // Replace label text in the deepest text-bearing span/div
    const textLeaves = Array.from(clone.querySelectorAll('span, div')).filter(
      (el) => el.children.length === 0 && (el.textContent || '').trim().length > 0
    );
    const labelText = document.documentElement.lang?.toLowerCase().startsWith('zh')
      ? '截图'
      : 'Screenshot';

    if (textLeaves.length > 0) {
      textLeaves[0].textContent = labelText;
      for (let i = 1; i < textLeaves.length; i++) {
        textLeaves[i].textContent = '';
      }
    } else {
      clone.textContent = labelText;
    }

    clone.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const tweet = DomExtractor.extractTweetFromElement(article, window.location.origin, {
        allowAds: true,
      });
      dismissXMenu();

      if (tweet) {
        openShareCardModal(tweet);
      }
    });

    return clone;
  }
}

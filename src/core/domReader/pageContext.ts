import type { PageContextType } from '../../shared/types';

export interface PageContextInfo {
  pageType: PageContextType;
  mainStatusId: string | null;
  mainStatusAuthor: string | null;
  mainStatusUrl: string | null;
  pageUrl: string;
}

const RESERVED_TOP_PATHS = new Set([
  'home',
  'explore',
  'notifications',
  'messages',
  'settings',
  'compose',
  'search',
  'bookmarks',
  'lists',
  'i',
  'tos',
  'privacy',
  'jobs',
  'grok',
]);

export function classifyPageContext(urlString: string = window.location.href): PageContextInfo {
  let pathname = '/';
  let origin = 'https://x.com';
  try {
    const parsed = new URL(urlString);
    pathname = parsed.pathname || '/';
    origin = parsed.origin || 'https://x.com';
  } catch {
    pathname = window.location.pathname || '/';
  }

  const statusMatch = pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
  if (statusMatch) {
    const author = statusMatch[1] === 'i' ? null : statusMatch[1];
    const id = statusMatch[2];
    return {
      pageType: 'status',
      mainStatusId: id,
      mainStatusAuthor: author,
      mainStatusUrl: `${origin}/${statusMatch[1]}/status/${id}`,
      pageUrl: urlString,
    };
  }

  const base = {
    mainStatusId: null,
    mainStatusAuthor: null,
    mainStatusUrl: null,
    pageUrl: urlString,
  };

  if (pathname === '/' || pathname === '/home') {
    return { ...base, pageType: 'home' };
  }
  if (pathname.startsWith('/search')) {
    return { ...base, pageType: 'search' };
  }
  if (pathname.startsWith('/explore')) {
    return { ...base, pageType: 'explore' };
  }
  if (pathname.startsWith('/i/bookmarks') || pathname.startsWith('/bookmarks')) {
    return { ...base, pageType: 'bookmarks' };
  }
  if (pathname.includes('/lists')) {
    return { ...base, pageType: 'lists' };
  }

  const firstSegment = pathname.split('/').filter(Boolean)[0]?.toLowerCase();
  if (firstSegment && !RESERVED_TOP_PATHS.has(firstSegment)) {
    return { ...base, pageType: 'profile' };
  }

  return { ...base, pageType: 'other' };
}

export function shouldRecordOnPage(
  tweetId: string,
  context: PageContextInfo,
  recordStatusReplies: boolean
): boolean {
  if (context.pageType === 'status' && context.mainStatusId) {
    if (recordStatusReplies) return true;
    return tweetId === context.mainStatusId;
  }

  try {
    const pathname = new URL(context.pageUrl).pathname;
    const blockedPrefixes = ['/notifications', '/messages', '/settings', '/compose'];
    if (blockedPrefixes.some((p) => pathname.startsWith(p))) {
      return false;
    }
  } catch {
    // Ignore malformed URLs in test environments
  }

  return true;
}

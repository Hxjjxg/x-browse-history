import type { PageContextType } from '../../shared/types';

export interface PageContextInfo {
  pageType: PageContextType;
  mainStatusId: string | null;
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
  try {
    pathname = new URL(urlString).pathname || '/';
  } catch {
    pathname = window.location.pathname || '/';
  }

  const statusMatch = pathname.match(/\/status\/(\d+)/);
  if (statusMatch) {
    return {
      pageType: 'status',
      mainStatusId: statusMatch[1],
      pageUrl: urlString,
    };
  }

  if (pathname === '/' || pathname === '/home') {
    return { pageType: 'home', mainStatusId: null, pageUrl: urlString };
  }
  if (pathname.startsWith('/search')) {
    return { pageType: 'search', mainStatusId: null, pageUrl: urlString };
  }
  if (pathname.startsWith('/explore')) {
    return { pageType: 'explore', mainStatusId: null, pageUrl: urlString };
  }
  if (pathname.startsWith('/i/bookmarks') || pathname.startsWith('/bookmarks')) {
    return { pageType: 'bookmarks', mainStatusId: null, pageUrl: urlString };
  }
  if (pathname.includes('/lists')) {
    return { pageType: 'lists', mainStatusId: null, pageUrl: urlString };
  }

  const firstSegment = pathname.split('/').filter(Boolean)[0]?.toLowerCase();
  if (firstSegment && !RESERVED_TOP_PATHS.has(firstSegment)) {
    return { pageType: 'profile', mainStatusId: null, pageUrl: urlString };
  }

  return { pageType: 'other', mainStatusId: null, pageUrl: urlString };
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

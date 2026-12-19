import { describe, expect, it } from 'vitest';
import { classifyPageContext, shouldRecordOnPage } from '../src/core/domReader/pageContext';

describe('pageContext', () => {
  it('classifies X URLs accurately', () => {
    expect(classifyPageContext('https://x.com/home').pageType).toBe('home');
    expect(classifyPageContext('https://x.com/').pageType).toBe('home');

    const status = classifyPageContext('https://x.com/hodu382759/status/2134320324716224637');
    expect(status.pageType).toBe('status');
    expect(status.mainStatusId).toBe('2134320324716224637');
    expect(status.mainStatusAuthor).toBe('hodu382759');
    expect(status.mainStatusUrl).toBe('https://x.com/hodu382759/status/2134320324716224637');

    expect(classifyPageContext('https://x.com/search?q=ai').pageType).toBe('search');
    expect(classifyPageContext('https://x.com/i/bookmarks').pageType).toBe('bookmarks');
    expect(classifyPageContext('https://x.com/elonmusk').pageType).toBe('profile');
    expect(classifyPageContext('https://x.com/notifications').pageType).toBe('other');
  });

  it('respects recordStatusReplies on status pages and skips system pages', () => {
    const status = classifyPageContext('https://x.com/alice/status/100');
    expect(shouldRecordOnPage('100', status, false)).toBe(true);
    expect(shouldRecordOnPage('200', status, false)).toBe(false);
    expect(shouldRecordOnPage('200', status, true)).toBe(true);

    const notifications = classifyPageContext('https://x.com/notifications');
    expect(shouldRecordOnPage('100', notifications, false)).toBe(false);
  });
});

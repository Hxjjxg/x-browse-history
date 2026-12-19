import { HistoryRepository } from '../../core/storage/historyRepository';
import { loadSettings } from '../../shared/settings';
import type { ViewedTweetPayload } from '../../shared/types';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'RECORD_VIEWED_TWEETS') {
    const items: ViewedTweetPayload[] = message.payload?.items || [];
    loadSettings()
      .then((settings) => HistoryRepository.recordViewedBatch(items, settings.maxRecords))
      .then((count) => sendResponse({ ok: true, saved: count }))
      .catch((err) => {
        console.error('[XBrowseHistory] Failed to save viewed tweets:', err);
        sendResponse({ ok: false, error: err?.message || 'Unknown error' });
      });
    return true;
  }

  if (message?.type === 'OPEN_HISTORY_PAGE') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === 'GET_STATS') {
    HistoryRepository.getStats()
      .then((stats) => sendResponse({ ok: true, stats }))
      .catch((err) => sendResponse({ ok: false, error: err?.message }));
    return true;
  }

  return false;
});

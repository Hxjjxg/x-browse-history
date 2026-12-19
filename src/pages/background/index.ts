import { HistoryRepository } from '../../core/storage/historyRepository';
import { loadSettings } from '../../shared/settings';
import type { ViewedTweetPayload } from '../../shared/types';

const ALLOWED_IMAGE_HOSTS = new Set([
  'pbs.twimg.com',
  'abs.twimg.com',
  'ton.twimg.com',
  'video.twimg.com',
]);

async function fetchImageAsDataUrl(rawUrl: string): Promise<string> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
    throw new Error(`Disallowed image host: ${parsed.hostname}`);
  }

  const res = await fetch(parsed.toString(), { credentials: 'omit' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    throw new Error(`Non-image content-type: ${contentType}`);
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > 12 * 1024 * 1024) {
    throw new Error('Image exceeds 12MB limit');
  }

  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const mime = contentType.split(';')[0].trim();
  return `data:${mime};base64,${btoa(binary)}`;
}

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

  if (message?.type === 'GET_RECENT_RECORDED_IDS') {
    const limit = typeof message.payload?.limit === 'number' ? message.payload.limit : 2000;
    HistoryRepository.getRecentIds(limit)
      .then((ids) => sendResponse({ ok: true, ids }))
      .catch((err) => sendResponse({ ok: false, ids: [], error: err?.message }));
    return true;
  }

  if (message?.type === 'FETCH_IMAGE_DATA_URL') {
    const url = typeof message.payload?.url === 'string' ? message.payload.url : '';
    fetchImageAsDataUrl(url)
      .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Fetch failed' }));
    return true;
  }

  return false;
});

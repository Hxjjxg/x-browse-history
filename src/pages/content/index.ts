import { HistoryObserver } from '../../core/domReader/historyObserver';
import { ShareMenuInjector } from '../../core/screenshot/shareMenuInjector';
import { loadSettings, subscribeSettings } from '../../shared/settings';
import type { ViewedTweetPayload } from '../../shared/types';

const pendingQueue: ViewedTweetPayload[] = [];
let flushTimer: number | null = null;
let observer: HistoryObserver | null = null;
let shareMenuInjector: ShareMenuInjector | null = null;

function flushQueue(): void {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingQueue.length === 0 || !chrome.runtime?.id) return;

  const batch = pendingQueue.splice(0, pendingQueue.length);
  chrome.runtime
    .sendMessage({
      type: 'RECORD_VIEWED_TWEETS',
      payload: { items: batch },
    })
    .catch((err) => {
      if (err?.message?.includes('Extension context invalidated')) {
        observer?.stop();
      }
    });
}

function enqueueViewed(item: ViewedTweetPayload): void {
  pendingQueue.push(item);
  if (pendingQueue.length >= 10) {
    flushQueue();
    return;
  }
  if (flushTimer === null) {
    flushTimer = window.setTimeout(flushQueue, 800);
  }
}

function openHistoryPage(): void {
  if (!chrome.runtime?.id) return;
  chrome.runtime.sendMessage({ type: 'OPEN_HISTORY_PAGE' }).catch(() => {});
}

async function hydrateRecentRecordedIds(): Promise<void> {
  if (!chrome.runtime?.id || !observer) return;
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'GET_RECENT_RECORDED_IDS',
      payload: { limit: 2000 },
    });
    if (res?.ok && Array.isArray(res.ids)) {
      observer.seedKnownRecordedIds(res.ids);
    }
  } catch {
    // Ignore if background is waking up or context invalidated
  }
}

async function bootstrap(): Promise<void> {
  const settings = await loadSettings();
  observer = new HistoryObserver(settings, enqueueViewed, openHistoryPage);
  observer.start();

  shareMenuInjector = new ShareMenuInjector();
  shareMenuInjector.start();

  if (settings.persistRecordedMark) {
    hydrateRecentRecordedIds();
  }

  subscribeSettings((nextSettings) => {
    observer?.updateSettings(nextSettings);
    if (nextSettings.persistRecordedMark) {
      hydrateRecentRecordedIds();
    }
  });

  window.addEventListener('pagehide', flushQueue);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushQueue();
    }
  });
}

bootstrap();

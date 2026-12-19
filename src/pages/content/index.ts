import { HistoryObserver } from '../../core/domReader/historyObserver';
import { loadSettings, subscribeSettings } from '../../shared/settings';
import type { ViewedTweetPayload } from '../../shared/types';

const pendingQueue: ViewedTweetPayload[] = [];
let flushTimer: number | null = null;
let observer: HistoryObserver | null = null;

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

async function bootstrap(): Promise<void> {
  const settings = await loadSettings();
  observer = new HistoryObserver(settings, enqueueViewed, openHistoryPage);
  observer.start();

  subscribeSettings((nextSettings) => {
    observer?.updateSettings(nextSettings);
  });

  window.addEventListener('pagehide', flushQueue);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushQueue();
    }
  });
}

bootstrap();

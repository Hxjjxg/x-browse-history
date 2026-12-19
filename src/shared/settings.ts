import { DEFAULT_HISTORY_SETTINGS, type HistorySettings } from './types';

const STORAGE_KEY = 'xBrowseHistorySettings';

export async function loadSettings(): Promise<HistorySettings> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return { ...DEFAULT_HISTORY_SETTINGS };
  }
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return {
    ...DEFAULT_HISTORY_SETTINGS,
    ...(result[STORAGE_KEY] || {}),
  };
}

export async function saveSettings(partial: Partial<HistorySettings>): Promise<HistorySettings> {
  const current = await loadSettings();
  const next: HistorySettings = {
    ...current,
    ...partial,
  };
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }
  return next;
}

export function subscribeSettings(cb: (settings: HistorySettings) => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string
  ) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    cb({
      ...DEFAULT_HISTORY_SETTINGS,
      ...(changes[STORAGE_KEY].newValue || {}),
    });
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

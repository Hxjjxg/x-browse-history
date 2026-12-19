import Dexie, { type Table } from 'dexie';
import type { HistoryRecord, VisitLog } from '../../shared/types';

export class XBrowseHistoryDB extends Dexie {
  history!: Table<HistoryRecord, string>;
  visitLogs!: Table<VisitLog, number>;

  constructor() {
    super('XBrowseHistoryDB');

    this.version(1).stores({
      history:
        'id, lastViewedAt, firstViewedAt, publishedAt, authorHandle, lastPageType, visitCount, totalDwellMs, hasMedia, starredFlag',
      visitLogs: '++logId, tweetId, viewedAt, pageType',
    });
  }
}

export const db = new XBrowseHistoryDB();

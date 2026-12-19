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

    this.version(2)
      .stores({
        history:
          'id, lastViewedAt, firstViewedAt, publishedAt, authorHandle, lastPageType, visitCount, totalDwellMs, hasMedia, starredFlag, replyFlag, parentTweetId',
        visitLogs: '++logId, tweetId, viewedAt, pageType',
      })
      .upgrade((tx) =>
        tx
          .table('history')
          .toCollection()
          .modify((record: HistoryRecord) => {
            const isReply = Boolean(record.isReply || record.replyToUser || record.parentTweetId);
            record.isReply = isReply;
            record.replyFlag = isReply ? 1 : 0;
          })
      );
  }
}

export const db = new XBrowseHistoryDB();

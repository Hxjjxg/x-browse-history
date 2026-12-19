import { db } from './db';
import type {
  HistoryRecord,
  HistoryStats,
  ViewedTweetPayload,
  VisitLog,
} from '../../shared/types';

export const HistoryRepository = {
  async recordViewedBatch(payloads: ViewedTweetPayload[], maxRecords = 20000): Promise<number> {
    if (payloads.length === 0) return 0;

    let savedCount = 0;

    await db.transaction('rw', [db.history, db.visitLogs], async () => {
      for (const item of payloads) {
        const { tweet, viewedAt, dwellMs, pageType, pageUrl } = item;
        const existing = await db.history.get(tweet.id);

        if (existing) {
          const keepText =
            (tweet.text?.length || 0) >= (existing.text?.length || 0)
              ? tweet.text
              : existing.text;
          const keepMedia =
            (tweet.media?.length || 0) >= (existing.media?.length || 0)
              ? tweet.media
              : existing.media;
          const keepQuoted = tweet.quotedTweet || existing.quotedTweet;

          await db.history.update(tweet.id, {
            tweetUrl: tweet.tweetUrl || existing.tweetUrl,
            authorName: tweet.authorName || existing.authorName,
            authorHandle: tweet.authorHandle || existing.authorHandle,
            authorAvatarUrl: tweet.authorAvatarUrl || existing.authorAvatarUrl,
            isVerified: tweet.isVerified || existing.isVerified,
            text: keepText,
            isTruncated: keepText === tweet.text ? tweet.isTruncated : existing.isTruncated,
            isLongform: tweet.isLongform || existing.isLongform,
            isArticle: Boolean(tweet.isArticle || existing.isArticle),
            articleTitle: tweet.articleTitle || existing.articleTitle,
            publishedAt: tweet.publishedAt ?? existing.publishedAt,
            media: keepMedia,
            hasMedia: keepMedia.length > 0 ? 1 : 0,
            quotedTweet: keepQuoted,
            cardTitle: tweet.cardTitle || existing.cardTitle,
            cardDomain: tweet.cardDomain || existing.cardDomain,
            replyToUser: tweet.replyToUser || existing.replyToUser,
            isReply: Boolean(tweet.isReply || existing.isReply || tweet.replyToUser || existing.replyToUser),
            replyFlag:
              tweet.isReply || existing.isReply || tweet.replyToUser || existing.replyToUser
                ? 1
                : 0,
            parentTweetId: tweet.parentTweetId || existing.parentTweetId,
            parentTweetUrl: tweet.parentTweetUrl || existing.parentTweetUrl,
            socialContext: tweet.socialContext || existing.socialContext,
            replyCount: Math.max(tweet.replyCount || 0, existing.replyCount || 0),
            retweetCount: Math.max(tweet.retweetCount || 0, existing.retweetCount || 0),
            likeCount: Math.max(tweet.likeCount || 0, existing.likeCount || 0),
            bookmarkCount: Math.max(tweet.bookmarkCount || 0, existing.bookmarkCount || 0),
            viewCount: Math.max(tweet.viewCount || 0, existing.viewCount || 0),
            lastViewedAt: Math.max(viewedAt, existing.lastViewedAt),
            visitCount: (existing.visitCount || 1) + 1,
            totalDwellMs: (existing.totalDwellMs || 0) + Math.max(0, dwellMs),
            lastPageType: pageType,
            lastPageUrl: pageUrl,
          });
        } else {
          const isReply = Boolean(tweet.isReply || tweet.replyToUser || tweet.parentTweetId);
          const record: HistoryRecord = {
            ...tweet,
            isReply,
            firstViewedAt: viewedAt,
            lastViewedAt: viewedAt,
            visitCount: 1,
            totalDwellMs: Math.max(0, dwellMs),
            lastPageType: pageType,
            lastPageUrl: pageUrl,
            isStarred: false,
            hasMedia: (tweet.media?.length || 0) > 0 ? 1 : 0,
            starredFlag: 0,
            replyFlag: isReply ? 1 : 0,
          };
          await db.history.put(record);
        }

        const visitLog: VisitLog = {
          tweetId: tweet.id,
          viewedAt,
          dwellMs: Math.max(0, dwellMs),
          pageType,
          pageUrl,
        };
        await db.visitLogs.add(visitLog);
        savedCount += 1;
      }

      // Enforce retention cap on oldest unstarred records
      if (maxRecords > 0) {
        const total = await db.history.count();
        if (total > maxRecords) {
          const overflow = total - maxRecords;
          const oldest = await db.history
            .orderBy('lastViewedAt')
            .filter((r) => !r.isStarred)
            .limit(overflow)
            .primaryKeys();
          if (oldest.length > 0) {
            await db.history.bulkDelete(oldest);
          }
        }
      }
    });

    return savedCount;
  },

  async getStats(): Promise<HistoryStats> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();

    const [totalTweets, todayTweets, totalVisits, starredTweets] = await Promise.all([
      db.history.count(),
      db.history.where('lastViewedAt').aboveOrEqual(todayTs).count(),
      db.visitLogs.count(),
      db.history.where('starredFlag').equals(1).count(),
    ]);

    return { totalTweets, todayTweets, totalVisits, starredTweets };
  },

  async getRecent(limit = 5): Promise<HistoryRecord[]> {
    return db.history.orderBy('lastViewedAt').reverse().limit(limit).toArray();
  },

  async getRecentIds(limit = 2000): Promise<string[]> {
    return db.history.orderBy('lastViewedAt').reverse().limit(limit).primaryKeys();
  },

  async toggleStar(id: string): Promise<boolean> {
    const existing = await db.history.get(id);
    if (!existing) return false;
    const next = !existing.isStarred;
    await db.history.update(id, { isStarred: next, starredFlag: next ? 1 : 0 });
    return next;
  },

  async deleteRecord(id: string): Promise<void> {
    await db.transaction('rw', [db.history, db.visitLogs], async () => {
      await db.history.delete(id);
      await db.visitLogs.where('tweetId').equals(id).delete();
    });
  },

  async clearOlderThan(cutoffTimestamp: number): Promise<number> {
    let removed = 0;
    await db.transaction('rw', [db.history, db.visitLogs], async () => {
      const oldRecords = await db.history
        .where('lastViewedAt')
        .below(cutoffTimestamp)
        .filter((r) => !r.isStarred)
        .primaryKeys();
      removed = oldRecords.length;
      if (oldRecords.length > 0) {
        await db.history.bulkDelete(oldRecords);
      }
      await db.visitLogs.where('viewedAt').below(cutoffTimestamp).delete();
    });
    return removed;
  },

  async clearAll(keepStarred = false): Promise<void> {
    await db.transaction('rw', [db.history, db.visitLogs], async () => {
      if (keepStarred) {
        const unstarred = await db.history.where('starredFlag').equals(0).primaryKeys();
        await db.history.bulkDelete(unstarred);
      } else {
        await db.history.clear();
        await db.visitLogs.clear();
      }
    });
  },

  async exportJSON(): Promise<{ version: number; exportedAt: number; history: HistoryRecord[]; visitLogs: VisitLog[] }> {
    const [history, visitLogs] = await Promise.all([
      db.history.orderBy('lastViewedAt').reverse().toArray(),
      db.visitLogs.orderBy('viewedAt').reverse().toArray(),
    ]);
    return {
      version: 1,
      exportedAt: Date.now(),
      history,
      visitLogs,
    };
  },

  async importJSON(raw: { history?: HistoryRecord[]; visitLogs?: VisitLog[] }): Promise<number> {
    const records = Array.isArray(raw.history) ? raw.history : [];
    const logs = Array.isArray(raw.visitLogs) ? raw.visitLogs : [];

    await db.transaction('rw', [db.history, db.visitLogs], async () => {
      if (records.length > 0) {
        const normalized = records.map((r) => {
          const isReply = Boolean(r.isReply || r.replyToUser || r.parentTweetId);
          return {
            ...r,
            isReply,
            hasMedia: (r.media?.length || 0) > 0 ? (1 as const) : (0 as const),
            starredFlag: r.isStarred ? (1 as const) : (0 as const),
            replyFlag: isReply ? (1 as const) : (0 as const),
          };
        });
        await db.history.bulkPut(normalized);
      }
      if (logs.length > 0) {
        const stripped = logs.map(({ logId: _ignore, ...rest }) => rest);
        await db.visitLogs.bulkAdd(stripped);
      }
    });

    return records.length;
  },

  exportMarkdown(records: HistoryRecord[]): string {
    const lines: string[] = [
      `# X Browse History`,
      ``,
      `Exported at: ${new Date().toLocaleString()} (${records.length} posts)`,
      ``,
    ];

    for (const r of records) {
      const viewed = new Date(r.lastViewedAt).toLocaleString();
      const published = r.publishedAt ? new Date(r.publishedAt).toLocaleString() : 'Unknown';
      lines.push(`## ${r.authorName} (@${r.authorHandle})`);
      lines.push(
        `- **URL**: ${r.tweetUrl} | **Viewed**: ${viewed} (${r.visitCount}x) | **Published**: ${published} | **Source**: ${r.lastPageType}`
      );
      lines.push('');
      lines.push(r.text || '_(Media / Quote only)_');
      if (r.quotedTweet) {
        lines.push('');
        lines.push(
          `> **Quoted @${r.quotedTweet.authorHandle || 'unknown'}**: ${r.quotedTweet.text}`
        );
      }
      if (r.media.length > 0) {
        lines.push('');
        for (const m of r.media) {
          lines.push(`- [${m.type}] ${m.url}`);
        }
      }
      lines.push('');
      lines.push('---');
      lines.push('');
    }

    return lines.join('\n');
  },
};

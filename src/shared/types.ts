export type PageContextType =
  | 'home'
  | 'status'
  | 'profile'
  | 'search'
  | 'explore'
  | 'bookmarks'
  | 'lists'
  | 'other';

export interface MediaItem {
  type: 'image' | 'video' | 'gif';
  url: string;
  previewUrl?: string;
  alt?: string;
}

export interface QuotedTweet {
  authorName?: string;
  authorHandle?: string;
  text: string;
  url?: string;
  publishedAt?: number;
}

export interface ExtractedTweet {
  id: string;
  tweetUrl: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorAvatarUrl?: string;
  isVerified: boolean;
  text: string;
  isTruncated: boolean;
  isLongform: boolean;
  isArticle?: boolean;
  articleTitle?: string;
  publishedAt?: number;
  media: MediaItem[];
  quotedTweet?: QuotedTweet;
  cardTitle?: string;
  cardDomain?: string;
  replyToUser?: string;
  isReply?: boolean;
  parentTweetId?: string;
  parentTweetUrl?: string;
  socialContext?: string;
  replyCount: number;
  retweetCount: number;
  likeCount: number;
  bookmarkCount: number;
  viewCount: number;
}

export interface ViewedTweetPayload {
  tweet: ExtractedTweet;
  viewedAt: number;
  dwellMs: number;
  pageType: PageContextType;
  pageUrl: string;
}

export interface HistoryRecord extends ExtractedTweet {
  firstViewedAt: number;
  lastViewedAt: number;
  visitCount: number;
  totalDwellMs: number;
  lastPageType: PageContextType;
  lastPageUrl: string;
  isStarred: boolean;
  hasMedia: 0 | 1;
  starredFlag: 0 | 1;
  replyFlag: 0 | 1;
}

export interface VisitLog {
  logId?: number;
  tweetId: string;
  viewedAt: number;
  dwellMs: number;
  pageType: PageContextType;
  pageUrl: string;
}

export interface HistorySettings {
  enabled: boolean;
  minDwellMs: number;
  minVisibleRatio: number;
  recordStatusReplies: boolean;
  showHighlightStripe: boolean;
  persistRecordedMark: boolean;
  showFloatingBadge: boolean;
  maxRecords: number;
}

export const DEFAULT_HISTORY_SETTINGS: HistorySettings = {
  enabled: true,
  minDwellMs: 600,
  minVisibleRatio: 0.35,
  recordStatusReplies: true,
  showHighlightStripe: true,
  persistRecordedMark: true,
  showFloatingBadge: true,
  maxRecords: 20000,
};

export interface HistoryStats {
  totalTweets: number;
  todayTweets: number;
  totalVisits: number;
  starredTweets: number;
}

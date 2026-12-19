import React, { useEffect, useMemo, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  History,
  Search,
  Settings,
  Star,
  Image as ImageIcon,
  X,
  Pause,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { db } from '../../core/storage/db';
import { HistoryRepository } from '../../core/storage/historyRepository';
import { loadSettings, saveSettings } from '../../shared/settings';
import {
  DEFAULT_HISTORY_SETTINGS,
  type HistoryRecord,
  type HistorySettings,
  type PageContextType,
} from '../../shared/types';
import { getDayGroupLabel, PAGE_TYPE_LABELS } from '../../shared/utils/format';
import { HistoryCard } from './components/HistoryCard';
import { SettingsModal } from './components/SettingsModal';
import { openShareCardModal } from '../../core/screenshot/shareCardModal';

type DateRangeFilter = 'all' | 'today' | '7d' | '30d';
type ReplyFilter = 'all' | 'posts' | 'replies' | 'articles';
type SortMode = 'lastViewedAt' | 'visitCount' | 'totalDwellMs' | 'publishedAt';

const PAGE_FILTER_OPTIONS: Array<{ value: PageContextType | 'all'; label: string }> = [
  { value: 'all', label: '全部来源' },
  { value: 'home', label: PAGE_TYPE_LABELS.home },
  { value: 'status', label: PAGE_TYPE_LABELS.status },
  { value: 'profile', label: PAGE_TYPE_LABELS.profile },
  { value: 'search', label: PAGE_TYPE_LABELS.search },
  { value: 'bookmarks', label: PAGE_TYPE_LABELS.bookmarks },
];

export default function HistoryPage() {
  const [settings, setSettings] = useState<HistorySettings>(DEFAULT_HISTORY_SETTINGS);
  const [allRecords, setAllRecords] = useState<HistoryRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [pageFilter, setPageFilter] = useState<PageContextType | 'all'>('all');
  const [replyFilter, setReplyFilter] = useState<ReplyFilter>('all');
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [onlyMedia, setOnlyMedia] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('lastViewedAt');
  const [displayLimit, setDisplayLimit] = useState(50);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const sub = liveQuery(() =>
      db.history.orderBy('lastViewedAt').reverse().toArray()
    ).subscribe({
      next: setAllRecords,
    });
    return () => sub.unsubscribe();
  }, []);

  useEffect(() => {
    setDisplayLimit(50);
  }, [searchQuery, dateRange, pageFilter, replyFilter, onlyStarred, onlyMedia, sortBy]);

  const filteredRecords = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const q = searchQuery.trim().toLowerCase();

    const matched = allRecords.filter((r) => {
      if (onlyStarred && !r.isStarred) return false;
      if (onlyMedia && r.media.length === 0) return false;
      if (pageFilter !== 'all' && r.lastPageType !== pageFilter) return false;
      const isReply = Boolean(r.isReply || r.replyFlag === 1 || r.replyToUser || r.parentTweetId);
      if (replyFilter === 'posts' && isReply) return false;
      if (replyFilter === 'replies' && !isReply) return false;
      if (replyFilter === 'articles' && !r.isArticle) return false;

      if (dateRange === 'today' && r.lastViewedAt < startOfToday.getTime()) return false;
      if (dateRange === '7d' && r.lastViewedAt < now - 7 * 86_400_000) return false;
      if (dateRange === '30d' && r.lastViewedAt < now - 30 * 86_400_000) return false;

      if (q) {
        if (q.startsWith('@')) {
          const handleQuery = q.slice(1);
          return r.authorHandle.toLowerCase().includes(handleQuery);
        }
        const hay = [
          r.text,
          r.authorName,
          r.authorHandle,
          r.quotedTweet?.text || '',
          r.quotedTweet?.authorHandle || '',
          r.cardTitle || '',
          r.cardDomain || '',
        ]
          .join('\n')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'lastViewedAt') return matched;

    return [...matched].sort((a, b) => {
      if (sortBy === 'visitCount') return b.visitCount - a.visitCount || b.lastViewedAt - a.lastViewedAt;
      if (sortBy === 'totalDwellMs')
        return b.totalDwellMs - a.totalDwellMs || b.lastViewedAt - a.lastViewedAt;
      return (b.publishedAt || 0) - (a.publishedAt || 0);
    });
  }, [allRecords, searchQuery, dateRange, pageFilter, replyFilter, onlyStarred, onlyMedia, sortBy]);

  const visibleRecords = useMemo(
    () => filteredRecords.slice(0, displayLimit),
    [filteredRecords, displayLimit]
  );

  const groupedTimeline = useMemo(() => {
    if (sortBy !== 'lastViewedAt') {
      return [{ label: '排序结果', items: visibleRecords }];
    }
    const groups: Array<{ label: string; items: HistoryRecord[] }> = [];
    for (const record of visibleRecords) {
      const label = getDayGroupLabel(record.lastViewedAt);
      const last = groups[groups.length - 1];
      if (!last || last.label !== label) {
        groups.push({ label, items: [record] });
      } else {
        last.items.push(record);
      }
    }
    return groups;
  }, [visibleRecords, sortBy]);

  const todayCount = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const ts = start.getTime();
    return allRecords.filter((r) => r.lastViewedAt >= ts).length;
  }, [allRecords]);

  const handleUpdateSettings = async (partial: Partial<HistorySettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top Sticky Bar */}
      <header className="sticky top-0 z-30 bg-zinc-950/85 backdrop-blur-xl border-b border-white/8">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400">
                <History size={19} />
              </div>
              <div>
                <h1 className="text-lg font-black tracking-tight text-white leading-none">
                  X Browse History
                </h1>
                <p className="text-xs text-zinc-500 mt-1">
                  今日 {todayCount} 条 · 累计 {allRecords.length} 条 · 当前匹配 {filteredRecords.length} 条
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleUpdateSettings({ enabled: !settings.enabled })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  settings.enabled
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30 hover:bg-sky-500/25'
                    : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                }`}
              >
                {settings.enabled ? <Pause size={13} /> : <Play size={13} />}
                {settings.enabled ? '记录中' : '已暂停'}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="p-2 rounded-xl bg-zinc-900 border border-white/10 text-zinc-400 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
                title="设置与备份"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>

          {/* Search + Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索推文内容、引用、链接或输入 @handle 按作者筛选..."
                className="w-full h-10 pl-10 pr-9 rounded-xl bg-zinc-900 border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/50"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
              className="h-10 px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">全部时间</option>
              <option value="today">今天</option>
              <option value="7d">近 7 天</option>
              <option value="30d">近 30 天</option>
            </select>

            <select
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value as PageContextType | 'all')}
              className="h-10 px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200 focus:outline-none"
            >
              {PAGE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={replyFilter}
              onChange={(e) => setReplyFilter(e.target.value as ReplyFilter)}
              className="h-10 px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-200 focus:outline-none"
            >
              <option value="all">全部类型</option>
              <option value="posts">仅看主帖</option>
              <option value="replies">仅看回复</option>
              <option value="articles">仅看文章</option>
            </select>

            <div className="inline-flex items-center gap-1 h-10 px-2.5 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-300">
              <SlidersHorizontal size={13} className="text-zinc-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="bg-transparent text-xs text-zinc-200 focus:outline-none"
              >
                <option value="lastViewedAt" className="bg-zinc-900">
                  按最近浏览
                </option>
                <option value="visitCount" className="bg-zinc-900">
                  按回看次数
                </option>
                <option value="totalDwellMs" className="bg-zinc-900">
                  按停留时长
                </option>
                <option value="publishedAt" className="bg-zinc-900">
                  按发帖时间
                </option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyStarred((v) => !v)}
              className={`h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                onlyStarred
                  ? 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                  : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-zinc-200'
              }`}
            >
              <Star size={13} className={onlyStarred ? 'fill-amber-300' : ''} /> 星标
            </button>

            <button
              type="button"
              onClick={() => setOnlyMedia((v) => !v)}
              className={`h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                onlyMedia
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                  : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-zinc-200'
              }`}
            >
              <ImageIcon size={13} /> 含媒体
            </button>
          </div>
        </div>
      </header>

      {/* Main Timeline */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {groupedTimeline.length === 0 || visibleRecords.length === 0 ? (
          <div className="py-24 text-center flex flex-col items-center gap-3 text-zinc-500">
            <History size={36} className="opacity-40" />
            <p className="text-sm font-medium text-zinc-400">
              {allRecords.length === 0
                ? '还没有浏览记录 — 打开 x.com 刷一会儿帖子吧'
                : '当前筛选条件下没有匹配的浏览记录'}
            </p>
            {(searchQuery || dateRange !== 'all' || pageFilter !== 'all' || replyFilter !== 'all' || onlyStarred || onlyMedia) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDateRange('all');
                  setPageFilter('all');
                  setReplyFilter('all');
                  setOnlyStarred(false);
                  setOnlyMedia(false);
                }}
                className="px-4 py-1.5 rounded-full bg-zinc-900 border border-white/10 text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                重置所有筛选
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {groupedTimeline.map((group) => (
              <section key={group.label} className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-400">
                    {group.label}
                  </h2>
                  <div className="h-px flex-1 bg-white/8" />
                  <span className="text-[11px] text-zinc-600">{group.items.length} 条</span>
                </div>

                <div className="space-y-3">
                  {group.items.map((record) => (
                    <HistoryCard
                      key={record.id}
                      record={record}
                      onAuthorClick={(handle) => setSearchQuery(`@${handle}`)}
                      onToggleStar={(id) => HistoryRepository.toggleStar(id)}
                      onDelete={(id) => HistoryRepository.deleteRecord(id)}
                      onPreviewImage={setPreviewImage}
                      onScreenshot={(rec) => openShareCardModal(rec, 'light')}
                    />
                  ))}
                </div>
              </section>
            ))}

            {visibleRecords.length < filteredRecords.length && (
              <div className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() => setDisplayLimit((prev) => prev + 50)}
                  className="px-6 py-2.5 rounded-full bg-zinc-900 border border-white/12 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  加载更多 ({filteredRecords.length - visibleRecords.length} 条剩余)
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="Preview"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-full rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          records={filteredRecords}
          onUpdate={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

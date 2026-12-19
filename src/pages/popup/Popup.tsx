import React, { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  History,
  Search,
  ExternalLink,
  Pause,
  Play,
  ArrowUpRight,
  Download,
  Clock,
  Star,
} from 'lucide-react';
import { db } from '../../core/storage/db';
import { HistoryRepository } from '../../core/storage/historyRepository';
import { loadSettings, saveSettings } from '../../shared/settings';
import { DEFAULT_HISTORY_SETTINGS, type HistoryRecord, type HistorySettings } from '../../shared/types';
import { formatRelativeTime, PAGE_TYPE_LABELS, triggerFileDownload } from '../../shared/utils/format';

export default function Popup() {
  const [settings, setSettings] = useState<HistorySettings>(DEFAULT_HISTORY_SETTINGS);
  const [search, setSearch] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [recent, setRecent] = useState<HistoryRecord[]>([]);

  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();

    const sub = liveQuery(async () => {
      const [total, today, all] = await Promise.all([
        db.history.count(),
        db.history.where('lastViewedAt').aboveOrEqual(todayTs).count(),
        db.history.orderBy('lastViewedAt').reverse().limit(120).toArray(),
      ]);
      return { total, today, all };
    }).subscribe({
      next: ({ total, today, all }) => {
        setTotalCount(total);
        setTodayCount(today);
        const q = search.trim().toLowerCase();
        const filtered = q
          ? all.filter(
              (r) =>
                r.text.toLowerCase().includes(q) ||
                (r.articleTitle || '').toLowerCase().includes(q) ||
                (r.cardTitle || '').toLowerCase().includes(q) ||
                r.authorHandle.toLowerCase().includes(q) ||
                r.authorName.toLowerCase().includes(q)
            )
          : all;
        setRecent(filtered.slice(0, 6));
      },
    });

    return () => sub.unsubscribe();
  }, [search]);

  const toggleEnabled = async () => {
    const next = await saveSettings({ enabled: !settings.enabled });
    setSettings(next);
  };

  const openDashboard = () => {
    chrome.runtime.openOptionsPage();
  };

  const handleQuickExport = async () => {
    const data = await HistoryRepository.exportJSON();
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      JSON.stringify(data, null, 2),
      `x-browse-history-${dateStr}.json`,
      'application/json'
    );
  };

  return (
    <div className="min-h-[480px] bg-zinc-950 text-zinc-100 p-4 flex flex-col gap-3.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400">
            <History size={17} />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight text-white">X Browse History</h1>
            <p className="text-[11px] text-zinc-500">纯 DOM 浏览足迹记录</p>
          </div>
        </div>

        <button
          onClick={toggleEnabled}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
            settings.enabled
              ? 'bg-sky-500/15 text-sky-400 border-sky-500/30 hover:bg-sky-500/25'
              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
          }`}
          title={settings.enabled ? '暂停记录' : '恢复记录'}
        >
          {settings.enabled ? <Pause size={12} /> : <Play size={12} />}
          {settings.enabled ? '记录中' : '已暂停'}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-zinc-900/80 border border-white/8 p-3">
          <div className="text-[11px] text-zinc-500">今日浏览</div>
          <div className="text-2xl font-black text-white mt-0.5">{todayCount}</div>
        </div>
        <div className="rounded-xl bg-zinc-900/80 border border-white/8 p-3 relative">
          <div className="text-[11px] text-zinc-500">累计历史</div>
          <div className="text-2xl font-black text-white mt-0.5">{totalCount}</div>
          <button
            onClick={handleQuickExport}
            title="导出 JSON 备份"
            className="absolute top-2.5 right-2.5 p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Download size={14} />
          </button>
        </div>
      </div>

      {/* Quick Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜索最近看过的推文或 @作者..."
          className="w-full h-9 pl-8 pr-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/50"
        />
      </div>

      {/* Recent List */}
      <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto max-h-[250px] pr-0.5">
        <div className="flex items-center justify-between px-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          <span className="flex items-center gap-1">
            <Clock size={11} /> 最近浏览
          </span>
          <span>{recent.length} 条</span>
        </div>

        {recent.map((item) => (
          <a
            key={item.id}
            href={item.tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group block p-2.5 rounded-xl bg-zinc-900/60 border border-white/6 hover:border-sky-500/35 hover:bg-zinc-900 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-semibold text-zinc-100 truncate">
                  {item.authorName}
                </span>
                <span className="text-[11px] text-zinc-500 truncate">@{item.authorHandle}</span>
                {item.isArticle && (
                  <span className="px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-semibold shrink-0">
                    文章
                  </span>
                )}
                {item.isReply && (
                  <span className="px-1 py-0.2 rounded bg-violet-500/15 text-violet-300 text-[9px] font-semibold shrink-0">
                    回复
                  </span>
                )}
                {item.isStarred && <Star size={11} className="text-amber-400 fill-amber-400 shrink-0" />}
              </div>
              <span className="text-[10px] text-zinc-500 shrink-0 flex items-center gap-1">
                {PAGE_TYPE_LABELS[item.lastPageType]} · {formatRelativeTime(item.lastViewedAt)}
                <ExternalLink
                  size={10}
                  className="opacity-0 group-hover:opacity-100 text-sky-400 transition-opacity"
                />
              </span>
            </div>
            {item.articleTitle ? (
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white line-clamp-1">
                  {item.articleTitle}
                </div>
                {(() => {
                  const body = item.text.startsWith(item.articleTitle)
                    ? item.text.slice(item.articleTitle.length).trim()
                    : item.text;
                  return body ? (
                    <p className="text-[11px] text-zinc-400 line-clamp-1 leading-relaxed">{body}</p>
                  ) : null;
                })()}
              </div>
            ) : (
              <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                {item.text ||
                  item.cardTitle ||
                  (item.quotedTweet?.text
                    ? `引用 @${item.quotedTweet.authorHandle || 'unknown'}: ${item.quotedTweet.text}`
                    : item.media.length > 0
                    ? `[${item.media.length} 个媒体]`
                    : '(引用推文)')}
              </p>
            )}
          </a>
        ))}

        {recent.length === 0 && (
          <div className="py-10 text-center text-xs text-zinc-500">
            {search ? '没有匹配的浏览记录' : '去刷一会儿 X，看过的帖子会自动记录在这里'}
          </div>
        )}
      </div>

      {/* Footer CTA */}
      <button
        onClick={openDashboard}
        className="w-full h-10 rounded-xl bg-white text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-zinc-200 transition-colors cursor-pointer"
      >
        打开完整浏览历史时间线 <ArrowUpRight size={15} />
      </button>
    </div>
  );
}

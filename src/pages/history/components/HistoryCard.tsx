import React, { useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Camera,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  Link2,
  MessageCircle,
  Play,
  Repeat2,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import type { HistoryRecord } from '../../../shared/types';
import {
  formatCompactCount,
  formatDateTime,
  formatDwell,
  formatRelativeTime,
  PAGE_TYPE_LABELS,
} from '../../../shared/utils/format';

interface HistoryCardProps {
  record: HistoryRecord;
  onAuthorClick: (handle: string) => void;
  onToggleStar: (id: string) => void;
  onDelete: (id: string) => void;
  onPreviewImage: (url: string) => void;
  onScreenshot: (record: HistoryRecord) => void;
}

export const HistoryCard: React.FC<HistoryCardProps> = React.memo(
  ({ record, onAuthorClick, onToggleStar, onDelete, onPreviewImage, onScreenshot }) => {
    const [expanded, setExpanded] = useState(false);
    const [avatarFailed, setAvatarFailed] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const displayBody = React.useMemo(() => {
      if (!record.articleTitle) return record.text;
      if (record.text.startsWith(record.articleTitle)) {
        return record.text.slice(record.articleTitle.length).trim();
      }
      return record.text;
    }, [record.articleTitle, record.text]);

    const isLong = displayBody.length > 260;

    const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!confirmDelete) {
        setConfirmDelete(true);
        window.setTimeout(() => setConfirmDelete(false), 3000);
        return;
      }
      onDelete(record.id);
    };

    return (
      <article className="group rounded-2xl bg-zinc-900/65 border border-white/8 hover:border-white/15 transition-colors p-4 flex flex-col gap-3">
        {/* Top Row: Author + View Metadata */}
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onAuthorClick(record.authorHandle)}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden bg-zinc-800 border border-white/10 shrink-0 flex items-center justify-center">
              {record.authorAvatarUrl && !avatarFailed ? (
                <img
                  src={record.authorAvatarUrl}
                  alt={record.authorName}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User size={18} className="text-zinc-500" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-bold text-[15px] text-zinc-100 truncate">
                  {record.authorName}
                </span>
                {record.isVerified && <BadgeCheck size={15} className="text-sky-400 shrink-0" />}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <span className="truncate">@{record.authorHandle}</span>
                {record.publishedAt && (
                  <>
                    <span>·</span>
                    <span title={formatDateTime(record.publishedAt)}>
                      发于 {formatRelativeTime(record.publishedAt)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </button>

          {/* View Footprint Pill */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/10 text-sky-300 border border-sky-500/20"
              title={`首次浏览: ${formatDateTime(record.firstViewedAt)} / 最近浏览: ${formatDateTime(
                record.lastViewedAt
              )}`}
            >
              <Clock size={11} />
              {formatRelativeTime(record.lastViewedAt)}
              {record.visitCount > 1 && <span>· {record.visitCount}次</span>}
              <span>· {formatDwell(record.totalDwellMs)}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-800 text-zinc-400 border border-white/6">
              {PAGE_TYPE_LABELS[record.lastPageType]}
            </span>
          </div>
        </div>

        {/* Social Context / Reply / Article Badges */}
        {(record.socialContext || record.isReply || record.replyToUser || record.isArticle) && (
          <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2 -mt-1">
            {record.isArticle && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-[10px] font-semibold">
                X 文章
              </span>
            )}
            {record.isReply && (
              <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/25 text-[10px] font-semibold">
                回复
              </span>
            )}
            {record.socialContext && <span>{record.socialContext}</span>}
            {record.replyToUser && <span>回复 @{record.replyToUser}</span>}
            {record.parentTweetUrl && (
              <a
                href={record.parentTweetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:underline"
              >
                查看所属主帖 ↗
              </a>
            )}
          </div>
        )}

        {/* Article Headline */}
        {record.articleTitle && (
          <a
            href={record.tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-base font-extrabold text-white leading-snug hover:text-sky-300 transition-colors"
          >
            {record.articleTitle}
          </a>
        )}

        {/* Tweet Text */}
        {displayBody && (
          <div className="text-[14.5px] leading-relaxed text-zinc-200 whitespace-pre-wrap break-words">
            <p className={!expanded && isLong ? 'line-clamp-5' : undefined}>{displayBody}</p>
            <div className="flex items-center gap-3 mt-1.5">
              {isLong && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {expanded ? '收起' : '展开全文'}
                </button>
              )}
              {record.isTruncated && (
                <a
                  href={record.tweetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-zinc-500 hover:text-sky-400"
                >
                  {record.isArticle
                    ? '当前为文章摘要，前往 X 阅读完整文章 ↗'
                    : '原帖含“显示更多”，前往 X 查看完整内容 ↗'}
                </a>
              )}
            </div>
          </div>
        )}

        {/* Media Grid */}
        {record.media.length > 0 && (
          <div
            className={`grid gap-1.5 rounded-xl overflow-hidden ${
              record.media.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
            }`}
          >
            {record.media.slice(0, 4).map((m, idx) => {
              const thumb = m.previewUrl || m.url;
              return (
                <div
                  key={`${m.url}-${idx}`}
                  onClick={() => m.type === 'image' && onPreviewImage(m.url)}
                  className={`relative bg-zinc-950 border border-white/6 rounded-lg overflow-hidden ${
                    record.media.length === 1 ? 'max-h-[360px]' : 'aspect-video'
                  } ${m.type === 'image' ? 'cursor-zoom-in' : ''}`}
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={m.alt || `Media ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-36 flex items-center justify-center text-xs text-zinc-500">
                      [{m.type.toUpperCase()}]
                    </div>
                  )}
                  {(m.type === 'video' || m.type === 'gif') && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                      <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1">
                        <Play size={12} fill="white" />
                        {m.type === 'gif' ? 'GIF' : '视频'}
                      </span>
                    </div>
                  )}
                  {idx === 3 && record.media.length > 4 && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-lg font-bold text-white">
                      +{record.media.length - 4}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Quoted Tweet */}
        {record.quotedTweet && (
          <div className="rounded-xl border border-white/10 bg-zinc-950/70 p-3 text-xs flex flex-col gap-1">
            <div className="flex items-center justify-between text-zinc-400">
              <span className="font-semibold text-zinc-200">
                {record.quotedTweet.authorName || '引用推文'}{' '}
                {record.quotedTweet.authorHandle && (
                  <span className="font-normal text-zinc-500">
                    @{record.quotedTweet.authorHandle}
                  </span>
                )}
              </span>
              {record.quotedTweet.url && (
                <a
                  href={record.quotedTweet.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 hover:underline"
                >
                  查看原引用 ↗
                </a>
              )}
            </div>
            {record.quotedTweet.text && (
              <p className="text-zinc-300 line-clamp-3 leading-relaxed whitespace-pre-wrap">
                {record.quotedTweet.text}
              </p>
            )}
          </div>
        )}

        {/* Link Card */}
        {(record.cardTitle || record.cardDomain) && (
          <div className="rounded-xl border border-white/8 bg-zinc-950/50 px-3 py-2 flex items-center gap-2 text-xs text-zinc-400">
            <Link2 size={14} className="text-zinc-500 shrink-0" />
            <div className="min-w-0">
              {record.cardDomain && <div className="text-[11px] text-zinc-500">{record.cardDomain}</div>}
              {record.cardTitle && <div className="text-zinc-300 truncate">{record.cardTitle}</div>}
            </div>
          </div>
        )}

        {/* Footer: Metrics + Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-white/6 text-xs text-zinc-500">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1" title="回复">
              <MessageCircle size={13} /> {formatCompactCount(record.replyCount)}
            </span>
            <span className="inline-flex items-center gap-1" title="转帖">
              <Repeat2 size={13} /> {formatCompactCount(record.retweetCount)}
            </span>
            <span className="inline-flex items-center gap-1" title="喜欢">
              <Heart size={13} /> {formatCompactCount(record.likeCount)}
            </span>
            {record.bookmarkCount > 0 && (
              <span className="inline-flex items-center gap-1" title="书签">
                <Bookmark size={13} /> {formatCompactCount(record.bookmarkCount)}
              </span>
            )}
            {record.viewCount > 0 && (
              <span className="inline-flex items-center gap-1" title="查看">
                <Eye size={13} /> {formatCompactCount(record.viewCount)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onScreenshot(record)}
              title="生成 X 风格截图卡片"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-sky-400 hover:bg-white/6 transition-colors cursor-pointer"
            >
              <Camera size={14} />
            </button>

            <button
              type="button"
              onClick={() => onToggleStar(record.id)}
              title={record.isStarred ? '取消星标' : '星标保存'}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                record.isStarred
                  ? 'text-amber-400 bg-amber-400/10'
                  : 'text-zinc-500 hover:text-amber-400 hover:bg-white/6'
              }`}
            >
              <Star size={14} className={record.isStarred ? 'fill-amber-400' : ''} />
            </button>

            <a
              href={record.tweetUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="在 X 打开原帖"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-sky-400 hover:bg-white/6 transition-colors"
            >
              <ExternalLink size={14} />
            </a>

            <button
              type="button"
              onClick={handleDeleteClick}
              title={confirmDelete ? '再次点击确认删除' : '删除此条记录'}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                confirmDelete
                  ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40'
                  : 'text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10'
              }`}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </article>
    );
  }
);

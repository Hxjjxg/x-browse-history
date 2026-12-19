import React, { useRef, useState } from 'react';
import { X, Download, Upload, Trash2 } from 'lucide-react';
import type { HistoryRecord, HistorySettings } from '../../../shared/types';
import { HistoryRepository } from '../../../core/storage/historyRepository';
import { triggerFileDownload } from '../../../shared/utils/format';

interface SettingsModalProps {
  settings: HistorySettings;
  records: HistoryRecord[];
  onUpdate: (partial: Partial<HistorySettings>) => Promise<void>;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  records,
  onUpdate,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleExportJson = async () => {
    const data = await HistoryRepository.exportJSON();
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      JSON.stringify(data, null, 2),
      `x-browse-history-${date}.json`,
      'application/json'
    );
    setStatusMessage(`已导出 ${data.history.length} 条历史记录 (JSON)`);
  };

  const handleExportMd = () => {
    const md = HistoryRepository.exportMarkdown(records);
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(md, `x-browse-history-${date}.md`, 'text/markdown;charset=utf-8');
    setStatusMessage(`已导出当前筛选的 ${records.length} 条记录 (Markdown)`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = await HistoryRepository.importJSON(parsed);
      setStatusMessage(`成功导入 ${imported} 条历史记录`);
    } catch {
      setStatusMessage('导入失败：JSON 格式无效');
    } finally {
      e.target.value = '';
    }
  };

  const handleClearOlder = async (days: number) => {
    const cutoff = Date.now() - days * 86_400_000;
    const removed = await HistoryRepository.clearOlderThan(cutoff);
    setStatusMessage(`已清理 ${days} 天前的 ${removed} 条未星标记录`);
  };

  const handleClearAll = async () => {
    if (!window.confirm('确认清空所有未星标的浏览历史？（星标推文会保留）')) return;
    await HistoryRepository.clearAll(true);
    setStatusMessage('已清空所有未星标的浏览历史');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-zinc-900 border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">采集与历史记录设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-sm">
          {/* Toggles */}
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-zinc-100">启用自动记录</div>
                <div className="text-xs text-zinc-500">刷 X 时自动记录进入视口停留的推文</div>
              </div>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onUpdate({ enabled: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-zinc-100">记录详情页下方的回复</div>
                <div className="text-xs text-zinc-500">默认开启；关闭后在 /status/ 页面仅记录主推文</div>
              </div>
              <input
                type="checkbox"
                checked={settings.recordStatusReplies}
                onChange={(e) => onUpdate({ recordStatusReplies: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-zinc-100">已记录推文左侧细蓝条标记</div>
                <div className="text-xs text-zinc-500">适配 2026 X 浅/深色样式的轻量视觉提示</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showHighlightStripe}
                onChange={(e) => onUpdate({ showHighlightStripe: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label
              className={`flex items-center justify-between gap-4 pl-3 border-l-2 border-white/10 ${
                settings.showHighlightStripe ? 'cursor-pointer' : 'opacity-45 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="font-medium text-zinc-100">保持已记录标记不消失</div>
                <div className="text-xs text-zinc-500">
                  往返滚动、虚拟列表重绘或刷新页面时，自动恢复近期（最近 2000 条）已记录推文的标记
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!settings.showHighlightStripe}
                checked={settings.persistRecordedMark}
                onChange={(e) => onUpdate({ persistRecordedMark: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-zinc-100">左下角轻量状态胶囊</div>
                <div className="text-xs text-zinc-500">避开 X 右下角 Grok / 聊天悬浮按钮，点击直达历史页</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showFloatingBadge}
                onChange={(e) => onUpdate({ showFloatingBadge: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
            </label>
          </div>

          {/* Dwell Time */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-300 font-medium">停留判定时长 (防快速划过误记)</span>
                <span className="text-sky-400 font-mono">{settings.minDwellMs} ms</span>
              </div>
              <input
                type="range"
                min={200}
                max={3000}
                step={100}
                value={settings.minDwellMs}
                onChange={(e) => onUpdate({ minDwellMs: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-300 font-medium">最大保留条数 (星标不受限)</span>
                <span className="text-sky-400 font-mono">{settings.maxRecords.toLocaleString()}</span>
              </div>
              <select
                value={settings.maxRecords}
                onChange={(e) => onUpdate({ maxRecords: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-xl bg-zinc-950 border border-white/10 text-xs text-zinc-200"
              >
                <option value={5000}>5,000 条</option>
                <option value={20000}>20,000 条</option>
                <option value={50000}>50,000 条</option>
                <option value={0}>不限制</option>
              </select>
            </div>
          </div>

          {/* Data Management */}
          <div className="pt-3 border-t border-white/8 space-y-2.5">
            <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              备份与清理
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> 导出 JSON
              </button>
              <button
                type="button"
                onClick={handleExportMd}
                className="h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> 导出 MD
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload size={13} /> 导入 JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleClearOlder(7)}
                className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/8 hover:border-rose-500/40 text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
              >
                清理 7 天前
              </button>
              <button
                type="button"
                onClick={() => handleClearOlder(30)}
                className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/8 hover:border-rose-500/40 text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
              >
                清理 30 天前
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 text-xs text-rose-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={12} /> 清空未星标历史
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-300">
              {statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

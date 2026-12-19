import { describe, expect, it } from 'vitest';
import { formatXCardCount, wrapCanvasText } from '../src/core/screenshot/tweetCardRenderer';

describe('tweetCardRenderer helpers', () => {
  it('formats engagement counts matching official X share card style', () => {
    expect(formatXCardCount(0)).toBe('0');
    expect(formatXCardCount(5)).toBe('5');
    expect(formatXCardCount(374)).toBe('374');
    expect(formatXCardCount(1000)).toBe('1K');
    expect(formatXCardCount(40200)).toBe('40.2K');
    expect(formatXCardCount(1250000)).toBe('1.3M');
  });

  it('wraps CJK, ASCII words, blank lines, and emoji safely without splitting surrogate pairs', () => {
    // Simple deterministic mock context: each codepoint = 20px width
    const mockCtx = {
      measureText(str: string) {
        return { width: Array.from(str).length * 20 };
      },
    } as unknown as CanvasRenderingContext2D;

    const lines = wrapCanvasText(
      mockCtx,
      '别再盲装 GitHub 上的设计 Skill 了。\n\n入口放评论区 👇',
      200 // 10 codepoints per line
    );

    expect(lines).toContain('');
    expect(lines.join('')).toContain('👇');
    expect(lines.some((l) => l.includes('GitHub'))).toBe(true);
    for (const line of lines) {
      expect(Array.from(line).length).toBeLessThanOrEqual(10);
    }
  });

  it('prevents Chinese closing punctuation from starting a new line alone', () => {
    const mockCtx = {
      measureText(str: string) {
        return { width: Array.from(str).length * 20 };
      },
    } as unknown as CanvasRenderingContext2D;

    const lines = wrapCanvasText(
      mockCtx,
      '只要网络够好，一台廉价笔记本加一台高配主机，不就相当于拥有了一台超高配的移动电脑吗？',
      420 // 21 chars — exact boundary where "，" used to wrap onto next line
    );

    for (const line of lines) {
      expect(line).not.toMatch(/^[，。、；：！？]/);
    }
  });
});

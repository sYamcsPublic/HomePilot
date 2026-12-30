import { describe, it, expect, vi } from 'vitest';
import {
  WIDGET_KEYS,
  WIDGET_NOTICE,
  buildWidgetTexts,
  buildWidgetNoticeTexts,
  ensureWidgetNoticeIfEmpty,
  saveWidgetTexts,
  truncateUtf8,
  unwrapGlassLines,
} from '../widget-text';

describe('buildWidgetTexts', () => {
  it('splits 9 lines into 3 expanded chunks of 3 lines', () => {
    const body = Array.from({ length: 9 }, (_, i) => `line ${i}`).join('\n');
    const texts = buildWidgetTexts(body);
    expect(texts[WIDGET_KEYS.expanded1]).toBe('line 0\nline 1\nline 2');
    expect(texts[WIDGET_KEYS.expanded2]).toBe('line 3\nline 4\nline 5');
    expect(texts[WIDGET_KEYS.expanded3]).toBe('line 6\nline 7\nline 8');
  });

  it('caps the card text at 140 characters', () => {
    const body = Array.from({ length: 9 }, () => 'あ'.repeat(28)).join('\n');
    const texts = buildWidgetTexts(body);
    expect(Array.from(texts[WIDGET_KEYS.card]).length).toBeLessThanOrEqual(140);
  });

  it('returns the notice texts for an empty body', () => {
    expect(buildWidgetTexts('')).toEqual(buildWidgetNoticeTexts());
    expect(buildWidgetTexts('  \n  ')).toEqual(buildWidgetNoticeTexts());
    expect(buildWidgetNoticeTexts()[WIDGET_KEYS.card]).toBe(WIDGET_NOTICE);
  });

  it('keeps every container within 512 UTF-8 bytes', () => {
    const body = Array.from({ length: 9 }, () => 'あ'.repeat(100)).join('\n');
    const encoder = new TextEncoder();
    for (const value of Object.values(buildWidgetTexts(body))) {
      expect(encoder.encode(value).length).toBeLessThanOrEqual(512);
    }
  });
});

describe('unwrapGlassLines', () => {
  it('removes wrap newlines after nearly-full lines', () => {
    const full = 'あ'.repeat(28);
    expect(unwrapGlassLines([full, '続き'])).toBe(`${full}続き`);
  });

  it('keeps paragraph breaks and short-line newlines', () => {
    expect(unwrapGlassLines(['見出し', '', '本文'])).toBe('見出し\n\n本文');
    expect(unwrapGlassLines(['短い行', '次の行'])).toBe('短い行\n次の行');
  });
});

describe('truncateUtf8', () => {
  it('does not split a code point', () => {
    expect(truncateUtf8('あいう', 4)).toBe('あ');
    expect(truncateUtf8('abc', 10)).toBe('abc');
  });
});

describe('saveWidgetTexts / ensureWidgetNoticeIfEmpty', () => {
  it('writes all four keys', async () => {
    const bridge = {
      setLocalStorage: vi.fn().mockResolvedValue(true),
      getLocalStorage: vi.fn().mockResolvedValue(''),
    };
    await saveWidgetTexts(bridge, buildWidgetNoticeTexts());
    expect(bridge.setLocalStorage).toHaveBeenCalledTimes(4);
    expect(bridge.setLocalStorage).toHaveBeenCalledWith(WIDGET_KEYS.card, WIDGET_NOTICE);
  });

  it('seeds the notice only when empty', async () => {
    const empty = {
      setLocalStorage: vi.fn().mockResolvedValue(true),
      getLocalStorage: vi.fn().mockResolvedValue(''),
    };
    await ensureWidgetNoticeIfEmpty(empty);
    expect(empty.setLocalStorage).toHaveBeenCalledTimes(4);

    const filled = {
      setLocalStorage: vi.fn().mockResolvedValue(true),
      getLocalStorage: vi.fn().mockResolvedValue('本文'),
    };
    await ensureWidgetNoticeIfEmpty(filled);
    expect(filled.setLocalStorage).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from 'vitest';
import { getSeedNotes } from '../data/seedNotes';
import { parseSearch, runSearch, splitHighlight } from './search';

describe('search syntax', () => {
  it('parses tag, flag, time, sort and keyword tokens into chips', () => {
    const parsed = parseSearch('tag:工作/会议 is:todo updated:7d sort:updated 评审', 'zh-CN');
    expect(parsed.keyword).toBe('评审');
    expect(parsed.filters.tag).toBe('工作/会议');
    expect(parsed.filters.flags).toContain('todo');
    expect(parsed.filters.updatedWithinDays).toBe(7);
    expect(parsed.filters.sort).toBe('updated');
    expect(parsed.chips.map((chip) => chip.kind)).toEqual(
      expect.arrayContaining(['tag', 'flag', 'time', 'sort']),
    );
  });

  it('keeps quoted phrases and exclusions', () => {
    const parsed = parseSearch('"需求评审" -草稿', 'zh-CN');
    expect(parsed.keyword).toContain('需求评审');
    expect(parsed.filters.exclude).toEqual(['草稿']);
    expect(parsed.chips.some((chip) => chip.kind === 'phrase')).toBe(true);
    expect(parsed.chips.some((chip) => chip.kind === 'exclude')).toBe(true);
  });

  it('warns but still searches unknown prefixes', () => {
    const parsed = parseSearch('foo:bar', 'zh-CN');
    expect(parsed.keyword).toBe('foo:bar');
    expect(parsed.warnings.length).toBe(1);
  });

  it('finds title, content and folder-path matches', () => {
    const notes = getSeedNotes('zh-CN');
    const byTitle = runSearch(notes, parseSearch('title:需求', 'zh-CN'), { privateUnlocked: false });
    expect(byTitle.notes.map((note) => note.id)).toContain('meeting');
    const byContent = runSearch(notes, parseSearch('content:番茄', 'zh-CN'), { privateUnlocked: false });
    expect(byContent.notes.map((note) => note.id)).toContain('recipe');
    const byPath = runSearch(notes, parseSearch('path:官网', 'zh-CN'), { privateUnlocked: false });
    expect(byPath.notes.map((note) => note.id)).toContain('meeting');
  });

  it('isolates private notes until they are explicitly unlocked', () => {
    const notes = getSeedNotes('zh-CN');
    const privateQuery = parseSearch('is:private', 'zh-CN');
    const locked = runSearch(notes, privateQuery, { privateUnlocked: false });
    expect(locked.privateBlocked).toBe(true);
    expect(locked.notes).toHaveLength(0);

    const unlocked = runSearch(notes, privateQuery, { privateUnlocked: true });
    expect(unlocked.privateBlocked).toBe(false);
    expect(unlocked.notes.length).toBe(2);

    const keyword = parseSearch('碎念', 'zh-CN');
    expect(runSearch(notes, keyword, { privateUnlocked: false }).notes).toHaveLength(0);
    expect(runSearch(notes, keyword, { privateUnlocked: true }).notes.length).toBe(1);
  });

  it('excludes archived notes unless asked for them', () => {
    const notes = getSeedNotes('zh-CN');
    const all = runSearch(notes, parseSearch('', 'zh-CN'), { privateUnlocked: false });
    expect(all.notes.some((note) => note.status === 'archived')).toBe(false);
    const archived = runSearch(notes, parseSearch('is:archived', 'zh-CN'), { privateUnlocked: false });
    expect(archived.notes.map((note) => note.id)).toContain('old-archive');
  });

  it('splits highlight terms safely', () => {
    const parts = splitHighlight('需求评审与设计稿', ['评审', '设计']);
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual(['评审', '设计']);
  });
});

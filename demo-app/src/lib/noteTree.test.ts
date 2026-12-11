import { describe, expect, it } from 'vitest';
import { getSeedNotes } from '../data/seedNotes';
import { buildNoteTree, countPendingTasks, extractPendingTasks, getDescendantIds } from './noteTree';
import { buildTagTree, tagMatches } from './tags';

describe('note tree helpers', () => {
  it('builds the nested demo tree without empty folders and finds descendants', () => {
    const notes = getSeedNotes('zh-CN');
    expect(notes.every((note) => note.content.trim().length > 0)).toBe(true);
    const tree = buildNoteTree(notes);
    const work = tree.find((node) => node.note.id === 'work');
    expect(work).toBeTruthy();
    expect(work?.children.some((child) => child.note.id === 'work-website')).toBe(true);
    expect(getDescendantIds(notes, 'work').has('meeting')).toBe(true);
    expect(getDescendantIds(notes, 'life').has('private-diary')).toBe(true);
  });

  it('reads pending tasks from tiptap task lists', () => {
    const notes = getSeedNotes('zh-CN');
    const weekly = notes.find((note) => note.id === 'weekly');
    expect(weekly && countPendingTasks(weekly.content)).toBe(3);
    expect(weekly && extractPendingTasks(weekly.content)).toContain('写周报');
  });
});

describe('nested tags', () => {
  it('matches child tags and builds counts through the hierarchy', () => {
    const notes = getSeedNotes('zh-CN');
    expect(tagMatches('工作/项目/官网', '工作')).toBe(true);
    expect(tagMatches('工作/项目/官网', '工作/项目')).toBe(true);
    expect(tagMatches('生活/旅行', '工作')).toBe(false);

    const tree = buildTagTree(notes.filter((note) => note.status === 'active'));
    const work = tree.find((node) => node.path === '工作');
    expect(work?.count).toBeGreaterThanOrEqual(4);
    const project = work?.children.find((node) => node.path === '工作/项目');
    expect(project?.children.some((node) => node.path === '工作/项目/官网')).toBe(true);
  });
});

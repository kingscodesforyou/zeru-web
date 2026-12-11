import type { DemoNote, NoteTreeNode } from '../types';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: ' ',
};

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|blockquote|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#39|amp|lt|gt|quot|nbsp);/gi, (match) => {
      const key = match.slice(1, -1).toLowerCase();
      return ENTITIES[key] ?? match;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function countPendingTasks(html: string): number {
  return (html.match(/data-checked="false"/gi) ?? []).length;
}

export function countAllTasks(html: string): number {
  return (html.match(/data-checked="(?:true|false)"/gi) ?? []).length;
}

export function extractPendingTasks(html: string): string[] {
  const out: string[] = [];
  const regex = /<li[^>]*data-checked="false"[^>]*>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html))) {
    const text = htmlToText(match[1]).replace(/\s+/g, ' ').trim();
    if (text) out.push(text);
  }
  return out;
}

export function getNotePath(notes: DemoNote[], id: string | null): string[] {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const path: string[] = [];
  let current = id;
  let guard = 0;
  while (current && guard < 20) {
    const note = byId.get(current);
    if (!note) break;
    path.unshift(note.title);
    current = note.parentId;
    guard += 1;
  }
  return path;
}

export function buildNoteTree(notes: DemoNote[], parentId: string | null = null): NoteTreeNode[] {
  return notes
    .filter((note) => note.parentId === parentId)
    .map((note) => ({ note, children: buildNoteTree(notes, note.id) }));
}

export function getDescendantIds(notes: DemoNote[], id: string): Set<string> {
  const result = new Set<string>([id]);
  const queue = [id];
  while (queue.length) {
    const current = queue.shift() as string;
    for (const note of notes) {
      if (note.parentId === current && !result.has(note.id)) {
        result.add(note.id);
        queue.push(note.id);
      }
    }
  }
  return result;
}

export function noteHasChildren(notes: DemoNote[], id: string): boolean {
  return notes.some((note) => note.parentId === id);
}

export function wordCount(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = text
    .replace(/[\u4e00-\u9fff]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return cjk + latin;
}

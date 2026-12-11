import type { DemoNote, TagNode } from '../types';

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '');
}

export function tagMatches(tag: string, filter: string): boolean {
  const normalized = normalizeTag(filter);
  return tag === normalized || tag.startsWith(`${normalized}/`);
}

export function tagLeaf(tag: string): string {
  const parts = normalizeTag(tag).split('/');
  return parts[parts.length - 1] ?? tag;
}

export function collectTagPaths(notes: DemoNote[]): string[] {
  const set = new Set<string>();
  for (const note of notes) {
    for (const tag of note.tags) {
      const normalized = normalizeTag(tag);
      if (!normalized) continue;
      const parts = normalized.split('/');
      for (let i = 1; i <= parts.length; i += 1) {
        set.add(parts.slice(0, i).join('/'));
      }
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function countTagNotes(notes: DemoNote[], filter: string): number {
  return notes.filter((note) => note.tags.some((tag) => tagMatches(tag, filter))).length;
}

export function buildTagTree(notes: DemoNote[]): TagNode[] {
  const roots: TagNode[] = [];
  const byPath = new Map<string, TagNode>();

  for (const path of collectTagPaths(notes)) {
    const parts = path.split('/');
    const label = parts[parts.length - 1];
    const node: TagNode = { path, label, count: countTagNotes(notes, path), children: [] };
    byPath.set(path, node);
    if (parts.length === 1) {
      roots.push(node);
    } else {
      const parent = byPath.get(parts.slice(0, -1).join('/'));
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
  }

  const sortNodes = (nodes: TagNode[]) => {
    nodes.sort((a, b) => a.label.localeCompare(b.label));
    nodes.forEach((node) => sortNodes(node.children));
  };
  sortNodes(roots);
  return roots;
}

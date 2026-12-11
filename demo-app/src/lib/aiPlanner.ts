import type { DemoLocale, DemoNote } from '../types';
import { countAllTasks, countPendingTasks, extractPendingTasks } from './noteTree';

export type AiOperationKind = 'create' | 'update' | 'archive';

export interface AiOperation {
  id: string;
  kind: AiOperationKind;
  title: string;
  before: DemoNote | null;
  after: DemoNote;
}

export interface AiPlan {
  prompt: string;
  summary: string;
  operations: AiOperation[];
  skippedPrivate: number;
}

export interface AiRun {
  id: string;
  prompt: string;
  summary: string;
  at: string;
  before: Record<string, DemoNote | null>;
  affectedIds: string[];
}

export interface AiHistoryEntry {
  run: AiRun;
  undone: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let opCounter = 0;

function opId(): string {
  opCounter += 1;
  return `ai-op-${Date.now()}-${opCounter}`;
}

function noteId(): string {
  opCounter += 1;
  return `ai-note-${Date.now()}-${opCounter}`;
}

function makeTaskList(items: string[]): string {
  const rows = items
    .map(
      (text) =>
        `<li data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${escapeHtml(
          text,
        )}</p></div></li>`,
    )
    .join('');
  return `<ul data-type="taskList">${rows}</ul>`;
}

function isEn(locale: DemoLocale): boolean {
  return locale === 'en';
}

function summarize(locale: DemoLocale, kind: string, count: number): string {
  if (isEn(locale)) {
    if (kind === 'todo') return `Collect ${count} unfinished to-dos into one note`;
    if (kind === 'tag') return `Add the follow-up tag to ${count} meeting notes`;
    if (kind === 'archive') return `Archive ${count} completed notes`;
    return `Draft an organizing suggestion from ${count} recent notes`;
  }
  if (kind === 'todo') return `把 ${count} 条未完成待办汇总成一条便签`;
  if (kind === 'tag') return `给 ${count} 条会议便签补上跟进标签`;
  if (kind === 'archive') return `归档 ${count} 条已完成的便签`;
  return `根据最近 ${count} 条便签整理一份建议`;
}

function clone(note: DemoNote): DemoNote {
  return { ...note, tags: [...note.tags] };
}

function findFirstParentNote(notes: DemoNote[]): DemoNote | undefined {
  const ids = new Set(notes.map((note) => note.parentId).filter(Boolean));
  return notes.find((note) => !note.parentId && ids.has(note.id) && !note.isPrivate && note.status === 'active');
}

export function createAiPlan(
  prompt: string,
  notes: DemoNote[],
  locale: DemoLocale,
  now = new Date(),
): AiPlan {
  const visible = notes.filter((note) => note.status === 'active' && !note.isPrivate);
  const skippedPrivate = notes.filter((note) => note.isPrivate && note.status === 'active').length;
  const operations: AiOperation[] = [];
  const timestamp = now.toISOString();

  const tagIntent = /(打标签|标签|跟进|tag|label|follow[- ]?up)/i.test(prompt);
  const archiveIntent = /(归档|archive|already done|completed notes|已完成)/i.test(prompt);
  const todoIntent = /(待办|todo|to-do|task|汇总|collect|digest)/i.test(prompt);

  if (tagIntent) {
    const targetTag = isEn(locale) ? 'Work/Follow-up' : '工作/跟进';
    const targets = visible.filter((note) => {
      const haystack = `${note.title}\n${note.tags.join(' ')}`;
      return /会议|meeting|评审|review/i.test(haystack) && !note.tags.includes(targetTag);
    });
    for (const note of targets) {
      const before = clone(note);
      const after = { ...clone(note), tags: [...note.tags, targetTag], updatedAt: timestamp };
      operations.push({ id: opId(), kind: 'update', title: note.title, before, after });
    }
    return {
      prompt,
      summary: summarize(locale, 'tag', operations.length),
      operations,
      skippedPrivate,
    };
  }

  if (archiveIntent) {
    const targets = visible.filter(
      (note) => countAllTasks(note.content) > 0 && countPendingTasks(note.content) === 0,
    );
    for (const note of targets) {
      const before = clone(note);
      const after = { ...clone(note), status: 'archived' as const, updatedAt: timestamp };
      operations.push({ id: opId(), kind: 'archive', title: note.title, before, after });
    }
    return {
      prompt,
      summary: summarize(locale, 'archive', operations.length),
      operations,
      skippedPrivate,
    };
  }

  if (todoIntent) {
    const pending = visible.flatMap((note) =>
      extractPendingTasks(note.content).map((text) => ({ text, from: note.title })),
    );
    if (pending.length) {
      const parent = findFirstParentNote(notes);
      const title = isEn(locale)
        ? `AI to-do digest · ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
        : `AI 待办汇总 · ${now.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}`;
      const create: DemoNote = {
        id: noteId(),
        parentId: parent?.id ?? null,
        title,
        content: `<p>${
          isEn(locale)
            ? 'Collected from your active notes. Nothing private was read.'
            : '从当前可见的便签中汇总，未读取任何私密便签。'
        }</p>${makeTaskList(pending.map((item) => item.text))}`,
        tags: [isEn(locale) ? 'AI/Digest' : 'AI/汇总'],
        favorite: false,
        isPrivate: false,
        status: 'active',
        createdAt: timestamp,
        updatedAt: timestamp,
        aiGenerated: true,
      };
      operations.push({ id: opId(), kind: 'create', title: create.title, before: null, after: create });
    }
    return {
      prompt,
      summary: summarize(locale, 'todo', pending.length),
      operations,
      skippedPrivate,
    };
  }

  const recent = [...visible].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
  if (recent.length) {
    const title = isEn(locale) ? 'AI organizing suggestions' : 'AI 整理建议';
    const list = recent
      .map(
        (note) =>
          `<li><p><strong>${escapeHtml(note.title)}</strong> — ${escapeHtml(
            note.tags.length
              ? note.tags.join(', ')
              : isEn(locale)
                ? 'no tags yet'
                : '还没有标签',
          )}</p></li>`,
      )
      .join('');
    const create: DemoNote = {
      id: noteId(),
      parentId: null,
      title,
      content: `<p>${
        isEn(locale)
          ? 'A few notes updated recently. Consider grouping them by project.'
          : '这几条便签最近有更新，可以考虑按项目归组。'
      }</p><ul>${list}</ul>`,
      tags: [isEn(locale) ? 'AI/Review' : 'AI/整理'],
      favorite: false,
      isPrivate: false,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
      aiGenerated: true,
    };
    operations.push({ id: opId(), kind: 'create', title: create.title, before: null, after: create });
  }

  return {
    prompt,
    summary: summarize(locale, 'suggest', operations.length),
    operations,
    skippedPrivate,
  };
}

export function createDemoShowcasePlan(
  notes: DemoNote[],
  locale: DemoLocale,
  now = new Date(),
): AiPlan {
  const visible = notes.filter((note) => note.status === 'active' && !note.isPrivate);
  const skippedPrivate = notes.filter((note) => note.isPrivate && note.status === 'active').length;
  const operations: AiOperation[] = [];
  const timestamp = now.toISOString();

  // 1. Collect unfinished tasks into a new child note
  const pending = visible.flatMap((note) =>
    extractPendingTasks(note.content).map((text) => ({ text, from: note.title })),
  );
  if (pending.length) {
    const parent = findFirstParentNote(notes);
    const title = isEn(locale)
      ? `AI to-do digest · ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      : `AI 待办汇总 · ${now.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}`;
    const create: DemoNote = {
      id: noteId(),
      parentId: parent?.id ?? null,
      title,
      content: `<p>${
        isEn(locale)
          ? 'Collected from your visible notes. Private notes stayed isolated.'
          : '从当前可见的便签中汇总，未读取任何私密便签。'
      }</p>${makeTaskList(pending.map((item) => item.text))}`,
      tags: [isEn(locale) ? 'AI/Digest' : 'AI/汇总'],
      favorite: false,
      isPrivate: false,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
      aiGenerated: true,
    };
    operations.push({ id: opId(), kind: 'create', title: create.title, before: null, after: create });
  }

  // 2. Add follow-up tag to meeting/review notes
  const targetTag = isEn(locale) ? 'Work/Follow-up' : '工作/跟进';
  const meetingTargets = visible.filter((note) => {
    const haystack = `${note.title}\n${note.tags.join(' ')}`;
    return /会议|meeting|评审|review/i.test(haystack) && !note.tags.includes(targetTag);
  });
  for (const note of meetingTargets) {
    const before = clone(note);
    const after = { ...clone(note), tags: [...note.tags, targetTag], updatedAt: timestamp };
    operations.push({ id: opId(), kind: 'update', title: note.title, before, after });
  }

  // 3. Archive completed checklists
  const completedTargets = visible.filter(
    (note) => countAllTasks(note.content) > 0 && countPendingTasks(note.content) === 0,
  );
  for (const note of completedTargets) {
    const before = clone(note);
    const after = { ...clone(note), status: 'archived' as const, updatedAt: timestamp };
    operations.push({ id: opId(), kind: 'archive', title: note.title, before, after });
  }

  const prompt = isEn(locale)
    ? 'Collect all unfinished to-dos into a new note, add a "Work/Follow-up" tag to meeting notes, and archive completed checklists.'
    : '帮我把未完成的待办汇总成一条新便签，给会议便签补上「工作/跟进」标签，顺便归档已完成的检查清单。';

  const summary = isEn(locale)
    ? `Tidy workspace: ${operations.length} operations`
    : `整理工作区：共 ${operations.length} 项变更`;

  return {
    prompt,
    summary,
    operations,
    skippedPrivate,
  };
}

export function applyAiPlan(
  notes: DemoNote[],
  plan: AiPlan,
  now = new Date(),
): { notes: DemoNote[]; run: AiRun } {
  let next = [...notes];
  const before: Record<string, DemoNote | null> = {};

  for (const operation of plan.operations) {
    if (operation.kind === 'create') {
      before[operation.after.id] = null;
      next = [{ ...clone(operation.after), updatedAt: now.toISOString() }, ...next];
      continue;
    }
    before[operation.after.id] = operation.before ? clone(operation.before) : null;
    next = next.map((note) =>
      note.id === operation.after.id
        ? { ...clone(operation.after), updatedAt: now.toISOString() }
        : note,
    );
  }

  return {
    notes: next,
    run: {
      id: `ai-run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: plan.prompt,
      summary: plan.summary,
      at: now.toISOString(),
      before,
      affectedIds: Object.keys(before),
    },
  };
}

export function undoAiRun(notes: DemoNote[], run: AiRun): DemoNote[] {
  const removed = new Set(Object.entries(run.before).filter(([, value]) => value === null).map(([id]) => id));
  return notes
    .filter((note) => !removed.has(note.id))
    .map((note) => {
      const snapshot = run.before[note.id];
      return snapshot ? clone(snapshot) : note;
    });
}

export function operationKindLabel(kind: AiOperationKind, locale: DemoLocale): string {
  if (isEn(locale)) {
    if (kind === 'create') return 'Create note';
    if (kind === 'update') return 'Update note';
    return 'Archive note';
  }
  if (kind === 'create') return '新建便签';
  if (kind === 'update') return '更新便签';
  return '归档便签';
}

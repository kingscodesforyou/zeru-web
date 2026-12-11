import { describe, expect, it } from 'vitest';
import { getSeedNotes } from '../data/seedNotes';
import { applyAiPlan, createAiPlan, createDemoShowcasePlan, undoAiRun } from './aiPlanner';

const NOW = new Date('2026-01-10T09:00:00.000Z');

describe('local AI plan loop', () => {
  it('collects unfinished to-dos into one new note without reading private notes', () => {
    const notes = getSeedNotes('zh-CN');
    const plan = createAiPlan('把未完成的待办汇总成一条便签', notes, 'zh-CN', NOW);
    expect(plan.operations).toHaveLength(1);
    expect(plan.operations[0].kind).toBe('create');
    expect(plan.skippedPrivate).toBe(2);
    expect(plan.operations[0].after.content).toContain('写周报');
    expect(plan.operations[0].after.content).not.toContain('不想被搜索到');
    expect(plan.operations[0].after.parentId).toBe('work');
    const pendingCount = (plan.operations[0].after.content.match(/data-checked="false"/g) ?? []).length;
    expect(pendingCount).toBeGreaterThan(1);
    expect(plan.summary).toBe(`把 ${pendingCount} 条未完成待办汇总成一条便签`);

    const { notes: applied, run } = applyAiPlan(notes, plan, NOW);
    expect(applied).toHaveLength(notes.length + 1);
    expect(applied[0].aiGenerated).toBe(true);
    expect(applied[0].content).toContain('回复合作方邮件');

    const undone = undoAiRun(applied, run);
    expect(undone.map((note) => note.id).sort()).toEqual(notes.map((note) => note.id).sort());
  });

  it('previews and applies a nested tag update, then restores the old tags', () => {
    const notes = getSeedNotes('zh-CN');
    const plan = createAiPlan('给会议相关便签补一个跟进标签', notes, 'zh-CN', NOW);
    expect(plan.operations).toHaveLength(1);
    expect(plan.operations[0].kind).toBe('update');
    expect(plan.operations[0].after.tags).toContain('工作/跟进');
    expect(plan.operations[0].before?.tags).not.toContain('工作/跟进');

    const { notes: applied, run } = applyAiPlan(notes, plan, NOW);
    const meeting = applied.find((note) => note.id === 'meeting');
    expect(meeting?.tags).toEqual(['工作/会议', '工作/项目/官网', '工作/跟进']);

    const undone = undoAiRun(applied, run);
    expect(undone.find((note) => note.id === 'meeting')?.tags).toEqual([
      '工作/会议',
      '工作/项目/官网',
    ]);
  });

  it('archives only completed notes and leaves private notes alone', () => {
    const notes = getSeedNotes('zh-CN');
    const plan = createAiPlan('把已经完成的便签归档', notes, 'zh-CN', NOW);
    expect(plan.operations.map((operation) => operation.after.id)).toEqual(['release-check']);
    expect(plan.operations.some((operation) => operation.after.isPrivate)).toBe(false);

    const { notes: applied } = applyAiPlan(notes, plan, NOW);
    expect(applied.find((note) => note.id === 'release-check')?.status).toBe('archived');
    expect(applied.find((note) => note.id === 'private-diary')?.status).toBe('active');
  });

  it('falls back to a local organizing suggestion', () => {
    const notes = getSeedNotes('en');
    const plan = createAiPlan('help me tidy up', notes, 'en', NOW);
    expect(plan.operations).toHaveLength(1);
    expect(plan.operations[0].after.title).toBe('AI organizing suggestions');
    expect(plan.operations[0].after.content).not.toContain('Sunday');
  });

  it('builds a combined demo showcase plan excluding private notes', () => {
    const notes = getSeedNotes('zh-CN');
    const plan = createDemoShowcasePlan(notes, 'zh-CN', NOW);
    expect(plan.skippedPrivate).toBe(2);
    expect(plan.operations.map((op) => op.kind)).toEqual(['create', 'update', 'archive']);
    expect(plan.operations.some((op) => op.after.isPrivate)).toBe(false);
  });
});

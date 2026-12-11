import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiHistoryEntry, AiPlan } from '../lib/aiPlanner';
import { createDemoShowcasePlan, operationKindLabel } from '../lib/aiPlanner';
import type { DemoNote } from '../types';
import { useI18n } from '../i18n';
import { htmlToText } from '../lib/noteTree';
import { formatRelative } from '../lib/format';
import { Icon } from './Icon';

interface AiPanelProps {
  open: boolean;
  notes: DemoNote[];
  history: AiHistoryEntry[];
  onClose: () => void;
  onApply: (plan: AiPlan) => string | void;
  onUndo: (runId: string) => void;
  onDesktopOnly: () => void;
}

type AnimationPhase = 'idle' | 'typing-user' | 'thinking' | 'preview' | 'applied' | 'undone';

export function AiPanel({ open, notes, history, onClose, onApply, onUndo, onDesktopOnly }: AiPanelProps) {
  const { t, locale } = useI18n();
  const [phase, setPhase] = useState<AnimationPhase>('idle');
  const [typedCount, setTypedCount] = useState(0);
  const [activePlan, setActivePlan] = useState<AiPlan | null>(null);
  const [appliedRunId, setAppliedRunId] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);
  const intervalsRef = useRef<number[]>([]);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const activePlanRef = useRef<AiPlan | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const onApplyRef = useRef(onApply);
  onApplyRef.current = onApply;
  const onUndoRef = useRef(onUndo);
  onUndoRef.current = onUndo;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const clearScheduled = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    for (const id of intervalsRef.current) window.clearInterval(id);
    timersRef.current = [];
    intervalsRef.current = [];
  }, []);

  const startAnimation = useCallback(() => {
    clearScheduled();
    const promptText = t('ai.demoUserPrompt');
    setPhase('typing-user');
    setTypedCount(0);
    activePlanRef.current = null;
    setActivePlan(null);
    setAppliedRunId(null);

    const step = localeRef.current === 'en' ? 3 : 2;
    const intervalId = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= promptText.length) {
          window.clearInterval(intervalId);
          return prev;
        }
        return Math.min(promptText.length, prev + step);
      });
    }, 26);
    intervalsRef.current.push(intervalId);

    const thinkTimer = window.setTimeout(() => {
      window.clearInterval(intervalId);
      setTypedCount(promptText.length);
      setPhase('thinking');
    }, 1250);

    const previewTimer = window.setTimeout(() => {
      const plan = createDemoShowcasePlan(notesRef.current, localeRef.current);
      activePlanRef.current = plan;
      setActivePlan(plan);
      setPhase('preview');
    }, 2250);

    const applyTimer = window.setTimeout(() => {
      const plan = activePlanRef.current ?? createDemoShowcasePlan(notesRef.current, localeRef.current);
      activePlanRef.current = plan;
      setActivePlan(plan);
      const runId = onApplyRef.current(plan);
      if (typeof runId === 'string') setAppliedRunId(runId);
      setPhase('applied');
    }, 4150);

    timersRef.current.push(thinkTimer, previewTimer, applyTimer);
  }, [clearScheduled, t]);

  useEffect(() => {
    if (!open) {
      clearScheduled();
      setPhase((current) => (current === 'applied' || current === 'undone' ? current : 'idle'));
      return;
    }
    if (phase === 'idle') {
      startAnimation();
    }
  }, [open, phase, startAnimation, clearScheduled]);

  useEffect(() => {
    clearScheduled();
    setPhase('idle');
    setTypedCount(0);
    activePlanRef.current = null;
    setActivePlan(null);
    setAppliedRunId(null);
  }, [locale, clearScheduled]);

  useEffect(() => {
    if (history.length === 0 && (phase === 'applied' || phase === 'undone')) {
      setPhase('idle');
      setTypedCount(0);
      activePlanRef.current = null;
      setActivePlan(null);
      setAppliedRunId(null);
    }
  }, [history.length, phase]);

  useEffect(() => () => clearScheduled(), [clearScheduled]);

  useEffect(() => {
    if (!open || !streamRef.current) return;
    streamRef.current.scrollTop = streamRef.current.scrollHeight;
  }, [open, phase, typedCount, activePlan]);

  if (!open) return null;

  const fullPrompt = t('ai.demoUserPrompt');
  const shownPrompt = phase === 'typing-user' ? fullPrompt.slice(0, typedCount) : fullPrompt;
  const activeRunId = appliedRunId ?? history.find((entry) => !entry.undone)?.run.id ?? null;
  const currentEntry = activeRunId ? history.find((entry) => entry.run.id === activeRunId) : undefined;
  const isAppliedUndone = phase === 'undone' || Boolean(currentEntry?.undone);
  const isPlaying = phase === 'typing-user' || phase === 'thinking' || phase === 'preview';
  const privateCount = notes.filter((note) => note.isPrivate && note.status === 'active').length;

  const skipAnimation = () => {
    clearScheduled();
    setTypedCount(fullPrompt.length);
    const plan = activePlanRef.current ?? createDemoShowcasePlan(notesRef.current, localeRef.current);
    activePlanRef.current = plan;
    setActivePlan(plan);
    const runId = onApplyRef.current(plan);
    if (typeof runId === 'string') setAppliedRunId(runId);
    setPhase('applied');
  };

  const handleUndo = () => {
    if (!activeRunId || isAppliedUndone) return;
    onUndoRef.current(activeRunId);
    setPhase('undone');
  };

  const handleReplay = () => {
    clearScheduled();
    if (activeRunId && !isAppliedUndone) {
      onUndoRef.current(activeRunId);
    }
    const timer = window.setTimeout(() => {
      startAnimation();
    }, 60);
    timersRef.current.push(timer);
  };

  return (
    <aside className="ai-drawer panel" aria-label={t('ai.title')}>
      <header className="ai-head">
        <div className="ai-head-title">
          <span className="ai-mark">
            <Icon name="sparkle" size={17} />
          </span>
          <div>
            <h2>{t('ai.title')}</h2>
            <p>{t('ai.subtitle')}</p>
          </div>
        </div>
        <div className="ai-head-actions">
          <button type="button" className="btn-soft tiny" onClick={onDesktopOnly}>
            {t('ai.audit')}
          </button>
          <button type="button" className="btn-soft tiny" onClick={onDesktopOnly}>
            {t('ai.settings')}
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('ai.close')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      </header>

      <div className="ai-body" ref={streamRef}>
        <div className="ai-chat-stream">
          {phase !== 'idle' && (
            <div className="ai-msg user">
              <div className="ai-msg-meta">
                <span>{t('ai.userLabel')}</span>
                <span className="ai-sim-badge">
                  <Icon name="sparkle" size={10} />
                  {t('ai.simulated')}
                </span>
              </div>
              <div className="ai-bubble user-bubble">
                <span>{shownPrompt}</span>
                {phase === 'typing-user' && <span className="ai-typing-cursor" aria-hidden="true" />}
              </div>
            </div>
          )}

          {(phase === 'thinking' || phase === 'preview' || phase === 'applied' || phase === 'undone') && (
            <div className="ai-msg assistant">
              <div className="ai-msg-meta">
                <span className="ai-avatar-mini">
                  <Icon name="sparkle" size={10} />
                </span>
                <span>{t('ai.assistantLabel')}</span>
              </div>

              {phase === 'thinking' && (
                <div className="ai-bubble assistant-bubble">
                  <div className="ai-thinking-row">
                    <span className="ai-thinking-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>{t('ai.scanning')}</span>
                  </div>
                  {privateCount > 0 && (
                    <p className="ai-privacy-line">
                      <Icon name="lock" size={12} />
                      {t('ai.privateSkipped', { count: privateCount })}
                    </p>
                  )}
                </div>
              )}

              {(phase === 'preview' || phase === 'applied' || phase === 'undone') && activePlan && (
                <div className="ai-bubble assistant-bubble">
                  <p className="ai-reply-lead">
                    {t('ai.planIntro', {
                      skipped: activePlan.skippedPrivate,
                      count: activePlan.operations.length,
                    })}
                  </p>

                  {activePlan.skippedPrivate > 0 && (
                    <p className="ai-privacy-line">
                      <Icon name="lock" size={12} />
                      {t('ai.privateSkipped', { count: activePlan.skippedPrivate })}
                    </p>
                  )}

                  <section className="ai-plan">
                    <header className="ai-plan-head">
                      <div>
                        <p className="ai-plan-kicker">
                          <Icon name="sparkle" size={11} />
                          {t('ai.planTitle')}
                        </p>
                        <h3>{activePlan.summary}</h3>
                      </div>
                      <span className={`ai-plan-status ${isAppliedUndone ? 'undone' : phase === 'applied' ? 'done' : 'ready'}`}>
                        {isAppliedUndone
                          ? t('ai.statusUndone')
                          : phase === 'applied'
                            ? t('ai.statusApplied')
                            : t('ai.statusPlanned')}
                      </span>
                    </header>

                    <ol className="ai-ops">
                      {activePlan.operations.map((operation) => (
                        <OperationRow key={operation.id} operation={operation} locale={locale} />
                      ))}
                    </ol>

                    {phase === 'preview' && (
                      <div className="ai-auto-progress" role="status">
                        <span className="ai-auto-progress-bar" />
                        <span>{t('ai.autoExecuting')}</span>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {(phase === 'applied' || phase === 'undone') && (
            <div className="ai-msg assistant">
              <div className="ai-bubble assistant-bubble done-bubble">
                <p>{isAppliedUndone ? t('ai.undoneReply') : t('ai.doneReply')}</p>
              </div>
            </div>
          )}
        </div>

        {history.length > 0 && (
          <section className="ai-history">
            <h3>{t('ai.history')}</h3>
            <ul>
              {history.slice(0, 4).map((entry) => (
                <li key={entry.run.id} className={entry.undone ? 'undone' : ''}>
                  <span className={`ai-run-dot${entry.undone ? ' undone' : ''}`} />
                  <div className="ai-run-main">
                    <p>{entry.run.summary}</p>
                    <span>
                      {formatRelative(entry.run.at, locale)} ·{' '}
                      {entry.undone ? t('ai.statusUndone') : t('ai.statusApplied')}
                    </span>
                  </div>
                  <span className="ai-run-state">{entry.undone ? t('ai.undone') : t('ai.applied')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="ai-footnote">{t('ai.privacyNote')}</p>
      </div>

      <footer className="ai-footer-bar">
        <span className="ai-footer-hint">
          {isPlaying ? t('ai.playing') : t('ai.demoFooter')}
        </span>
        <div className="ai-footer-actions">
          {isPlaying ? (
            <button type="button" className="btn-soft tiny" onClick={skipAnimation}>
              {t('ai.skip')}
            </button>
          ) : (
            <>
              {activeRunId && !isAppliedUndone && (
                <button type="button" className="btn-soft tiny" onClick={handleUndo}>
                  <Icon name="undo" size={12} />
                  {t('ai.undo')}
                </button>
              )}
              <button type="button" className="btn-primary tiny" onClick={handleReplay}>
                <Icon name="reset" size={12} />
                {t('ai.replay')}
              </button>
            </>
          )}
        </div>
      </footer>
    </aside>
  );
}

function OperationRow({ operation, locale }: { operation: AiPlan['operations'][number]; locale: 'zh-CN' | 'en' }) {
  const { t } = useI18n();
  const before = operation.before;
  const after = operation.after;
  const tagChanged = (before?.tags.join('|') ?? '') !== after.tags.join('|');
  const statusChanged = before?.status !== after.status;
  const titleChanged = operation.kind === 'update' && before?.title !== after.title;
  const preview = htmlToText(after.content).replace(/\s+/g, ' ').slice(0, 90);

  return (
    <li className={`ai-op ${operation.kind}`}>
      <div className="ai-op-head">
        <span className="ai-op-kind">{operationKindLabel(operation.kind, locale)}</span>
        <strong>{after.title || t('editor.untitled')}</strong>
      </div>
      {operation.kind === 'create' ? (
        <div className="ai-op-preview">
          <span>{t('ai.after')}</span>
          <p>{preview || t('ai.noChange')}</p>
          {after.tags.length > 0 && <p className="ai-op-tags">#{after.tags.join('  #')}</p>}
        </div>
      ) : (
        <div className="ai-diff">
          {titleChanged && (
            <div className="ai-diff-row">
              <span>{t('editor.placeholder')}</span>
              <p>
                <del>{before?.title}</del>
                <ins>{after.title}</ins>
              </p>
            </div>
          )}
          {tagChanged && (
            <div className="ai-diff-row">
              <span>{t('editor.tags')}</span>
              <p>
                <del>{before?.tags.length ? `#${before.tags.join(' #')}` : t('ai.noChange')}</del>
                <ins>{after.tags.length ? `#${after.tags.join(' #')}` : t('ai.noChange')}</ins>
              </p>
            </div>
          )}
          {statusChanged && (
            <div className="ai-diff-row">
              <span>{t('search.chipFlag')}</span>
              <p>
                <del>{before?.status}</del>
                <ins>{after.status}</ins>
              </p>
            </div>
          )}
          {!titleChanged && !tagChanged && !statusChanged && (
            <div className="ai-diff-row">
              <span>{t('ai.after')}</span>
              <p>{preview || t('ai.noChange')}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

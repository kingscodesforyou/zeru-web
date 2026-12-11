import { useEffect, useRef, useState } from 'react';
import type { AiHistoryEntry, AiPlan } from '../lib/aiPlanner';
import { createAiPlan, operationKindLabel } from '../lib/aiPlanner';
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
  onApply: (plan: AiPlan) => void;
  onUndo: (runId: string) => void;
}

export function AiPanel({ open, notes, history, onClose, onApply, onUndo }: AiPanelProps) {
  const { t, locale } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [plan, setPlan] = useState<AiPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const buildPlan = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || planning) return;
    setPlanning(true);
    setPlan(null);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setPlan(createAiPlan(trimmed, notes, locale));
      setPlanning(false);
    }, 320);
  };

  if (!open) return null;

  const activeRunId = history.find((entry) => !entry.undone)?.run.id ?? null;
  const quickPrompts = [t('ai.quickTodo'), t('ai.quickTag'), t('ai.quickArchive')];

  return (
    <>
      <button type="button" className="ai-backdrop" aria-label={t('ai.close')} onClick={onClose} />
      <aside className="ai-drawer" aria-label={t('ai.title')}>
        <header className="ai-head">
          <div className="ai-head-title">
            <span className="ai-mark">
              <Icon name="sparkle" size={18} />
            </span>
            <div>
              <h2>{t('ai.title')}</h2>
              <p>{t('ai.subtitle')}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('ai.close')}>
            <Icon name="close" size={15} />
          </button>
        </header>

        <div className="ai-body">
          <div className="ai-prompt">
            <textarea
              ref={inputRef}
              value={prompt}
              rows={3}
              placeholder={t('ai.placeholder')}
              aria-label={t('ai.placeholder')}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  buildPlan(prompt);
                }
              }}
            />
            <div className="ai-prompt-actions">
              <span className="ai-sim-badge">
                <Icon name="sparkle" size={11} />
                {t('ai.simulated')}
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={!prompt.trim() || planning}
                onClick={() => buildPlan(prompt)}
              >
                {planning ? t('ai.planning') : t('ai.send')}
              </button>
            </div>
          </div>

          <div className="ai-quick">
            {quickPrompts.map((text, index) => (
              <button
                key={text}
                type="button"
                className="ai-quick-btn"
                onClick={() => {
                  setPrompt(text);
                  buildPlan(text);
                }}
              >
                <span className="quick-index">0{index + 1}</span>
                {text}
              </button>
            ))}
          </div>

          {plan && (
            <section className="ai-plan">
              <header className="ai-plan-head">
                <div>
                  <p className="ai-plan-kicker">
                    <Icon name="sparkle" size={12} />
                    {t('ai.planTitle')}
                  </p>
                  <h3>{plan.summary}</h3>
                </div>
                <span className="ai-plan-count">
                  {t('ai.operationCount', { count: plan.operations.length })}
                </span>
              </header>

              {plan.skippedPrivate > 0 && (
                <p className="ai-privacy-line">
                  <Icon name="lock" size={12} />
                  {t('ai.privateSkipped', { count: plan.skippedPrivate })}
                </p>
              )}

              {plan.operations.length === 0 ? (
                <p className="ai-no-ops">{t('ai.noOps')}</p>
              ) : (
                <ol className="ai-ops">
                  {plan.operations.map((operation) => (
                    <OperationRow key={operation.id} operation={operation} locale={locale} />
                  ))}
                </ol>
              )}

              <div className="ai-plan-actions">
                <button type="button" className="btn-ghost" onClick={() => setPlan(null)}>
                  {t('actions.cancel')}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={plan.operations.length === 0}
                  onClick={() => {
                    onApply(plan);
                    setPlan(null);
                    setPrompt('');
                  }}
                >
                  <Icon name="check" size={15} />
                  {t('ai.execute')}
                </button>
              </div>
              <p className="ai-undo-hint">{t('ai.undoHint')}</p>
            </section>
          )}

          <section className="ai-history">
            <h3>{t('ai.history')}</h3>
            {history.length === 0 ? (
              <p className="ai-empty">{t('ai.empty')}</p>
            ) : (
              <ul>
                {history.slice(0, 5).map((entry) => (
                  <li key={entry.run.id} className={entry.undone ? 'undone' : ''}>
                    <span className={`ai-run-dot${entry.undone ? ' undone' : ''}`} />
                    <div className="ai-run-main">
                      <p>{entry.run.summary}</p>
                      <span>
                        {formatRelative(entry.run.at, locale)} ·{' '}
                        {entry.undone ? t('ai.statusUndone') : t('ai.statusApplied')}
                      </span>
                    </div>
                    {!entry.undone && entry.run.id === activeRunId ? (
                      <button type="button" className="btn-soft tiny" onClick={() => onUndo(entry.run.id)}>
                        <Icon name="undo" size={12} />
                        {t('ai.undo')}
                      </button>
                    ) : (
                      <span className="ai-run-state">{entry.undone ? t('ai.undone') : t('ai.applied')}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="ai-footnote">{t('ai.privacyNote')}</p>
        </div>
      </aside>
    </>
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

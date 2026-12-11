import type { MouseEvent } from 'react';
import type { DemoNote } from '../types';
import { useI18n } from '../i18n';
import { countPendingTasks, htmlToText } from '../lib/noteTree';
import { formatRelative } from '../lib/format';
import { splitHighlight } from '../lib/search';
import { Icon } from './Icon';

interface NoteListProps {
  notes: DemoNote[];
  selectedId: string | null;
  heading: string;
  highlightTerms: string[];
  searching: boolean;
  privateBlocked: boolean;
  privateUnlocked: boolean;
  sortBy: 'updated' | 'created';
  highlightedIds?: Set<string>;
  onSortChange: (sort: 'updated' | 'created') => void;
  onSelect: (id: string) => void;
  onUnlockPrivate: () => void;
  onNoteContextMenu?: (event: MouseEvent, note: DemoNote) => void;
  onDesktopOnly: () => void;
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  return (
    <>
      {splitHighlight(text, terms).map((part, index) =>
        part.match ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}

export function NoteList({
  notes,
  selectedId,
  heading,
  highlightTerms,
  searching,
  privateBlocked,
  privateUnlocked,
  sortBy,
  highlightedIds,
  onSortChange,
  onSelect,
  onUnlockPrivate,
  onNoteContextMenu,
  onDesktopOnly,
}: NoteListProps) {
  const { t, locale } = useI18n();

  return (
    <div className="list-pane panel">
      <header className="pane-head list-pane-head">
        <div className="list-pane-title-row">
          <div>
            <p className="pane-kicker">{searching ? t('search.results') : t('list.title')}</p>
            <h2>{heading}</h2>
          </div>
          <span className="pane-count">{t('list.count', { count: notes.length })}</span>
        </div>
        <div className="list-header-controls">
          <select
            className="list-sort-select"
            aria-label={t('search.chipSort')}
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value as 'updated' | 'created')}
          >
            <option value="updated">{t('list.sortUpdated')}</option>
            <option value="created">{t('list.sortCreated')}</option>
          </select>
          <button type="button" className="btn-soft tiny" onClick={onDesktopOnly}>
            {t('list.batch')}
          </button>
        </div>
      </header>

      {notes.length === 0 ? (
        <div className="empty-state compact">
          <span className="empty-mark">
            <Icon name={privateBlocked ? 'lock' : 'note'} size={24} />
          </span>
          <p className="empty-title">
            {privateBlocked
              ? t('privacy.locked')
              : searching
                ? t('list.noMatch')
                : t('list.empty')}
          </p>
          {privateBlocked ? (
            <>
              <p className="empty-body">{t('privacy.lockedHint')}</p>
              <button type="button" className="btn-soft" onClick={onUnlockPrivate}>
                <Icon name="unlock" size={15} />
                {t('privacy.unlock')}
              </button>
            </>
          ) : (
            <p className="empty-body">{t('sidebar.demoHint')}</p>
          )}
        </div>
      ) : (
        <div className="note-list" role="listbox" aria-label={heading}>
          {notes.map((note) => {
            const isLocked = note.isPrivate && !privateUnlocked;
            const pending = isLocked ? 0 : countPendingTasks(note.content);
            const preview = isLocked
              ? ''
              : htmlToText(note.content).replace(/\s+/g, ' ').slice(0, 96);
            const active = selectedId === note.id;
            const flashed = highlightedIds?.has(note.id) ?? false;
            return (
              <div
                key={note.id}
                role="option"
                aria-selected={active}
                tabIndex={0}
                className={`note-card${active ? ' active' : ''}${isLocked ? ' locked-card' : ''}${flashed ? ' ai-flash' : ''}`}
                onClick={() => onSelect(note.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(note.id);
                  }
                }}
                onContextMenu={(event) => {
                  if (!onNoteContextMenu) return;
                  event.preventDefault();
                  event.stopPropagation();
                  onNoteContextMenu(event, note);
                }}
              >
                <span className="note-card-top">
                  <span className="note-card-title">
                    <Highlighted text={note.title || t('editor.untitled')} terms={highlightTerms} />
                  </span>
                  <span className="note-card-flags">
                    {note.favorite && <Icon name="star" size={12} filled className="star-on" />}
                    {note.isPrivate && <Icon name={privateUnlocked ? 'unlock' : 'lock'} size={12} />}
                    {note.aiGenerated && <span className="ai-dot">AI</span>}
                    {note.status !== 'archived' && (
                      <button
                        type="button"
                        className="note-card-float-btn"
                        title={t('list.floating')}
                        aria-label={t('list.floating')}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDesktopOnly();
                        }}
                      >
                        ⧉
                      </button>
                    )}
                  </span>
                </span>
                {isLocked ? (
                  <span className="locked-preview-mask" aria-label={t('privacy.contentHidden')}>
                    <span className="locked-preview-bars" aria-hidden="true">
                      <span className="locked-bar wide" />
                      <span className="locked-bar mid" />
                    </span>
                    <span className="locked-preview-label">
                      <Icon name="lock" size={11} />
                      {t('privacy.contentHidden')}
                    </span>
                  </span>
                ) : (
                  preview && (
                    <span className="note-card-preview">
                      <Highlighted text={preview} terms={highlightTerms} />
                    </span>
                  )
                )}
                <span className="note-card-meta">
                  {!isLocked &&
                    note.tags.slice(0, 2).map((tag) => (
                      <span key={tag} className="mini-tag">
                        #{tag}
                      </span>
                    ))}
                  {pending > 0 && (
                    <span className="pending-chip">
                      <Icon name="check" size={11} />
                      {t('list.pending', { count: pending })}
                    </span>
                  )}
                  {note.status === 'archived' && <span className="status-chip">{t('list.archived')}</span>}
                  <span className="note-time">{formatRelative(note.updatedAt, locale)}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

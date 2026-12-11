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
  onSelect: (id: string) => void;
  onUnlockPrivate: () => void;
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
  onSelect,
  onUnlockPrivate,
}: NoteListProps) {
  const { t, locale } = useI18n();

  return (
    <div className="list-pane panel">
      <header className="pane-head">
        <div>
          <p className="pane-kicker">{searching ? t('search.results') : t('list.title')}</p>
          <h2>{heading}</h2>
        </div>
        <span className="pane-count">{t('list.count', { count: notes.length })}</span>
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
        <div className="note-list">
          {notes.map((note) => {
            const pending = countPendingTasks(note.content);
            const preview = htmlToText(note.content).replace(/\s+/g, ' ').slice(0, 96);
            const active = selectedId === note.id;
            return (
              <button
                key={note.id}
                type="button"
                className={`note-card${active ? ' active' : ''}`}
                onClick={() => onSelect(note.id)}
              >
                <span className="note-card-top">
                  <span className="note-card-title">
                    <Highlighted text={note.title || t('editor.untitled')} terms={highlightTerms} />
                  </span>
                  <span className="note-card-flags">
                    {note.favorite && <Icon name="star" size={12} filled className="star-on" />}
                    {note.isPrivate && <Icon name="lock" size={12} />}
                    {note.aiGenerated && <span className="ai-dot">AI</span>}
                  </span>
                </span>
                {preview && (
                  <span className="note-card-preview">
                    <Highlighted text={preview} terms={highlightTerms} />
                  </span>
                )}
                <span className="note-card-meta">
                  {note.tags.slice(0, 2).map((tag) => (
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
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

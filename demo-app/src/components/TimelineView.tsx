import { useMemo, type MouseEvent } from 'react';
import type { DemoNote } from '../types';
import { useI18n } from '../i18n';
import { countPendingTasks, htmlToText } from '../lib/noteTree';
import { formatDateKey, formatTime, isToday, isYesterday, toDateKey } from '../lib/format';
import { Icon } from './Icon';

export function TimelineView({
  notes,
  selectedId,
  privateUnlocked,
  highlightedIds,
  onSelect,
  onNoteContextMenu,
}: {
  notes: DemoNote[];
  selectedId: string | null;
  privateUnlocked: boolean;
  highlightedIds?: Set<string>;
  onSelect: (id: string) => void;
  onNoteContextMenu?: (event: MouseEvent, note: DemoNote) => void;
}) {
  const { t, locale } = useI18n();

  const groups = useMemo(() => {
    const map = new Map<string, DemoNote[]>();
    for (const note of notes) {
      const key = toDateKey(note.updatedAt);
      const bucket = map.get(key);
      if (bucket) bucket.push(note);
      else map.set(key, [note]);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, items]) => ({
        key,
        items: items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      }));
  }, [notes]);

  return (
    <div className="timeline-pane panel">
      <header className="pane-head sticky">
        <div>
          <p className="pane-kicker">{t('layout.timeline')}</p>
          <h2>{t('timeline.title')}</h2>
        </div>
        <span className="pane-count">{notes.length}</span>
      </header>

      {groups.length === 0 ? (
        <div className="empty-state">
          <span className="empty-mark">
            <Icon name="timeline" size={24} />
          </span>
          <p className="empty-title">{t('timeline.empty')}</p>
        </div>
      ) : (
        <div className="timeline-scroll">
          {groups.map((group) => {
            const sample = group.items[0].updatedAt;
            const label = isToday(sample)
              ? t('timeline.today')
              : isYesterday(sample)
                ? t('timeline.yesterday')
                : formatDateKey(group.key, locale);
            return (
              <section key={group.key} className="timeline-group">
                <div className="timeline-date">
                  <span className="timeline-dot" />
                  <h3>{label}</h3>
                  <span>{t('timeline.noteCount', { count: group.items.length })}</span>
                </div>
                <div className="timeline-cards">
                  {group.items.map((note) => {
                    const isLocked = note.isPrivate && !privateUnlocked;
                    const pending = isLocked ? 0 : countPendingTasks(note.content);
                    const preview = isLocked
                      ? ''
                      : htmlToText(note.content).replace(/\s+/g, ' ').slice(0, 110);
                    const flashed = highlightedIds?.has(note.id) ?? false;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        className={`timeline-card${selectedId === note.id ? ' active' : ''}${isLocked ? ' locked-card' : ''}${flashed ? ' ai-flash' : ''}`}
                        onClick={() => onSelect(note.id)}
                        onContextMenu={(event) => {
                          if (!onNoteContextMenu) return;
                          event.preventDefault();
                          event.stopPropagation();
                          onNoteContextMenu(event, note);
                        }}
                      >
                        <span className="timeline-time">
                          {formatTime(note.updatedAt, locale)}
                          {note.favorite && <Icon name="star" size={11} filled />}
                          {note.isPrivate && <Icon name={privateUnlocked ? 'unlock' : 'lock'} size={11} />}
                        </span>
                        <span className="timeline-title">{note.title || t('editor.untitled')}</span>
                        {isLocked ? (
                          <span className="locked-preview-mask compact">
                            <span className="locked-preview-label">
                              <Icon name="lock" size={11} />
                              {t('privacy.contentHidden')}
                            </span>
                          </span>
                        ) : (
                          preview && <span className="timeline-preview">{preview}</span>
                        )}
                        <span className="timeline-tags">
                          {!isLocked &&
                            note.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="mini-tag">
                                #{tag}
                              </span>
                            ))}
                          {pending > 0 && (
                            <span className="pending-chip">{t('list.pending', { count: pending })}</span>
                          )}
                          {note.aiGenerated && <span className="ai-dot">AI</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

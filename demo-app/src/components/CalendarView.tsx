import { useMemo, type MouseEvent } from 'react';
import type { DemoNote } from '../types';
import { useI18n } from '../i18n';
import { formatDateKey, formatMonthLabel, monthMatrix, toDateKey, weekdayLabels } from '../lib/format';
import { countPendingTasks, htmlToText } from '../lib/noteTree';
import { Icon } from './Icon';

interface CalendarViewProps {
  notes: DemoNote[];
  monthAnchor: Date;
  selectedDay: string | null;
  selectedId: string | null;
  privateUnlocked: boolean;
  onMonthChange: (date: Date) => void;
  onSelectDay: (day: string | null) => void;
  onSelectNote: (id: string) => void;
  onNoteContextMenu?: (event: MouseEvent, note: DemoNote) => void;
}

export function CalendarView({
  notes,
  monthAnchor,
  selectedDay,
  selectedId,
  privateUnlocked,
  onMonthChange,
  onSelectDay,
  onSelectNote,
  onNoteContextMenu,
}: CalendarViewProps) {
  const { t, locale } = useI18n();
  const year = monthAnchor.getFullYear();
  const month = monthAnchor.getMonth();
  const cells = useMemo(() => monthMatrix(year, month), [year, month]);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);
  const todayKey = toDateKey(new Date().toISOString());

  const byDay = useMemo(() => {
    const map = new Map<string, DemoNote[]>();
    for (const note of notes) {
      const key = toDateKey(note.updatedAt);
      const bucket = map.get(key);
      if (bucket) bucket.push(note);
      else map.set(key, [note]);
    }
    return map;
  }, [notes]);

  const dayNotes = selectedDay ? byDay.get(selectedDay) ?? [] : [];

  const moveMonth = (delta: number) => {
    onMonthChange(new Date(year, month + delta, 1));
    onSelectDay(null);
  };

  return (
    <div className="calendar-pane panel">
      <header className="pane-head">
        <div>
          <p className="pane-kicker">{t('layout.calendar')}</p>
          <h2>{formatMonthLabel(year, month, locale)}</h2>
        </div>
        <div className="calendar-nav">
          <button type="button" className="icon-btn" aria-label={t('calendar.prev')} onClick={() => moveMonth(-1)}>
            <Icon name="chevron" size={15} className="flip" />
          </button>
          <button type="button" className="btn-soft tiny" onClick={() => onMonthChange(new Date())}>
            {t('calendar.today')}
          </button>
          <button type="button" className="icon-btn" aria-label={t('calendar.next')} onClick={() => moveMonth(1)}>
            <Icon name="chevron" size={15} />
          </button>
        </div>
      </header>

      <div className="calendar-body">
        <div className="calendar-grid" role="grid" aria-label={formatMonthLabel(year, month, locale)}>
          {weekdays.map((day) => (
            <span key={day} className="calendar-weekday" role="columnheader">
              {day}
            </span>
          ))}
          {cells.flat().map((key, index) => {
            if (!key) return <span key={`blank-${index}`} className="calendar-cell blank" />;
            const dayNumber = Number(key.slice(-2));
            const count = byDay.get(key)?.length ?? 0;
            const selected = selectedDay === key;
            const isToday = key === todayKey;
            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                className={`calendar-cell${selected ? ' selected' : ''}${isToday ? ' today' : ''}${count ? ' has-notes' : ''}`}
                aria-label={`${formatDateKey(key, locale)} · ${t('calendar.count', { count })}`}
                onClick={() => onSelectDay(selected ? null : key)}
              >
                <span className="calendar-day">{dayNumber}</span>
                {count > 0 && (
                  <span className="calendar-dots">
                    {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                      <i key={dot} />
                    ))}
                    {count > 3 && <em>+{count - 3}</em>}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <section className="calendar-day-panel">
          <header className="calendar-day-head">
            <h3>
              {selectedDay
                ? t('calendar.dayTitle', { date: formatDateKey(selectedDay, locale) })
                : t('calendar.title')}
            </h3>
            {selectedDay && (
              <button type="button" className="text-btn" onClick={() => onSelectDay(null)}>
                {t('actions.cancel')}
              </button>
            )}
          </header>
          {!selectedDay ? (
            <p className="empty-hint">{t('calendar.noNotes')}</p>
          ) : dayNotes.length === 0 ? (
            <p className="empty-hint">{t('calendar.noNotes')}</p>
          ) : (
            <div className="calendar-note-list">
              {dayNotes.map((note) => {
                const isLocked = note.isPrivate && !privateUnlocked;
                const preview = isLocked
                  ? ''
                  : htmlToText(note.content).replace(/\s+/g, ' ').slice(0, 70);
                const pending = isLocked ? 0 : countPendingTasks(note.content);
                return (
                  <button
                    key={note.id}
                    type="button"
                    className={`calendar-note${selectedId === note.id ? ' active' : ''}${isLocked ? ' locked-card' : ''}`}
                    onClick={() => onSelectNote(note.id)}
                    onContextMenu={(event) => {
                      if (!onNoteContextMenu) return;
                      event.preventDefault();
                      event.stopPropagation();
                      onNoteContextMenu(event, note);
                    }}
                  >
                    <span className="calendar-note-title">
                      {note.favorite && <Icon name="star" size={11} filled />}
                      {note.isPrivate && <Icon name={privateUnlocked ? 'unlock' : 'lock'} size={11} />}
                      {note.title || t('editor.untitled')}
                    </span>
                    {isLocked ? (
                      <span className="locked-preview-label">
                        <Icon name="lock" size={11} />
                        {t('privacy.contentHidden')}
                      </span>
                    ) : (
                      preview && <span className="calendar-note-preview">{preview}</span>
                    )}
                    {pending > 0 && (
                      <span className="pending-chip">{t('list.pending', { count: pending })}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { AiPanel } from './components/AiPanel';
import { CalendarView } from './components/CalendarView';
import { Icon, type IconName } from './components/Icon';
import { NoteEditor } from './components/NoteEditor';
import { NoteList } from './components/NoteList';
import { NoteTree } from './components/NoteTree';
import { SearchBar } from './components/SearchBar';
import { Sidebar } from './components/Sidebar';
import { TimelineView } from './components/TimelineView';
import { getSeedNotes } from './data/seedNotes';
import { useI18n } from './i18n';
import {
  applyAiPlan,
  undoAiRun,
  type AiHistoryEntry,
  type AiPlan,
} from './lib/aiPlanner';
import { getNotePath } from './lib/noteTree';
import { parseSearch, runSearch } from './lib/search';
import { buildTagTree, collectTagPaths, tagLeaf } from './lib/tags';
import type { DemoLayout, DemoNote, DemoView, ParsedSearch } from './types';

const EMPTY_SEARCH: ParsedSearch = {
  keyword: '',
  filters: { flags: [], exclude: [] },
  chips: [],
  warnings: [],
  highlightTerms: [],
};

const DEFAULT_EXPANDED = ['work', 'work-projects', 'reading', 'ideas', 'life'];

const LAYOUTS: { id: DemoLayout; icon: IconName }[] = [
  { id: 'split', icon: 'split' },
  { id: 'timeline', icon: 'timeline' },
  { id: 'calendar', icon: 'calendar' },
];

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [notes, setNotes] = useState<DemoNote[]>(() => getSeedNotes(locale));
  const [layout, setLayout] = useState<DemoLayout>('split');
  const [view, setView] = useState<DemoView>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>('meeting');
  const [privateUnlocked, setPrivateUnlocked] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED));
  const [aiOpen, setAiOpen] = useState(false);
  const [aiHistory, setAiHistory] = useState<AiHistoryEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [monthAnchor, setMonthAnchor] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const parsed = useMemo(
    () => (searchInput.trim() ? parseSearch(searchInput, locale) : null),
    [searchInput, locale],
  );
  const searching = Boolean(parsed);

  const { notes: listNotes, privateBlocked } = useMemo(
    () =>
      runSearch(notes, parsed ?? EMPTY_SEARCH, {
        privateUnlocked,
        view,
        tag: activeTag ?? undefined,
      }),
    [notes, parsed, privateUnlocked, view, activeTag],
  );

  const counts = useMemo(() => {
    const visible = notes.filter((note) => privateUnlocked || !note.isPrivate);
    return {
      all: visible.filter((note) => note.status === 'active').length,
      favorites: visible.filter((note) => note.status === 'active' && note.favorite).length,
      archived: notes.filter((note) => note.status === 'archived').length,
      private: notes.filter((note) => note.status === 'active' && note.isPrivate).length,
    };
  }, [notes, privateUnlocked]);

  const visibleNotes = useMemo(
    () => notes.filter((note) => privateUnlocked || !note.isPrivate),
    [notes, privateUnlocked],
  );

  const tagTree = useMemo(
    () => buildTagTree(visibleNotes.filter((note) => note.status === 'active')),
    [visibleNotes],
  );

  const allTags = useMemo(() => collectTagPaths(visibleNotes), [visibleNotes]);

  const treeNotes = useMemo(() => {
    const base = visibleNotes.filter((note) => {
      if (view === 'archived') return note.status === 'archived';
      if (view === 'private') return note.status === 'active' && note.isPrivate;
      if (view === 'favorites') return note.status === 'active' && note.favorite;
      return note.status === 'active';
    });
    if (view === 'all') return base;
    const byId = new Map(notes.map((note) => [note.id, note]));
    const ids = new Set(base.map((note) => note.id));
    for (const note of base) {
      let parent = note.parentId;
      let guard = 0;
      while (parent && guard < 20) {
        ids.add(parent);
        parent = byId.get(parent)?.parentId ?? null;
        guard += 1;
      }
    }
    return visibleNotes.filter((note) => ids.has(note.id));
  }, [visibleNotes, view, notes]);

  useEffect(() => {
    if (!listNotes.length) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !listNotes.some((note) => note.id === selectedId)) {
      setSelectedId(listNotes[0].id);
    }
  }, [listNotes, selectedId]);

  const selectedNote = selectedId ? notes.find((note) => note.id === selectedId) : undefined;
  const selectedPath = selectedId ? getNotePath(notes, selectedId) : [];
  const selectedLocked = Boolean(selectedNote?.isPrivate && !privateUnlocked);

  const expandAncestors = (id: string) => {
    const ids = new Set(expanded);
    const byId = new Map(notes.map((note) => [note.id, note]));
    let parent = byId.get(id)?.parentId ?? null;
    let guard = 0;
    while (parent && guard < 20) {
      ids.add(parent);
      parent = byId.get(parent)?.parentId ?? null;
      guard += 1;
    }
    setExpanded(ids);
  };

  const selectNote = (id: string) => {
    setSelectedId(id);
    expandAncestors(id);
  };

  const toggleExpanded = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const updateNote = (id: string, patch: Partial<DemoNote>) => {
    setNotes((current) =>
      current.map((note) =>
        note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note,
      ),
    );
  };

  const createNote = (parentId: string | null) => {
    const now = new Date().toISOString();
    const note: DemoNote = {
      id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      parentId,
      title: '',
      content: '',
      tags: [],
      favorite: false,
      isPrivate: false,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    setNotes((current) => [note, ...current]);
    setView('all');
    setActiveTag(null);
    setSearchInput('');
    setSelectedId(note.id);
    if (parentId) expandAncestors(note.id);
    setToast(t('toast.created'));
  };

  const togglePrivate = (note: DemoNote) => {
    updateNote(note.id, { isPrivate: !note.isPrivate });
    if (!note.isPrivate) setToast(t('privacy.hidden', { count: 1 }));
  };

  const toggleArchive = (note: DemoNote) => {
    updateNote(note.id, { status: note.status === 'archived' ? 'active' : 'archived' });
    setToast(note.status === 'archived' ? t('toast.unarchived') : t('toast.archived'));
  };

  const deleteNote = (note: DemoNote) => {
    updateNote(note.id, { status: 'trashed' });
    setToast(t('toast.deleted'));
  };

  const changeView = (next: DemoView) => {
    setView(next);
    setActiveTag(null);
    if (next !== 'all') setExpanded(new Set(treeNotes.map((note) => note.id)));
  };

  const changeLocale = (next: 'zh-CN' | 'en') => {
    if (next === locale) return;
    setLocale(next);
    setNotes(getSeedNotes(next));
    setSelectedId('meeting');
    setView('all');
    setActiveTag(null);
    setSearchInput('');
    setPrivateUnlocked(false);
    setAiHistory([]);
    setSelectedDay(null);
    setExpanded(new Set(DEFAULT_EXPANDED));
  };

  const resetDemo = () => {
    setNotes(getSeedNotes(locale));
    setSelectedId('meeting');
    setLayout('split');
    setView('all');
    setActiveTag(null);
    setSearchInput('');
    setPrivateUnlocked(false);
    setAiHistory([]);
    setSelectedDay(null);
    setMonthAnchor(new Date());
    setExpanded(new Set(DEFAULT_EXPANDED));
    setToast(t('toast.reset'));
  };

  const applyPlan = (plan: AiPlan) => {
    const { notes: nextNotes, run } = applyAiPlan(notes, plan);
    setNotes(nextNotes);
    setAiHistory((current) => [{ run, undone: false }, ...current]);
    const created = plan.operations.find((operation) => operation.kind === 'create');
    if (created) {
      setSelectedId(created.after.id);
      setView('all');
      setSearchInput('');
      setActiveTag(null);
      setLayout('split');
      expandAncestors(created.after.id);
    }
    setToast(t('ai.applied'));
  };

  const undoRun = (runId: string) => {
    const entry = aiHistory.find((item) => item.run.id === runId);
    if (!entry || entry.undone) return;
    setNotes((current) => undoAiRun(current, entry.run));
    setAiHistory((current) =>
      current.map((item) => (item.run.id === runId ? { ...item, undone: true } : item)),
    );
    setToast(t('ai.undone'));
  };

  const togglePrivateLock = () => {
    setPrivateUnlocked((current) => !current);
    if (privateUnlocked) {
      setSelectedId((current) => {
        const note = current ? notes.find((item) => item.id === current) : undefined;
        return note?.isPrivate ? null : current;
      });
    }
  };

  const viewTitle = activeTag
    ? `${t(`views.${view}` as const)} · #${tagLeaf(activeTag)}`
    : t(`views.${view}` as const);

  return (
    <div className="demo-app">
      <header className="demo-header">
        <div className="header-brand">
          <a className="brand-link" href="/" aria-label={t('actions.back')}>
            <span className="brand-mark">Z</span>
            <span className="brand-text">
              <span className="brand-name">{t('brand.name')}</span>
              <span className="brand-badge">{t('brand.badge')}</span>
            </span>
          </a>
          <span className="brand-tagline">{t('brand.tagline')}</span>
        </div>

        <div className="layout-switch" role="tablist" aria-label={t('layout.split')}>
          {LAYOUTS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={layout === item.id}
              className={layout === item.id ? 'active' : ''}
              title={t(`layout.${item.id}Hint` as const)}
              onClick={() => setLayout(item.id)}
            >
              <Icon name={item.icon} size={15} />
              <span>{t(`layout.${item.id}` as const)}</span>
            </button>
          ))}
        </div>

        <SearchBar
          value={searchInput}
          parsed={parsed}
          privateBlocked={privateBlocked}
          onChange={(value) => {
            setSearchInput(value);
            if (value.trim() && view !== 'all') setView('all');
          }}
        />

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            title={locale === 'zh-CN' ? 'Switch to English' : '切换到中文'}
            aria-label={locale === 'zh-CN' ? 'Switch to English' : '切换到中文'}
            onClick={() => changeLocale(locale === 'zh-CN' ? 'en' : 'zh-CN')}
          >
            <span className="locale-label">{locale === 'zh-CN' ? 'EN' : '中文'}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t('actions.reset')}
            aria-label={t('actions.reset')}
            onClick={resetDemo}
          >
            <Icon name="reset" size={16} />
          </button>
          <button
            type="button"
            className={`ai-trigger${aiOpen ? ' active' : ''}`}
            onClick={() => setAiOpen((open) => !open)}
          >
            <Icon name="sparkle" size={15} />
            <span>AI</span>
          </button>
          <a className="btn-primary header-download" href="/#download">
            <Icon name="download" size={15} />
            <span>{t('actions.download')}</span>
          </a>
        </div>
      </header>

      <main className={`workspace layout-${layout}`}>
        <Sidebar
          view={view}
          counts={counts}
          tags={tagTree}
          activeTag={activeTag}
          privateUnlocked={privateUnlocked}
          privateCount={counts.private}
          onViewChange={changeView}
          onTagChange={(tag) => {
            setActiveTag(tag);
            setSearchInput('');
          }}
          onTogglePrivate={togglePrivateLock}
          onNewNote={() => createNote(null)}
        />

        {layout === 'split' && (
          <div className="split-stage">
            <NoteTree
              notes={treeNotes}
              selectedId={selectedId}
              expanded={expanded}
              onToggle={toggleExpanded}
              onSelect={selectNote}
              onAddChild={(parentId) => createNote(parentId)}
            />
            <NoteList
              notes={listNotes}
              selectedId={selectedId}
              heading={viewTitle}
              highlightTerms={parsed?.highlightTerms ?? []}
              searching={searching}
              privateBlocked={privateBlocked}
              onSelect={selectNote}
              onUnlockPrivate={togglePrivateLock}
            />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlock={togglePrivateLock}
            />
          </div>
        )}

        {layout === 'timeline' && (
          <div className="timeline-stage">
            <TimelineView notes={listNotes} selectedId={selectedId} onSelect={selectNote} />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlock={togglePrivateLock}
            />
          </div>
        )}

        {layout === 'calendar' && (
          <div className="calendar-stage">
            <CalendarView
              notes={listNotes}
              monthAnchor={monthAnchor}
              selectedDay={selectedDay}
              selectedId={selectedId}
              onMonthChange={setMonthAnchor}
              onSelectDay={setSelectedDay}
              onSelectNote={selectNote}
            />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlock={togglePrivateLock}
            />
          </div>
        )}
      </main>

      <AiPanel
        open={aiOpen}
        notes={notes}
        history={aiHistory}
        onClose={() => setAiOpen(false)}
        onApply={applyPlan}
        onUndo={undoRun}
      />

      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={14} />
          {toast}
        </div>
      )}

    </div>
  );
}

function EditorSlot({
  note,
  locked,
  path,
  allTags,
  onPatch,
  onAddTag,
  onRemoveTag,
  onToggleFavorite,
  onTogglePrivate,
  onToggleArchive,
  onDelete,
  onUnlock,
}: {
  note: DemoNote | undefined;
  locked: boolean;
  path: string[];
  allTags: string[];
  onPatch: (patch: Partial<DemoNote>) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onToggleFavorite: () => void;
  onTogglePrivate: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onUnlock: () => void;
}) {
  const { t, locale } = useI18n();

  if (!note) {
    return (
      <div className="editor-pane panel editor-empty">
        <div className="empty-state">
          <span className="empty-mark">
            <Icon name="note" size={26} />
          </span>
          <p className="empty-title">{t('editor.emptyTitle')}</p>
          <p className="empty-body">{t('editor.emptyBody')}</p>
        </div>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="editor-pane panel editor-empty">
        <div className="empty-state">
          <span className="empty-mark">
            <Icon name="lock" size={26} />
          </span>
          <p className="empty-title">{t('editor.lockedTitle')}</p>
          <p className="empty-body">{t('editor.lockedBody')}</p>
          <button type="button" className="btn-soft" onClick={onUnlock}>
            <Icon name="unlock" size={15} />
            {t('privacy.unlock')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <NoteEditor
      key={`${note.id}-${locale}`}
      note={note}
      path={path}
      allTags={allTags}
      onPatch={onPatch}
      onAddTag={onAddTag}
      onRemoveTag={onRemoveTag}
      onToggleFavorite={onToggleFavorite}
      onTogglePrivate={onTogglePrivate}
      onToggleArchive={onToggleArchive}
      onDelete={onDelete}
    />
  );
}

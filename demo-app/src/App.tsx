import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { AiPanel } from './components/AiPanel';
import { CalendarView } from './components/CalendarView';
import { NoteContextMenu, TagContextMenu } from './components/ContextMenu';
import { Icon, type IconName } from './components/Icon';
import { NoteEditor } from './components/NoteEditor';
import { NoteList } from './components/NoteList';
import { PrivacyUnlockModal } from './components/PrivacyUnlockModal';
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

const DEFAULT_EXPANDED = ['work', 'work-website', 'reading', 'ideas', 'life'];

const LAYOUTS: { id: DemoLayout; icon: IconName }[] = [
  { id: 'split', icon: 'split' },
  { id: 'timeline', icon: 'timeline' },
  { id: 'calendar', icon: 'calendar' },
];

interface AiHighlights {
  noteIds: Set<string>;
  tags: Set<string>;
  archived: boolean;
}

const EMPTY_HIGHLIGHTS: AiHighlights = {
  noteIds: new Set(),
  tags: new Set(),
  archived: false,
};

function expandTagAncestors(tags: string[]): Set<string> {
  const result = new Set<string>();
  for (const tag of tags) {
    const parts = tag.split('/');
    for (let i = 1; i <= parts.length; i += 1) {
      result.add(parts.slice(0, i).join('/'));
    }
  }
  return result;
}

export function App() {
  const { locale, setLocale, t } = useI18n();
  const [notes, setNotes] = useState<DemoNote[]>(() => getSeedNotes(locale));
  const [layout, setLayout] = useState<DemoLayout>('split');
  const [view, setView] = useState<DemoView>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>('meeting');
  const [privateUnlocked, setPrivateUnlocked] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED));
  const [expandedTags, setExpandedTags] = useState<Set<string>>(() => new Set());
  const [listSort, setListSort] = useState<'updated' | 'created'>('updated');
  const [noteMenu, setNoteMenu] = useState<{ x: number; y: number; note: DemoNote } | null>(null);
  const [tagMenu, setTagMenu] = useState<{ x: number; y: number; tag: string } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiHistory, setAiHistory] = useState<AiHistoryEntry[]>([]);
  const [aiHighlights, setAiHighlights] = useState<AiHighlights>(EMPTY_HIGHLIGHTS);
  const [toast, setToast] = useState<string | null>(null);
  const [monthAnchor, setMonthAnchor] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notifyDesktopOnly = () => {
    setToast(t('demo.limitedNotice'));
  };

  useEffect(
    () => () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    },
    [],
  );

  const flashHighlights = (next: AiHighlights) => {
    setAiHighlights(next);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setAiHighlights(EMPTY_HIGHLIGHTS);
    }, 2800);
  };

  const parsed = useMemo(
    () => (searchInput.trim() ? parseSearch(searchInput, locale) : null),
    [searchInput, locale],
  );
  const searching = Boolean(parsed);

  const { notes: rawListNotes, privateBlocked } = useMemo(
    () =>
      runSearch(notes, parsed ?? EMPTY_SEARCH, {
        privateUnlocked,
        includeLockedPrivate: !searching && !activeTag,
        view,
        tag: activeTag ?? undefined,
      }),
    [notes, parsed, privateUnlocked, searching, activeTag, view],
  );

  const listNotes = useMemo(() => {
    if (parsed?.filters.sort || listSort === 'updated') return rawListNotes;
    return [...rawListNotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [rawListNotes, parsed, listSort]);

  const counts = useMemo(() => {
    return {
      all: notes.filter((note) => note.status === 'active').length,
      favorites: notes.filter((note) => note.status === 'active' && note.favorite).length,
      archived: notes.filter((note) => note.status === 'archived').length,
      private: notes.filter((note) => note.status === 'active' && note.isPrivate).length,
      trashed: notes.filter((note) => note.status === 'trashed').length,
      total: notes.length,
    };
  }, [notes]);

  const unlockedNotes = useMemo(
    () => notes.filter((note) => privateUnlocked || !note.isPrivate),
    [notes, privateUnlocked],
  );

  const tagTree = useMemo(
    () => buildTagTree(unlockedNotes.filter((note) => note.status === 'active')),
    [unlockedNotes],
  );

  const allTags = useMemo(() => collectTagPaths(unlockedNotes), [unlockedNotes]);

  const treeNotes = useMemo(() => {
    const base = notes.filter((note) => {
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
    return notes.filter((note) => ids.has(note.id) && note.status !== 'trashed');
  }, [notes, view]);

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

  const expandAncestors = (id: string, sourceNotes = notes) => {
    const ids = new Set(expanded);
    const byId = new Map(sourceNotes.map((note) => [note.id, note]));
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
    const target = notes.find((note) => note.id === id);
    if (target && !listNotes.some((note) => note.id === id)) {
      if (target.status === 'archived') {
        setView('archived');
      } else {
        setView('all');
      }
      setActiveTag(null);
      setSearchInput('');
    }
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

  const toggleTagExpanded = (path: string) => {
    setExpandedTags((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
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
    const nextNotes = [note, ...notes];
    setNotes(nextNotes);
    setView('all');
    setActiveTag(null);
    setSearchInput('');
    setSelectedId(note.id);
    if (parentId) expandAncestors(note.id, nextNotes);
    setToast(t('toast.created'));
  };

  const togglePrivate = (note: DemoNote) => {
    const nextPrivate = !note.isPrivate;
    updateNote(note.id, { isPrivate: nextPrivate });
    if (nextPrivate && !privateUnlocked) {
      setToast(t('privacy.toastLocked'));
    }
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
    setUnlockModalOpen(false);
    setAiHistory([]);
    setAiHighlights(EMPTY_HIGHLIGHTS);
    setSelectedDay(null);
    setExpanded(new Set(DEFAULT_EXPANDED));
    setExpandedTags(new Set());
  };

  const resetDemo = () => {
    setNotes(getSeedNotes(locale));
    setSelectedId('meeting');
    setLayout('split');
    setView('all');
    setActiveTag(null);
    setSearchInput('');
    setPrivateUnlocked(false);
    setUnlockModalOpen(false);
    setAiOpen(false);
    setAiHistory([]);
    setAiHighlights(EMPTY_HIGHLIGHTS);
    setSelectedDay(null);
    setMonthAnchor(new Date());
    setExpanded(new Set(DEFAULT_EXPANDED));
    setExpandedTags(new Set());
    setToast(t('toast.reset'));
  };

  const applyPlan = (plan: AiPlan): string => {
    const { notes: nextNotes, run } = applyAiPlan(notes, plan);
    setNotes(nextNotes);
    setAiHistory((current) => [{ run, undone: false }, ...current]);

    const changedIds = new Set<string>();
    const changedTags: string[] = [];
    let archived = false;
    for (const op of plan.operations) {
      changedIds.add(op.after.id);
      if (op.kind === 'archive') archived = true;
      for (const tag of op.after.tags) {
        if (!op.before?.tags.includes(tag)) changedTags.push(tag);
      }
    }
    const expandedTagSet = expandTagAncestors(changedTags);
    if (expandedTagSet.size > 0) {
      setExpandedTags((current) => {
        const next = new Set(current);
        for (const tagPath of expandedTagSet) next.add(tagPath);
        return next;
      });
    }
    flashHighlights({
      noteIds: changedIds,
      tags: expandedTagSet,
      archived,
    });

    const created = plan.operations.find((operation) => operation.kind === 'create');
    if (created) {
      setSelectedId(created.after.id);
      setView('all');
      setSearchInput('');
      setActiveTag(null);
      expandAncestors(created.after.id, nextNotes);
    }
    setToast(t('ai.applied'));
    return run.id;
  };

  const undoRun = (runId: string) => {
    const entry = aiHistory.find((item) => item.run.id === runId);
    if (!entry || entry.undone) return;
    const restoredNotes = undoAiRun(notes, entry.run);
    setNotes(restoredNotes);
    setAiHistory((current) =>
      current.map((item) => (item.run.id === runId ? { ...item, undone: true } : item)),
    );
    const affected = new Set(
      entry.run.affectedIds.filter((id) => restoredNotes.some((n) => n.id === id)),
    );
    flashHighlights({ noteIds: affected, tags: new Set(), archived: false });
    setToast(t('ai.undone'));
  };

  const unlockWithPassword = (password: string): boolean => {
    if (password.trim() !== t('privacy.demoPassword')) return false;
    setPrivateUnlocked(true);
    setUnlockModalOpen(false);
    setToast(t('privacy.toastUnlocked'));
    return true;
  };

  const lockPrivate = () => {
    setPrivateUnlocked(false);
    setToast(t('privacy.toastLocked'));
  };

  const moveToRoot = (note: DemoNote) => {
    updateNote(note.id, { parentId: null });
    setToast(t('ctx.moveToRoot'));
  };

  const openNoteContextMenu = (event: ReactMouseEvent, note: DemoNote) => {
    setTagMenu(null);
    setNoteMenu({ x: event.clientX, y: event.clientY, note });
  };

  const openTagContextMenu = (event: ReactMouseEvent, tag: string) => {
    setNoteMenu(null);
    setTagMenu({ x: event.clientX, y: event.clientY, tag });
  };

  const toggleSmartTodo = () => {
    setView('all');
    setActiveTag(null);
    setSearchInput((current) => (current.trim() === 'is:todo' ? '' : 'is:todo'));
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

        <div className="demo-limit-notice" role="note">
          <span>{t('demo.limitedNotice')}</span>
        </div>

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

      <main className={`workspace layout-${layout}${aiOpen ? ' ai-open' : ''}`}>
        <Sidebar
          view={view}
          counts={counts}
          treeNotes={treeNotes}
          selectedId={selectedId}
          expanded={expanded}
          tags={tagTree}
          activeTag={activeTag}
          expandedTags={expandedTags}
          privateUnlocked={privateUnlocked}
          privateCount={counts.private}
          highlightedIds={aiHighlights.noteIds}
          highlightedTags={aiHighlights.tags}
          highlightedArchived={aiHighlights.archived}
          todoSmartActive={searchInput.trim() === 'is:todo'}
          onViewChange={changeView}
          onToggleExpanded={toggleExpanded}
          onToggleTagExpanded={toggleTagExpanded}
          onSelectNote={selectNote}
          onAddChildNote={(parentId) => createNote(parentId)}
          onTagChange={(tag) => {
            setActiveTag(tag);
            setSearchInput('');
          }}
          onSelectSmartTodo={toggleSmartTodo}
          onNoteContextMenu={openNoteContextMenu}
          onTagContextMenu={openTagContextMenu}
          onOpenUnlockModal={() => setUnlockModalOpen(true)}
          onLockPrivate={lockPrivate}
          onNewNote={() => createNote(null)}
          onDesktopOnly={notifyDesktopOnly}
        />

        {layout === 'split' && (
          <div className="split-stage">
            <NoteList
              notes={listNotes}
              selectedId={selectedId}
              heading={viewTitle}
              highlightTerms={parsed?.highlightTerms ?? []}
              searching={searching}
              privateBlocked={privateBlocked}
              privateUnlocked={privateUnlocked}
              sortBy={listSort}
              highlightedIds={aiHighlights.noteIds}
              onSortChange={setListSort}
              onSelect={selectNote}
              onUnlockPrivate={() => setUnlockModalOpen(true)}
              onNoteContextMenu={openNoteContextMenu}
              onDesktopOnly={notifyDesktopOnly}
            />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              highlighted={Boolean(selectedNote && aiHighlights.noteIds.has(selectedNote.id))}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onLockPrivate={lockPrivate}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlockWithPassword={unlockWithPassword}
              onDesktopOnly={notifyDesktopOnly}
              onNotify={setToast}
            />
          </div>
        )}

        {layout === 'timeline' && (
          <div className="timeline-stage">
            <TimelineView
              notes={listNotes}
              selectedId={selectedId}
              privateUnlocked={privateUnlocked}
              highlightedIds={aiHighlights.noteIds}
              onSelect={selectNote}
              onNoteContextMenu={openNoteContextMenu}
            />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              highlighted={Boolean(selectedNote && aiHighlights.noteIds.has(selectedNote.id))}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onLockPrivate={lockPrivate}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlockWithPassword={unlockWithPassword}
              onDesktopOnly={notifyDesktopOnly}
              onNotify={setToast}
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
              privateUnlocked={privateUnlocked}
              onMonthChange={setMonthAnchor}
              onSelectDay={setSelectedDay}
              onSelectNote={selectNote}
              onNoteContextMenu={openNoteContextMenu}
            />
            <EditorSlot
              note={selectedNote}
              locked={selectedLocked}
              path={selectedPath}
              allTags={allTags}
              highlighted={Boolean(selectedNote && aiHighlights.noteIds.has(selectedNote.id))}
              onPatch={(patch) => selectedNote && updateNote(selectedNote.id, patch)}
              onAddTag={(tag) => selectedNote && updateNote(selectedNote.id, { tags: [...selectedNote.tags, tag] })}
              onRemoveTag={(tag) =>
                selectedNote && updateNote(selectedNote.id, { tags: selectedNote.tags.filter((item) => item !== tag) })
              }
              onToggleFavorite={() => selectedNote && updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
              onTogglePrivate={() => selectedNote && togglePrivate(selectedNote)}
              onLockPrivate={lockPrivate}
              onToggleArchive={() => selectedNote && toggleArchive(selectedNote)}
              onDelete={() => selectedNote && deleteNote(selectedNote)}
              onUnlockWithPassword={unlockWithPassword}
              onDesktopOnly={notifyDesktopOnly}
              onNotify={setToast}
            />
          </div>
        )}

        <AiPanel
          open={aiOpen}
          notes={notes}
          history={aiHistory}
          onClose={() => setAiOpen(false)}
          onApply={applyPlan}
          onUndo={undoRun}
          onDesktopOnly={notifyDesktopOnly}
        />
      </main>

      <footer className="demo-status-bar">
        <div className="demo-status-left">
          <span>
            {t('status.summary', {
              total: counts.total,
              active: counts.all,
              archived: counts.archived,
              trashed: counts.trashed,
            })}
          </span>
          <span className="demo-status-sep">·</span>
          <span>{t('status.ready')}</span>
        </div>
        <div className="demo-status-right">
          <button type="button" onClick={notifyDesktopOnly}>{t('status.import')}</button>
          <button type="button" onClick={notifyDesktopOnly}>{t('status.export')}</button>
          <button type="button" onClick={notifyDesktopOnly}>{t('status.migrate')}</button>
          <button type="button" onClick={notifyDesktopOnly}>{t('status.stats')}</button>
          <button type="button" onClick={notifyDesktopOnly}>{t('status.sync')}</button>
          <button type="button" onClick={notifyDesktopOnly}>{t('status.settings')}</button>
        </div>
      </footer>

      {noteMenu && (
        <NoteContextMenu
          x={noteMenu.x}
          y={noteMenu.y}
          note={noteMenu.note}
          privateUnlocked={privateUnlocked}
          onClose={() => setNoteMenu(null)}
          onCreateChild={(parentId) => createNote(parentId)}
          onToggleFavorite={(target) => updateNote(target.id, { favorite: !target.favorite })}
          onToggleArchive={toggleArchive}
          onTogglePrivate={togglePrivate}
          onUnlockPrivate={() => setUnlockModalOpen(true)}
          onMoveToRoot={moveToRoot}
          onDelete={deleteNote}
          onDesktopOnly={notifyDesktopOnly}
        />
      )}

      {tagMenu && (
        <TagContextMenu
          x={tagMenu.x}
          y={tagMenu.y}
          onClose={() => setTagMenu(null)}
          onDesktopOnly={notifyDesktopOnly}
        />
      )}

      <PrivacyUnlockModal
        open={unlockModalOpen}
        onUnlock={unlockWithPassword}
        onClose={() => setUnlockModalOpen(false)}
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
  highlighted,
  onPatch,
  onAddTag,
  onRemoveTag,
  onToggleFavorite,
  onTogglePrivate,
  onLockPrivate,
  onToggleArchive,
  onDelete,
  onUnlockWithPassword,
  onDesktopOnly,
  onNotify,
}: {
  note: DemoNote | undefined;
  locked: boolean;
  path: string[];
  allTags: string[];
  highlighted: boolean;
  onPatch: (patch: Partial<DemoNote>) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onToggleFavorite: () => void;
  onTogglePrivate: () => void;
  onLockPrivate: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onUnlockWithPassword: (password: string) => boolean;
  onDesktopOnly: () => void;
  onNotify: (msg: string) => void;
}) {
  const { t, locale } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const demoPassword = t('privacy.demoPassword');

  useEffect(() => {
    setPassword('');
    setError('');
  }, [note?.id, locked]);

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
    const parentPath = path.slice(0, -1).join(' / ');
    const submit = () => {
      const ok = onUnlockWithPassword(password);
      if (!ok) {
        setError(t('privacy.wrongPassword', { password: demoPassword }));
      }
    };

    return (
      <div className="editor-pane panel editor-locked-pane">
        <div className="editor-topbar">
          <div className="editor-location">
            <Icon name="lock" size={14} />
            <span>{parentPath ? t('editor.parent', { path: parentPath }) : t('views.private')}</span>
            <span className="privacy-pill">
              <Icon name="lock" size={11} />
              {t('privacy.locked')}
            </span>
          </div>
        </div>

        <div className="editor-locked-stage">
          <div className="locked-skeleton" aria-hidden="true">
            <div className="locked-skeleton-title" />
            <div className="locked-skeleton-line w85" />
            <div className="locked-skeleton-line w70" />
            <div className="locked-skeleton-line w92" />
            <div className="locked-skeleton-line w60" />
          </div>

          <div className="preview-locked">
            <span className="empty-mark locked-mark">
              <Icon name="lock" size={24} />
            </span>
            <p className="empty-title">{note.title || t('editor.lockedTitle')}</p>
            <p className="empty-body">{t('editor.lockedBody')}</p>

            <div className="demo-pw-hint">
              <span>{t('privacy.passwordHint', { password: demoPassword })}</span>
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setPassword(demoPassword);
                  setError('');
                }}
              >
                {t('privacy.fillPassword')}
              </button>
            </div>

            <form
              className="preview-locked-form"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <input
                type="password"
                value={password}
                placeholder={t('privacy.passwordPlaceholder', { password: demoPassword })}
                aria-label={t('privacy.passwordPlaceholder', { password: demoPassword })}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
              />
              <button type="submit" className="btn-primary">
                <Icon name="unlock" size={14} />
                {t('privacy.unlockBtn')}
              </button>
            </form>

            {error && (
              <p className="privacy-error" role="alert">
                {error}
              </p>
            )}
          </div>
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
      highlighted={highlighted}
      onPatch={onPatch}
      onAddTag={onAddTag}
      onRemoveTag={onRemoveTag}
      onToggleFavorite={onToggleFavorite}
      onTogglePrivate={onTogglePrivate}
      onLockPrivate={onLockPrivate}
      onToggleArchive={onToggleArchive}
      onDelete={onDelete}
      onDesktopOnly={onDesktopOnly}
      onNotify={onNotify}
    />
  );
}

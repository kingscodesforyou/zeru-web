import type { MouseEvent } from 'react';
import type { DemoNote, DemoView, TagNode } from '../types';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { NoteTree } from './NoteTree';

interface SidebarProps {
  view: DemoView;
  counts: Record<DemoView, number>;
  treeNotes: DemoNote[];
  selectedId: string | null;
  expanded: Set<string>;
  tags: TagNode[];
  activeTag: string | null;
  expandedTags: Set<string>;
  privateUnlocked: boolean;
  privateCount: number;
  highlightedIds?: Set<string>;
  highlightedTags?: Set<string>;
  highlightedArchived?: boolean;
  todoSmartActive?: boolean;
  onViewChange: (view: DemoView) => void;
  onToggleExpanded: (id: string) => void;
  onToggleTagExpanded: (path: string) => void;
  onSelectNote: (id: string) => void;
  onAddChildNote: (parentId: string) => void;
  onTagChange: (tag: string | null) => void;
  onSelectSmartTodo: () => void;
  onNoteContextMenu: (event: MouseEvent, note: DemoNote) => void;
  onTagContextMenu: (event: MouseEvent, path: string) => void;
  onOpenUnlockModal: () => void;
  onLockPrivate: () => void;
  onNewNote: () => void;
  onDesktopOnly: () => void;
}

const views: { id: DemoView; icon: 'note' | 'star' | 'archive' | 'lock' }[] = [
  { id: 'all', icon: 'note' },
  { id: 'favorites', icon: 'star' },
  { id: 'archived', icon: 'archive' },
  { id: 'private', icon: 'lock' },
];

export function Sidebar({
  view,
  counts,
  treeNotes,
  selectedId,
  expanded,
  tags,
  activeTag,
  expandedTags,
  privateUnlocked,
  privateCount,
  highlightedIds,
  highlightedTags,
  highlightedArchived,
  todoSmartActive,
  onViewChange,
  onToggleExpanded,
  onToggleTagExpanded,
  onSelectNote,
  onAddChildNote,
  onTagChange,
  onSelectSmartTodo,
  onNoteContextMenu,
  onTagContextMenu,
  onOpenUnlockModal,
  onLockPrivate,
  onNewNote,
  onDesktopOnly,
}: SidebarProps) {
  const { t } = useI18n();
  const demoPassword = t('privacy.demoPassword');

  return (
    <aside className="sidebar" aria-label={t('sidebar.views')}>
      <button className="new-note-btn" type="button" onClick={onNewNote}>
        <Icon name="plus" size={16} />
        {t('sidebar.newNote')}
      </button>

      <div className="sidebar-section">
        <p className="sidebar-heading">{t('sidebar.views')}</p>
        <nav className="view-list">
          {views.map((item) => {
            const isPrivateView = item.id === 'private';
            const locked = isPrivateView && !privateUnlocked;
            const flashed = item.id === 'archived' && Boolean(highlightedArchived);
            return (
              <button
                key={item.id}
                type="button"
                className={`view-item${view === item.id ? ' active' : ''}${locked ? ' locked' : ''}${flashed ? ' ai-flash' : ''}`}
                aria-current={view === item.id ? 'page' : undefined}
                onClick={() => onViewChange(item.id)}
              >
                <Icon
                  name={isPrivateView && privateUnlocked ? 'unlock' : item.icon}
                  size={15}
                  filled={item.id === 'favorites'}
                />
                <span>{t(`views.${item.id}` as const)}</span>
                <span className="view-count">{counts[item.id]}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-sep" role="separator" />

      <div className="sidebar-section">
        <div className="sidebar-heading-row">
          <p className="sidebar-heading">{t('smart.title')}</p>
          <span className="smart-section-actions">
            <button
              type="button"
              className="smart-section-btn"
              title={t('smart.new')}
              aria-label={t('smart.new')}
              onClick={onDesktopOnly}
            >
              +
            </button>
            <button
              type="button"
              className="smart-section-btn"
              title={t('smart.restore')}
              aria-label={t('smart.restore')}
              onClick={onDesktopOnly}
            >
              ⟳
            </button>
          </span>
        </div>
        <div className="smart-view-list">
          <button
            type="button"
            className={`smart-view-item${todoSmartActive ? ' active' : ''}`}
            onClick={onSelectSmartTodo}
          >
            <Icon name="check" size={13} />
            <span>{t('smart.todo')}</span>
          </button>
          <button type="button" className="smart-view-item" onClick={onDesktopOnly}>
            <Icon name="calendar" size={13} />
            <span>{t('smart.reminder')}</span>
          </button>
          <button type="button" className="smart-view-item" onClick={onDesktopOnly}>
            <Icon name="grid" size={13} />
            <span>{t('smart.embedded')}</span>
          </button>
        </div>
      </div>

      <div className="sidebar-sep" role="separator" />

      <NoteTree
        notes={treeNotes}
        selectedId={selectedId}
        expanded={expanded}
        privateUnlocked={privateUnlocked}
        highlightedIds={highlightedIds}
        onToggle={onToggleExpanded}
        onSelect={onSelectNote}
        onAddChild={onAddChildNote}
        onContextMenu={onNoteContextMenu}
      />

      <div className="sidebar-sep" role="separator" />

      <div className="sidebar-section tag-section">
        <div className="sidebar-heading-row">
          <p className="sidebar-heading">{t('sidebar.tags')}</p>
          {activeTag && (
            <button type="button" className="text-btn" onClick={() => onTagChange(null)}>
              {t('search.clear')}
            </button>
          )}
        </div>
        {tags.length === 0 ? (
          <p className="sidebar-empty">{t('sidebar.noTags')}</p>
        ) : (
          <TagTree
            nodes={tags}
            activeTag={activeTag}
            expandedTags={expandedTags}
            highlightedTags={highlightedTags}
            onToggle={onToggleTagExpanded}
            onSelect={onTagChange}
            onContextMenu={onTagContextMenu}
            depth={0}
          />
        )}
      </div>

      <div className={`privacy-card${privateUnlocked ? ' unlocked' : ''}`}>
        <div className="privacy-card-head">
          <span className="privacy-icon">
            <Icon name={privateUnlocked ? 'unlock' : 'lock'} size={16} />
          </span>
          <div>
            <p className="privacy-card-title">
              {t('privacy.title')} · {privateUnlocked ? t('privacy.unlocked') : t('privacy.locked')}
            </p>
            <p className="privacy-card-note">{t('privacy.aiNote')}</p>
          </div>
        </div>
        <p className="privacy-card-body">
          {privateUnlocked ? t('privacy.unlockedHint') : t('privacy.lockedHint')}
        </p>
        {!privateUnlocked && (
          <div className="privacy-pw-pill">
            <span>{t('privacy.passwordHint', { password: demoPassword })}</span>
          </div>
        )}
        {privateCount > 0 && (
          <p className="privacy-card-count">{t('privacy.hidden', { count: privateCount })}</p>
        )}
        <button
          type="button"
          className="privacy-toggle"
          onClick={privateUnlocked ? onLockPrivate : onOpenUnlockModal}
        >
          <Icon name={privateUnlocked ? 'lock' : 'unlock'} size={14} />
          {privateUnlocked ? t('privacy.lock') : t('privacy.unlock')}
        </button>
      </div>

      <div className="sidebar-foot">
        <p>{t('sidebar.demoHint')}</p>
        <p className="sidebar-local">{t('sidebar.localOnly')}</p>
      </div>
    </aside>
  );
}

function TagTree({
  nodes,
  activeTag,
  expandedTags,
  highlightedTags,
  onToggle,
  onSelect,
  onContextMenu,
  depth,
}: {
  nodes: TagNode[];
  activeTag: string | null;
  expandedTags: Set<string>;
  highlightedTags?: Set<string>;
  onToggle: (path: string) => void;
  onSelect: (tag: string | null) => void;
  onContextMenu: (event: MouseEvent, path: string) => void;
  depth: number;
}) {
  const { t } = useI18n();

  return (
    <ul className={depth === 0 ? 'tag-tree' : 'tag-tree-group'} role={depth === 0 ? 'tree' : 'group'}>
      {nodes.map((node) => {
        const hasChildren = node.children.length > 0;
        const isOpen = expandedTags.has(node.path);
        const active = activeTag === node.path;
        const flashed = highlightedTags?.has(node.path) ?? false;
        return (
          <li
            key={node.path}
            role="treeitem"
            aria-expanded={hasChildren ? isOpen : undefined}
            aria-selected={active}
          >
            <div
              className={`tag-row${active ? ' active' : ''}${flashed ? ' ai-flash' : ''}`}
              style={{ paddingLeft: `${4 + depth * 12}px` }}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onContextMenu(event, node.path);
              }}
            >
              <button
                type="button"
                className={`tag-chevron${hasChildren ? '' : ' empty'}${isOpen ? ' open' : ''}`}
                aria-label={
                  hasChildren
                    ? `${isOpen ? t('tree.collapse') : t('tree.expand')} ${node.label}`
                    : undefined
                }
                tabIndex={hasChildren ? 0 : -1}
                onClick={(event) => {
                  event.stopPropagation();
                  if (hasChildren) onToggle(node.path);
                }}
              >
                {hasChildren ? (
                  <Icon name="chevron" size={11} />
                ) : (
                  <span className="tree-leaf-dot" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className="tag-main"
                onClick={() => onSelect(active ? null : node.path)}
                title={node.path}
              >
                <Icon name="tag" size={12} />
                <span className="tag-name">{node.label}</span>
                <span className="tag-count">{node.count}</span>
              </button>
            </div>
            {hasChildren && isOpen && (
              <TagTree
                nodes={node.children}
                activeTag={activeTag}
                expandedTags={expandedTags}
                highlightedTags={highlightedTags}
                onToggle={onToggle}
                onSelect={onSelect}
                onContextMenu={onContextMenu}
                depth={depth + 1}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

import { useMemo, useState, type MouseEvent } from 'react';
import type { DemoNote, NoteTreeNode } from '../types';
import { useI18n } from '../i18n';
import { buildNoteTree, countPendingTasks } from '../lib/noteTree';
import { Icon } from './Icon';

interface NoteTreeProps {
  notes: DemoNote[];
  selectedId: string | null;
  expanded: Set<string>;
  privateUnlocked: boolean;
  highlightedIds?: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onContextMenu?: (event: MouseEvent, note: DemoNote) => void;
}

export function NoteTree({
  notes,
  selectedId,
  expanded,
  privateUnlocked,
  highlightedIds,
  onToggle,
  onSelect,
  onAddChild,
  onContextMenu,
}: NoteTreeProps) {
  const { t } = useI18n();
  const tree = useMemo(() => buildNoteTree(notes), [notes]);
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div className="sidebar-section tree-section">
      <div className="sidebar-heading-row">
        <p className="sidebar-heading">{t('tree.title')}</p>
        <span className="sidebar-heading-count">{notes.length}</span>
      </div>
      {tree.length === 0 ? (
        <p className="sidebar-empty">{t('tree.empty')}</p>
      ) : (
        <ul className="note-tree" role="tree" aria-label={t('tree.title')}>
          {tree.map((node) => (
            <TreeRow
              key={node.note.id}
              node={node}
              depth={0}
              selectedId={selectedId}
              expanded={expanded}
              privateUnlocked={privateUnlocked}
              highlightedIds={highlightedIds}
              hovered={hovered}
              onHover={setHovered}
              onToggle={onToggle}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onContextMenu={onContextMenu}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function TreeRow({
  node,
  depth,
  selectedId,
  expanded,
  privateUnlocked,
  highlightedIds,
  hovered,
  onHover,
  onToggle,
  onSelect,
  onAddChild,
  onContextMenu,
}: {
  node: NoteTreeNode;
  depth: number;
  selectedId: string | null;
  expanded: Set<string>;
  privateUnlocked: boolean;
  highlightedIds?: Set<string>;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onContextMenu?: (event: MouseEvent, note: DemoNote) => void;
}) {
  const { t } = useI18n();
  const { note, children } = node;
  const hasChildren = children.length > 0;
  const isOpen = expanded.has(note.id);
  const isLocked = note.isPrivate && !privateUnlocked;
  const pending = isLocked ? 0 : countPendingTasks(note.content);
  const active = selectedId === note.id;
  const flashed = highlightedIds?.has(note.id) ?? false;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? isOpen : undefined} aria-selected={active}>
      <div
        className={`tree-row${active ? ' active' : ''}${flashed ? ' ai-flash' : ''}`}
        style={{ paddingLeft: `${4 + depth * 12}px` }}
        onMouseEnter={() => onHover(note.id)}
        onMouseLeave={() => onHover(null)}
        onContextMenu={(event) => {
          if (!onContextMenu) return;
          event.preventDefault();
          event.stopPropagation();
          onContextMenu(event, note);
        }}
      >
        <button
          type="button"
          className={`tree-chevron${hasChildren ? '' : ' empty'}${isOpen ? ' open' : ''}`}
          aria-label={isOpen ? t('tree.collapse') : t('tree.expand')}
          tabIndex={hasChildren ? 0 : -1}
          onClick={(event) => {
            event.stopPropagation();
            if (hasChildren) onToggle(note.id);
          }}
        >
          {hasChildren ? <Icon name="chevron" size={12} /> : <span className="tree-leaf-dot" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="tree-main"
          title={note.title || t('editor.untitled')}
          onClick={() => onSelect(note.id)}
        >
          <span className="tree-icon">
            <Icon name="note" size={13} />
          </span>
          <span className="tree-title">{note.title || t('editor.untitled')}</span>
          {note.isPrivate && (
            <Icon
              name={privateUnlocked ? 'unlock' : 'lock'}
              size={11}
              className="mini-lock"
            />
          )}
          {note.aiGenerated && <span className="ai-dot">AI</span>}
          {pending > 0 && <span className="tree-pending">{pending}</span>}
        </button>
        <button
          type="button"
          className={`tree-add${hovered === note.id ? ' visible' : ''}`}
          title={t('tree.newChild')}
          aria-label={t('tree.newChild')}
          onClick={(event) => {
            event.stopPropagation();
            onAddChild(note.id);
          }}
        >
          <Icon name="plus" size={12} />
        </button>
      </div>
      {hasChildren && isOpen && (
        <ul className="note-tree-group" role="group">
          {children.map((child) => (
            <TreeRow
              key={child.note.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              expanded={expanded}
              privateUnlocked={privateUnlocked}
              highlightedIds={highlightedIds}
              hovered={hovered}
              onHover={onHover}
              onToggle={onToggle}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onContextMenu={onContextMenu}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

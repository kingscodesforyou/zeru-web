import { useMemo, useState } from 'react';
import type { DemoNote, NoteTreeNode } from '../types';
import { useI18n } from '../i18n';
import { buildNoteTree, countPendingTasks, noteHasChildren } from '../lib/noteTree';
import { Icon } from './Icon';

interface NoteTreeProps {
  notes: DemoNote[];
  selectedId: string | null;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
}

export function NoteTree({
  notes,
  selectedId,
  expanded,
  onToggle,
  onSelect,
  onAddChild,
}: NoteTreeProps) {
  const { t } = useI18n();
  const tree = useMemo(() => buildNoteTree(notes), [notes]);
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div className="tree-pane panel">
      <header className="pane-head">
        <div>
          <p className="pane-kicker">{t('tree.folder')}</p>
          <h2>{t('tree.title')}</h2>
        </div>
        <span className="pane-count">{notes.length}</span>
      </header>
      {tree.length === 0 ? (
        <p className="empty-hint">{t('tree.empty')}</p>
      ) : (
        <ul className="note-tree" role="tree">
          {tree.map((node) => (
            <TreeRow
              key={node.note.id}
              node={node}
              depth={0}
              selectedId={selectedId}
              expanded={expanded}
              hovered={hovered}
              onHover={setHovered}
              onToggle={onToggle}
              onSelect={onSelect}
              onAddChild={onAddChild}
              allNotes={notes}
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
  hovered,
  onHover,
  onToggle,
  onSelect,
  onAddChild,
  allNotes,
}: {
  node: NoteTreeNode;
  depth: number;
  selectedId: string | null;
  expanded: Set<string>;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
  allNotes: DemoNote[];
}) {
  const { t } = useI18n();
  const { note, children } = node;
  const hasChildren = children.length > 0;
  const isOpen = expanded.has(note.id);
  const pending = countPendingTasks(note.content);
  const isFolder = noteHasChildren(allNotes, note.id);
  const active = selectedId === note.id;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? isOpen : undefined} aria-selected={active}>
      <div
        className={`tree-row${active ? ' active' : ''}`}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
        onMouseEnter={() => onHover(note.id)}
        onMouseLeave={() => onHover(null)}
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
          {hasChildren && <Icon name="chevron" size={13} />}
        </button>
        <button type="button" className="tree-main" onClick={() => onSelect(note.id)}>
          <span className={`tree-icon${isFolder ? ' folder' : ''}`}>
            <Icon name={isFolder ? 'folder' : 'note'} size={15} />
          </span>
          <span className="tree-title">{note.title || t('editor.untitled')}</span>
          {note.isPrivate && <Icon name="lock" size={11} className="mini-lock" />}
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
          <Icon name="plus" size={13} />
        </button>
      </div>
      {hasChildren && isOpen && (
        <ul className="note-tree" role="group">
          {children.map((child) => (
            <TreeRow
              key={child.note.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              expanded={expanded}
              hovered={hovered}
              onHover={onHover}
              onToggle={onToggle}
              onSelect={onSelect}
              onAddChild={onAddChild}
              allNotes={allNotes}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

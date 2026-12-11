import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import type { DemoNote } from '../types';
import { useI18n } from '../i18n';
import { htmlToText, wordCount } from '../lib/noteTree';
import { normalizeTag } from '../lib/tags';
import { formatDate } from '../lib/format';
import { Icon } from './Icon';

interface NoteEditorProps {
  note: DemoNote;
  path: string[];
  allTags: string[];
  onPatch: (patch: Partial<DemoNote>) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onToggleFavorite: () => void;
  onTogglePrivate: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
}

export function NoteEditor({
  note,
  path,
  allTags,
  onPatch,
  onAddTag,
  onRemoveTag,
  onToggleFavorite,
  onTogglePrivate,
  onToggleArchive,
  onDelete,
}: NoteEditorProps) {
  const { t, locale } = useI18n();
  const [tagDraft, setTagDraft] = useState('');
  const noteIdRef = useRef(note.id);
  const listId = `demo-tags-${note.id}`;

  const editor = useEditor({
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: t('editor.contentPlaceholder') }),
    ],
    content: note.content,
    editorProps: {
      attributes: {
        class: 'tiptap',
        'aria-label': t('editor.contentPlaceholder'),
      },
    },
    onUpdate: ({ editor: current }) => {
      onPatch({ content: current.getHTML() });
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (noteIdRef.current !== note.id) {
      noteIdRef.current = note.id;
      editor.commands.setContent(note.content, false);
    }
  }, [editor, note.id, note.content]);

  if (!editor) {
    return <div className="editor-pane panel editor-loading" />;
  }

  const submitTag = () => {
    const tag = normalizeTag(tagDraft);
    if (tag && !note.tags.includes(tag)) onAddTag(tag);
    setTagDraft('');
  };

  const wordTotal = wordCount(htmlToText(note.content));
  const parentPath = path.slice(0, -1).join(' / ');

  return (
    <div className="editor-pane panel">
      <div className="editor-topbar">
        <div className="editor-location">
          <Icon name="note" size={14} />
          <span>{parentPath ? t('editor.parent', { path: parentPath }) : t('views.all')}</span>
          {note.isPrivate && (
            <span className="privacy-pill">
              <Icon name="lock" size={11} />
              {t('privacy.badge')}
            </span>
          )}
          {note.aiGenerated && <span className="ai-pill">{t('ai.generated')}</span>}
        </div>
        <div className="editor-actions">
          <button
            type="button"
            className={`icon-btn${note.favorite ? ' on' : ''}`}
            aria-label={note.favorite ? t('editor.unfavorite') : t('editor.favorite')}
            title={note.favorite ? t('editor.unfavorite') : t('editor.favorite')}
            onClick={onToggleFavorite}
          >
            <Icon name="star" size={16} filled={note.favorite} />
          </button>
          <button
            type="button"
            className={`icon-btn${note.isPrivate ? ' on' : ''}`}
            aria-label={note.isPrivate ? t('editor.public') : t('editor.private')}
            title={note.isPrivate ? t('editor.public') : t('editor.private')}
            onClick={onTogglePrivate}
          >
            <Icon name={note.isPrivate ? 'lock' : 'unlock'} size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={note.status === 'archived' ? t('editor.unarchive') : t('editor.archive')}
            title={note.status === 'archived' ? t('editor.unarchive') : t('editor.archive')}
            onClick={onToggleArchive}
          >
            <Icon name="archive" size={16} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            aria-label={t('editor.delete')}
            title={t('editor.delete')}
            onClick={onDelete}
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
      </div>

      <div className="editor-scroll">
        <input
          className="note-title-input"
          value={note.title}
          placeholder={t('editor.placeholder')}
          aria-label={t('editor.placeholder')}
          onChange={(event) => onPatch({ title: event.target.value })}
        />

        <div className="tag-editor">
          <span className="tag-editor-label">
            <Icon name="tag" size={13} />
            {t('editor.tags')}
          </span>
          {note.tags.map((tag) => (
            <span key={tag} className="tag-chip">
              #{tag}
              <button
                type="button"
                aria-label={t('editor.removeTag', { tag })}
                onClick={() => onRemoveTag(tag)}
              >
                <Icon name="close" size={10} />
              </button>
            </span>
          ))}
          <input
            className="tag-input"
            list={listId}
            value={tagDraft}
            placeholder={t('editor.addTag')}
            aria-label={t('editor.addTag')}
            onChange={(event) => setTagDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitTag();
              }
              if (event.key === 'Escape') setTagDraft('');
            }}
            onBlur={() => {
              if (tagDraft.trim()) submitTag();
            }}
          />
          <datalist id={listId}>
            {allTags.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
        </div>

        <div className="editor-toolbar" role="toolbar" aria-label={t('editor.placeholder')}>
          <ToolbarButton
            label="B"
            active={editor.isActive('bold')}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className="bold"
          />
          <ToolbarButton
            label="I"
            active={editor.isActive('italic')}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className="italic"
          />
          <ToolbarButton
            label="S"
            active={editor.isActive('strike')}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          />
          <span className="toolbar-sep" />
          <ToolbarButton
            label="H2"
            active={editor.isActive('heading', { level: 2 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          />
          <ToolbarButton
            label="•"
            active={editor.isActive('bulletList')}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          />
          <ToolbarButton
            label="1."
            active={editor.isActive('orderedList')}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          />
          <ToolbarButton
            label="☑"
            active={editor.isActive('taskList')}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
          />
          <ToolbarButton
            label="❝"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          />
          <span className="toolbar-sep" />
          <button
            type="button"
            className="toolbar-btn ghost"
            title={t('actions.cancel')}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Icon name="undo" size={14} />
          </button>
        </div>

        <EditorContent editor={editor} />

        <footer className="editor-foot">
          <span>{t('editor.words', { count: wordTotal })}</span>
          <span>{t('editor.created')} {formatDate(note.createdAt, locale)}</span>
          <span>{t('editor.updated')} {formatDate(note.updatedAt, locale, true)}</span>
        </footer>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  onClick,
  className = '',
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`toolbar-btn ${className}${active ? ' active' : ''}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

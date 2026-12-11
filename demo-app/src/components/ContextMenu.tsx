import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { DemoNote } from '../types';

interface ContextMenuProps {
  x: number;
  y: number;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

export function ContextMenu({ x, y, label, onClose, children }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
  }, [x, y]);

  useEffect(() => {
    const dismiss = () => closeRef.current();
    const onMouseDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        dismiss();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('blur', dismiss);
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('blur', dismiss);
    };
  }, []);

  return (
    <div
      ref={ref}
      className="ctx-menu"
      role="menu"
      aria-label={label}
      style={{ left: pos.left, top: pos.top }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>
  );
}

interface NoteContextMenuProps {
  x: number;
  y: number;
  note: DemoNote;
  privateUnlocked: boolean;
  onClose: () => void;
  onCreateChild: (parentId: string) => void;
  onToggleFavorite: (note: DemoNote) => void;
  onToggleArchive: (note: DemoNote) => void;
  onTogglePrivate: (note: DemoNote) => void;
  onUnlockPrivate: () => void;
  onMoveToRoot: (note: DemoNote) => void;
  onDelete: (note: DemoNote) => void;
  onDesktopOnly: () => void;
}

export function NoteContextMenu({
  x,
  y,
  note,
  privateUnlocked,
  onClose,
  onCreateChild,
  onToggleFavorite,
  onToggleArchive,
  onTogglePrivate,
  onUnlockPrivate,
  onMoveToRoot,
  onDelete,
  onDesktopOnly,
}: NoteContextMenuProps) {
  const { t } = useI18n();
  const isArchived = note.status === 'archived';

  return (
    <ContextMenu x={x} y={y} label={t('ctx.menuLabel')} onClose={onClose}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCreateChild(note.id);
          onClose();
        }}
      >
        {t('ctx.createChild')}
      </button>
      {!isArchived && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onDesktopOnly();
            onClose();
          }}
        >
          {t('ctx.floating')}
        </button>
      )}
      {!note.isPrivate && !isArchived && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onDesktopOnly();
            onClose();
          }}
        >
          {t('ctx.embedDesktop')}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.exportSubtree')}
      </button>
      <div className="ctx-menu-sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleFavorite(note);
          onClose();
        }}
      >
        {note.favorite ? t('ctx.unfavorite') : t('ctx.favorite')}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleArchive(note);
          onClose();
        }}
      >
        {isArchived ? t('ctx.unarchive') : t('ctx.archive')}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          if (note.isPrivate && !privateUnlocked) {
            onUnlockPrivate();
          } else {
            onTogglePrivate(note);
          }
          onClose();
        }}
      >
        {note.isPrivate
          ? privateUnlocked
            ? t('ctx.unprotect')
            : t('ctx.unlockProtected')
          : t('ctx.protect')}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.hidePreview')}
      </button>
      <div className="ctx-menu-sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.moveNote')}
      </button>
      {note.parentId !== null && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onMoveToRoot(note);
            onClose();
          }}
        >
          {t('ctx.moveToRoot')}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.revealInExplorer')}
      </button>
      <div className="ctx-menu-sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        className="danger"
        onClick={() => {
          onDelete(note);
          onClose();
        }}
      >
        {t('ctx.delete')}
      </button>
    </ContextMenu>
  );
}

interface TagContextMenuProps {
  x: number;
  y: number;
  onClose: () => void;
  onDesktopOnly: () => void;
}

export function TagContextMenu({ x, y, onClose, onDesktopOnly }: TagContextMenuProps) {
  const { t } = useI18n();
  return (
    <ContextMenu x={x} y={y} label={t('ctx.tagMenuLabel')} onClose={onClose}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.tagRename')}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.tagMerge')}
      </button>
      <button
        type="button"
        role="menuitem"
        className="danger"
        onClick={() => {
          onDesktopOnly();
          onClose();
        }}
      >
        {t('ctx.tagDelete')}
      </button>
    </ContextMenu>
  );
}

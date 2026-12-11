import type { DemoView, TagNode } from '../types';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

interface SidebarProps {
  view: DemoView;
  counts: Record<DemoView, number>;
  tags: TagNode[];
  activeTag: string | null;
  privateUnlocked: boolean;
  privateCount: number;
  onViewChange: (view: DemoView) => void;
  onTagChange: (tag: string | null) => void;
  onTogglePrivate: () => void;
  onNewNote: () => void;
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
  tags,
  activeTag,
  privateUnlocked,
  privateCount,
  onViewChange,
  onTagChange,
  onTogglePrivate,
  onNewNote,
}: SidebarProps) {
  const { t } = useI18n();

  return (
    <aside className="sidebar" aria-label={t('sidebar.views')}>
      <button className="new-note-btn" type="button" onClick={onNewNote}>
        <Icon name="plus" size={17} />
        {t('sidebar.newNote')}
      </button>

      <div className="sidebar-section">
        <p className="sidebar-heading">{t('sidebar.views')}</p>
        <nav className="view-list">
          {views.map((item) => {
            const locked = item.id === 'private' && !privateUnlocked;
            return (
              <button
                key={item.id}
                type="button"
                className={`view-item${view === item.id ? ' active' : ''}${locked ? ' locked' : ''}`}
                aria-current={view === item.id ? 'page' : undefined}
                onClick={() => onViewChange(item.id)}
              >
                <Icon name={item.icon} size={16} filled={item.id === 'favorites'} />
                <span>{t(`views.${item.id}` as const)}</span>
                <span className="view-count">{locked ? '••' : counts[item.id]}</span>
              </button>
            );
          })}
        </nav>
      </div>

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
          <TagTree nodes={tags} activeTag={activeTag} onSelect={onTagChange} depth={0} />
        )}
      </div>

      <div className={`privacy-card${privateUnlocked ? ' unlocked' : ''}`}>
        <div className="privacy-card-head">
          <span className="privacy-icon">
            <Icon name={privateUnlocked ? 'unlock' : 'lock'} size={17} />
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
        {privateCount > 0 && (
          <p className="privacy-card-count">{t('privacy.hidden', { count: privateCount })}</p>
        )}
        <button type="button" className="privacy-toggle" onClick={onTogglePrivate}>
          <Icon name={privateUnlocked ? 'lock' : 'unlock'} size={15} />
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
  onSelect,
  depth,
}: {
  nodes: TagNode[];
  activeTag: string | null;
  onSelect: (tag: string | null) => void;
  depth: number;
}) {
  return (
    <ul className="tag-tree" role="tree">
      {nodes.map((node) => (
        <li key={node.path} role="treeitem" aria-selected={activeTag === node.path}>
          <button
            type="button"
            className={`tag-row${activeTag === node.path ? ' active' : ''}`}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            onClick={() => onSelect(activeTag === node.path ? null : node.path)}
            title={node.path}
          >
            <Icon name="tag" size={13} />
            <span className="tag-name">{node.label}</span>
            <span className="tag-count">{node.count}</span>
          </button>
          {node.children.length > 0 && (
            <TagTree nodes={node.children} activeTag={activeTag} onSelect={onSelect} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

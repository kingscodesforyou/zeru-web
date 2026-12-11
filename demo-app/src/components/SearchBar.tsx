import { useState } from 'react';
import type { ParsedSearch } from '../types';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

interface SearchBarProps {
  value: string;
  parsed: ParsedSearch | null;
  privateBlocked: boolean;
  onChange: (value: string) => void;
}

export function SearchBar({ value, parsed, privateBlocked, onChange }: SearchBarProps) {
  const { t, locale } = useI18n();
  const [helpOpen, setHelpOpen] = useState(false);

  const removeChip = (raw: string) => {
    const index = value.indexOf(raw);
    if (index < 0) return;
    onChange((value.slice(0, index) + value.slice(index + raw.length)).replace(/\s+/g, ' ').trim());
  };

  const sample = locale === 'en'
    ? { tag: 'Work/Meetings', path: 'Projects', phrase: 'design review', exclude: 'draft' }
    : { tag: '工作/会议', path: '项目', phrase: '需求评审', exclude: '草稿' };

  const helpItems: { syntax: string; text: string }[] = [
    { syntax: `tag:${sample.tag}`, text: t('search.helpTag') },
    { syntax: 'title:review', text: t('search.helpTitleField') },
    { syntax: 'content:note', text: t('search.helpContent') },
    { syntax: `path:${sample.path}`, text: t('search.helpPath') },
    { syntax: `"${sample.phrase}"`, text: t('search.helpPhrase') },
    { syntax: `-${sample.exclude}`, text: t('search.helpExclude') },
    { syntax: 'is:fav', text: t('search.helpFav') },
    { syntax: 'is:todo', text: t('search.helpTodo') },
    { syntax: 'is:private', text: t('search.helpPrivate') },
    { syntax: 'updated:7d', text: t('search.helpUpdated') },
    { syntax: 'sort:updated', text: t('search.helpSort') },
  ];

  return (
    <div className="search-wrap">
      <div className="search-box">
        <Icon name="search" size={17} className="search-icon" />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onChange('');
          }}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
          spellCheck={false}
        />
        {value && (
          <button
            type="button"
            className="search-clear"
            aria-label={t('search.clear')}
            title={t('search.clear')}
            onClick={() => onChange('')}
          >
            <Icon name="close" size={13} />
          </button>
        )}
        <button
          type="button"
          className={`search-help-btn${helpOpen ? ' on' : ''}`}
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((open) => !open)}
        >
          {t('search.syntax')}
        </button>
      </div>

      {helpOpen && (
        <div className="syntax-panel" role="dialog" aria-label={t('search.helpTitle')}>
          <div className="syntax-head">
            <strong>{t('search.helpTitle')}</strong>
            <button type="button" className="icon-btn" onClick={() => setHelpOpen(false)} aria-label={t('actions.close')}>
              <Icon name="close" size={13} />
            </button>
          </div>
          <ul>
            {helpItems.map((item) => (
              <li key={item.syntax}>
                <code>{item.syntax}</code>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {parsed && (parsed.chips.length > 0 || parsed.warnings.length > 0 || privateBlocked) && (
        <div className="search-feedback">
          {parsed.chips.map((chip) => (
            <button
              key={`${chip.kind}-${chip.raw}`}
              type="button"
              className={`search-chip ${chip.kind}`}
              title={chip.raw}
              onClick={() => removeChip(chip.raw)}
            >
              {chip.label}
              <Icon name="close" size={10} />
            </button>
          ))}
          {parsed.warnings.map((warning, index) => (
            <span key={`${warning}-${index}`} className="search-warning">
              {warning}
            </span>
          ))}
          {privateBlocked && (
            <span className="search-warning">
              <Icon name="lock" size={11} />
              {t('search.warnPrivate')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

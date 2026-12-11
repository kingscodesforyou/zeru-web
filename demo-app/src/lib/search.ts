import { translate } from '../i18n';
import type {
  DemoLocale,
  DemoNote,
  DemoView,
  HighlightPart,
  ParsedSearch,
  SearchChip,
  SearchFilters,
  SearchFlag,
  SearchOptions,
  SearchResult,
} from '../types';
import { htmlToText } from './noteTree';
import { tagMatches } from './tags';

const FLAG_ALIASES: Record<string, SearchFlag> = {
  fav: 'fav',
  favorite: 'fav',
  favourite: 'fav',
  star: 'fav',
  todo: 'todo',
  task: 'todo',
  pending: 'todo',
  private: 'private',
  protected: 'private',
  secret: 'private',
  archived: 'archived',
  archive: 'archived',
  trash: 'trash',
  trashed: 'trash',
  untagged: 'untagged',
  notag: 'untagged',
};

const SORT_ALIASES: Record<string, 'updated' | 'created' | 'relevance'> = {
  updated: 'updated',
  created: 'created',
  relevance: 'relevance',
  score: 'relevance',
};

function tokenize(input: string): string[] {
  const out: string[] = [];
  let buffer = '';
  let inQuote = false;
  for (const char of input) {
    if (char === '"') {
      inQuote = !inQuote;
      buffer += char;
      continue;
    }
    if (!inQuote && /\s/.test(char)) {
      if (buffer) {
        out.push(buffer);
        buffer = '';
      }
      continue;
    }
    buffer += char;
  }
  if (buffer) out.push(buffer);
  return out;
}

function unquote(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).trim();
  }
  return value.trim();
}

function warnUnknown(token: string, locale: DemoLocale): string {
  return translate(locale, 'search.warnUnknown', { token });
}

function makeChip(
  locale: DemoLocale,
  raw: string,
  kind: SearchChip['kind'],
  key: 'search.chipTag' | 'search.chipField' | 'search.chipFlag' | 'search.chipTime' | 'search.chipSort' | 'search.chipPhrase' | 'search.chipExclude',
  value: string,
): SearchChip {
  return { raw, kind, label: `${translate(locale, key)} · ${value}` };
}

export function parseSearch(input: string, locale: DemoLocale): ParsedSearch {
  const filters: SearchFilters = { flags: [], exclude: [] };
  const chips: SearchChip[] = [];
  const warnings: string[] = [];
  const highlightTerms: string[] = [];
  const keywords: string[] = [];
  const seenFlags = new Set<SearchFlag>();

  const addFlag = (flag: SearchFlag, token: string) => {
    if (!seenFlags.has(flag)) {
      seenFlags.add(flag);
      filters.flags.push(flag);
    }
    chips.push(makeChip(locale, token, 'flag', 'search.chipFlag', token));
  };

  for (const token of tokenize(input)) {
    if (!token) continue;

    if (token.startsWith('-') && token.length > 1) {
      const value = unquote(token.slice(1));
      if (!value) continue;
      filters.exclude.push(value.toLowerCase());
      chips.push(makeChip(locale, token, 'exclude', 'search.chipExclude', value));
      continue;
    }

    if (token.startsWith('"') && token.endsWith('"')) {
      const phrase = unquote(token);
      if (phrase) {
        keywords.push(`"${phrase}"`);
        highlightTerms.push(phrase);
        chips.push(makeChip(locale, token, 'phrase', 'search.chipPhrase', phrase));
      }
      continue;
    }

    const fieldMatch = /^([a-zA-Z]+):(.*)$/s.exec(token);
    if (!fieldMatch) {
      keywords.push(unquote(token));
      continue;
    }

    const [, fieldRaw, rawValue] = fieldMatch;
    const field = fieldRaw.toLowerCase();
    const value = unquote(rawValue);
    if (!value) {
      warnings.push(translate(locale, 'search.warnMissing', { token }));
      continue;
    }

    if (field === 'tag') {
      filters.tag = value;
      chips.push(makeChip(locale, token, 'tag', 'search.chipTag', value));
      highlightTerms.push(value.split('/').pop() ?? value);
    } else if (field === 'title' || field === 'content' || field === 'path') {
      filters[field] = value;
      chips.push(makeChip(locale, token, 'field', 'search.chipField', `${field}: ${value}`));
      highlightTerms.push(value);
    } else if (field === 'is') {
      const flag = FLAG_ALIASES[value.toLowerCase()];
      if (flag) {
        addFlag(flag, token);
      } else {
        warnings.push(warnUnknown(token, locale));
        keywords.push(token);
      }
    } else if (field === 'updated' || field === 'created') {
      const relative = /^(\d+)d$/i.exec(value);
      const absolute = /^>(\d{4}-\d{2}-\d{2})$/.exec(value);
      if (relative) {
        const days = Number(relative[1]);
        if (field === 'updated') filters.updatedWithinDays = days;
        else filters.createdWithinDays = days;
        chips.push(makeChip(locale, token, 'time', 'search.chipTime', value));
        continue;
      }
      if (absolute) {
        const iso = new Date(`${absolute[1]}T00:00:00`).toISOString();
        if (field === 'updated') filters.updatedAfter = iso;
        else filters.createdAfter = iso;
        chips.push(makeChip(locale, token, 'time', 'search.chipTime', value));
        continue;
      }
      warnings.push(warnUnknown(token, locale));
      keywords.push(token);
    } else if (field === 'sort') {
      const sort = SORT_ALIASES[value.toLowerCase()];
      if (sort) {
        filters.sort = sort;
        chips.push(makeChip(locale, token, 'sort', 'search.chipSort', value));
      } else {
        warnings.push(warnUnknown(token, locale));
        keywords.push(token);
      }
    } else {
      warnings.push(warnUnknown(token, locale));
      keywords.push(token);
    }
  }

  const keyword = keywords.join(' ').trim();
  if (keyword) {
    const plain = keyword.replace(/^"|"$/g, '');
    if (plain && !highlightTerms.includes(plain)) highlightTerms.push(plain);
  }

  return {
    keyword,
    filters,
    chips,
    warnings,
    highlightTerms: [...new Set(highlightTerms)].filter(Boolean),
  };
}

export function hasSearchCriteria(parsed: ParsedSearch): boolean {
  return Boolean(
    parsed.keyword ||
      parsed.filters.tag ||
      parsed.filters.title ||
      parsed.filters.content ||
      parsed.filters.path ||
      parsed.filters.flags.length ||
      parsed.filters.updatedWithinDays ||
      parsed.filters.updatedAfter ||
      parsed.filters.createdWithinDays ||
      parsed.filters.createdAfter,
  );
}

function matchesKeyword(note: DemoNote, keyword: string): boolean {
  if (!keyword) return true;
  const text = `${note.title}\n${htmlToText(note.content)}\n${note.tags.join(' ')}`.toLowerCase();
  const terms = keyword
    .replace(/"/g, '')
    .split(/\s+/)
    .filter(Boolean);
  return terms.every((term) => text.includes(term.toLowerCase()));
}

function matchesScope(note: DemoNote, filters: SearchFilters, view: DemoView): boolean {
  if (filters.flags.includes('private')) return note.status === 'active' && note.isPrivate;
  if (filters.flags.includes('archived')) return note.status === 'archived';
  if (filters.flags.includes('trash')) return note.status === 'trashed';
  if (view === 'favorites') return note.status === 'active' && note.favorite;
  if (view === 'archived') return note.status === 'archived';
  if (view === 'private') return note.status === 'active' && note.isPrivate;
  return note.status === 'active';
}

function relevance(note: DemoNote, keyword: string): number {
  if (!keyword) return 0;
  const terms = keyword.replace(/"/g, '').toLowerCase().split(/\s+/).filter(Boolean);
  const title = note.title.toLowerCase();
  const tags = note.tags.join(' ').toLowerCase();
  const content = htmlToText(note.content).toLowerCase();
  return terms.reduce((score, term) => {
    let next = score;
    if (title.includes(term)) next += 4;
    if (tags.includes(term)) next += 2;
    if (content.includes(term)) next += 1;
    return next;
  }, 0);
}

export function runSearch(
  notes: DemoNote[],
  parsed: ParsedSearch,
  options: SearchOptions & { view?: DemoView; tag?: string },
): SearchResult {
  const view = options.view ?? 'all';
  const includeLockedPrivate = Boolean(options.includeLockedPrivate);
  const wantsPrivate = parsed.filters.flags.includes('private') || view === 'private';
  const privateBlocked = wantsPrivate && !options.privateUnlocked && !includeLockedPrivate;

  let candidates = notes.filter((note) => matchesScope(note, parsed.filters, view));
  if (!options.privateUnlocked && !includeLockedPrivate) {
    candidates = candidates.filter((note) => !note.isPrivate);
  }
  if (privateBlocked) return { notes: [], privateBlocked };

  if (options.tag) {
    candidates = candidates.filter((note) => note.tags.some((tag) => tagMatches(tag, options.tag as string)));
  }
  if (parsed.filters.tag) {
    const filterTag = parsed.filters.tag;
    candidates = candidates.filter((note) => note.tags.some((tag) => tagMatches(tag, filterTag)));
  }
  if (parsed.filters.title) {
    const value = parsed.filters.title.toLowerCase();
    candidates = candidates.filter((note) => note.title.toLowerCase().includes(value));
  }
  if (parsed.filters.content) {
    const value = parsed.filters.content.toLowerCase();
    candidates = candidates.filter((note) => htmlToText(note.content).toLowerCase().includes(value));
  }
  if (parsed.filters.path) {
    const value = parsed.filters.path.toLowerCase();
    candidates = candidates.filter((note) => notePathText(notes, note).includes(value));
  }
  if (parsed.filters.flags.includes('fav')) {
    candidates = candidates.filter((note) => note.favorite);
  }
  if (parsed.filters.flags.includes('todo')) {
    candidates = candidates.filter((note) => /data-checked="false"/i.test(note.content));
  }
  if (parsed.filters.flags.includes('untagged')) {
    candidates = candidates.filter((note) => note.tags.length === 0);
  }
  if (parsed.filters.updatedWithinDays) {
    const cutoff = Date.now() - parsed.filters.updatedWithinDays * 86400_000;
    candidates = candidates.filter((note) => new Date(note.updatedAt).getTime() >= cutoff);
  }
  if (parsed.filters.updatedAfter) {
    const after = new Date(parsed.filters.updatedAfter).getTime();
    candidates = candidates.filter((note) => new Date(note.updatedAt).getTime() >= after);
  }
  if (parsed.filters.createdWithinDays) {
    const cutoff = Date.now() - parsed.filters.createdWithinDays * 86400_000;
    candidates = candidates.filter((note) => new Date(note.createdAt).getTime() >= cutoff);
  }
  if (parsed.filters.createdAfter) {
    const after = new Date(parsed.filters.createdAfter).getTime();
    candidates = candidates.filter((note) => new Date(note.createdAt).getTime() >= after);
  }

  const excludes = parsed.filters.exclude;
  if (excludes.length) {
    candidates = candidates.filter((note) => {
      const text = `${note.title}\n${htmlToText(note.content)}\n${note.tags.join(' ')}`.toLowerCase();
      return excludes.every((term) => !text.includes(term));
    });
  }

  if (parsed.keyword) {
    candidates = candidates.filter((note) => matchesKeyword(note, parsed.keyword));
  }

  const sort = parsed.filters.sort;
  candidates = [...candidates].sort((a, b) => {
    if (sort === 'created') return b.createdAt.localeCompare(a.createdAt);
    if (sort === 'relevance') {
      return relevance(b, parsed.keyword) - relevance(a, parsed.keyword) || b.updatedAt.localeCompare(a.updatedAt);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return { notes: candidates, privateBlocked };
}

export function notePathText(notes: DemoNote[], note: DemoNote): string {
  const byId = new Map(notes.map((item) => [item.id, item]));
  const parts: string[] = [];
  let current: DemoNote | undefined = note;
  let guard = 0;
  while (current && guard < 20) {
    parts.unshift(current.title);
    current = current.parentId ? byId.get(current.parentId) : undefined;
    guard += 1;
  }
  return parts.join('/').toLowerCase();
}

export function splitHighlight(text: string, terms: string[]): HighlightPart[] {
  const clean = terms.map((term) => term.trim()).filter(Boolean);
  if (!clean.length || !text) return [{ text, match: false }];
  const escaped = clean
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const regex = new RegExp(`(${escaped})`, 'gi');
  return text
    .split(regex)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: clean.some((term) => term.toLowerCase() === part.toLowerCase()) }));
}

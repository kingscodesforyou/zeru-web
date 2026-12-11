export type DemoLocale = 'zh-CN' | 'en';

export type DemoLayout = 'split' | 'timeline' | 'calendar';

export type DemoView = 'all' | 'favorites' | 'archived' | 'private';

export type NoteStatus = 'active' | 'archived' | 'trashed';

export interface DemoNote {
  id: string;
  parentId: string | null;
  title: string;
  /** Tiptap HTML. */
  content: string;
  tags: string[];
  favorite: boolean;
  isPrivate: boolean;
  status: NoteStatus;
  createdAt: string;
  updatedAt: string;
  /** Marks notes created by the simulated AI in this session. */
  aiGenerated?: boolean;
}

export interface NoteTreeNode {
  note: DemoNote;
  children: NoteTreeNode[];
}

export interface TagNode {
  /** Full tag path, e.g. 工作/项目/官网. */
  path: string;
  label: string;
  count: number;
  children: TagNode[];
}

export type SearchFlag =
  | 'fav'
  | 'todo'
  | 'private'
  | 'archived'
  | 'trash'
  | 'untagged';

export interface SearchFilters {
  tag?: string;
  title?: string;
  content?: string;
  path?: string;
  flags: SearchFlag[];
  updatedWithinDays?: number;
  updatedAfter?: string;
  createdWithinDays?: number;
  createdAfter?: string;
  sort?: 'updated' | 'created' | 'relevance';
  exclude: string[];
}

export type SearchChipKind = 'tag' | 'field' | 'flag' | 'time' | 'sort' | 'phrase' | 'exclude';

export interface SearchChip {
  raw: string;
  label: string;
  kind: SearchChipKind;
}

export interface ParsedSearch {
  keyword: string;
  filters: SearchFilters;
  chips: SearchChip[];
  warnings: string[];
  highlightTerms: string[];
}

export interface SearchOptions {
  privateUnlocked: boolean;
  includeLockedPrivate?: boolean;
}

export interface SearchResult {
  notes: DemoNote[];
  privateBlocked: boolean;
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

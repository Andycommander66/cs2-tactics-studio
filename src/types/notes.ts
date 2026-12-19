import type { MapId } from './map';

export type NoteSource = 'server' | 'builtin' | 'local';
export type NoteMapFilter = MapId | 'general';

export interface TacticalNoteMeta {
  slug: string;
  title: string;
  map: NoteMapFilter;
  summary: string;
  tags: string[];
  updatedAt: string;
  source: NoteSource;
  hidden?: boolean;
  url?: string;
}

export interface TacticalNoteDoc extends TacticalNoteMeta {
  content: string;
}

export interface PendingNoteInsert {
  markdown: string;
  titleHint?: string;
  map?: NoteMapFilter;
  customStrat?: unknown;
}

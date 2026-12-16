declare module 'node:fs' {
  export interface DirentLike {
    name: string;
    isDirectory(): boolean;
  }
  export function readdirSync(path: string): string[];
  export function readdirSync(path: string, options: { withFileTypes: true }): DirentLike[];
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

declare module 'node:path' {
  export const sep: string;
  export function resolve(...paths: string[]): string;
  export function join(...paths: string[]): string;
}

declare module 'node:zlib' {
  export function gunzipSync(buf: Uint8Array): { toString(enc: string): string };
}

declare module 'pngjs' {
  export const PNG: {
    sync: {
      read(buf: Uint8Array): { width: number; height: number; data: Uint8Array };
    };
  };
}

declare module '../../server/notes-sync-server.mjs' {
  export function validateSlug(slug: string): boolean;
  export function validateStratId(id: string): boolean;
  export function upsertNavEntry(ymlText: string, slug: string, title: string): string;
  export function removeNavEntry(ymlText: string, slug: string): string;
}

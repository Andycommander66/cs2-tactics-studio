export function validateSlug(slug: string): boolean;
export function validateStratId(id: string): boolean;
export function validateImageName(name: string): boolean;
export function parseImageDataUrl(dataUrl: string): { ext: string; buffer: Uint8Array } | null;
export function parseFrontmatterMeta(
  raw: string,
  fallbackSlug?: string
): { title: string; map: string; tags: string[]; summary: string; hidden: boolean };
export function setFrontmatterHidden(raw: string, hidden: boolean): string;
export function upsertNavEntry(ymlText: string, slug: string, title: string): string;
export function removeNavEntry(ymlText: string, slug: string): string;
export function createNotesSyncServer(config?: {
  mkdocsRoot?: string;
  docsDir?: string;
  mkdocsYml?: string;
  mkdocsBin?: string;
  token?: string;
  skipBuild?: boolean;
}): {
  listen: (...args: unknown[]) => unknown;
  close: (cb?: (err?: Error) => void) => unknown;
  address: () => { port: number } | string | null;
};

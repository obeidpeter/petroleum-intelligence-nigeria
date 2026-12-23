/** One file the worker serves. The build generates these from the client, data/ and public/. */
export interface StaticFile {
  /** The Content-Type header. */
  type: string;
  /** SHA-256 of the content, for conditional requests. */
  hash: string;
  body: string | Uint8Array<ArrayBuffer>;
  /** Set by the build when the path contains a hash of the content, so it can never change. */
  hashedPath?: true;
}

/** Files by URL path. The home page is "/". */
export type StaticFiles = Record<string, StaticFile>;

/** The page for an address that does not exist. It has no address of its own. */
export const notFoundPage = '/404.html';

export function fileAt(files: StaticFiles, path: string): StaticFile | undefined {
  if (path === notFoundPage) return undefined;
  return files[path === '/index.html' ? '/' : path];
}

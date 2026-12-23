/** One file the worker serves. The build generates these from the client and public/. */
export interface StaticFile {
  /** The Content-Type header. */
  type: string;
  /** SHA-256 of the content, for conditional requests. */
  hash: string;
  body: string | Uint8Array<ArrayBuffer>;
}

/** Files by URL path. The home page is "/". */
export type StaticFiles = Record<string, StaticFile>;

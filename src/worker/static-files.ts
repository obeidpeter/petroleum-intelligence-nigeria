/** One file the worker serves. The build makes them from the browser code, data/ and public/. */
export interface StaticFile {
  /** The Content-Type header. */
  type: string;
  /** SHA-256 of the content, for conditional requests. */
  hash: string;
  /** The size of the content in bytes. */
  size: number;
  body: string | Uint8Array<ArrayBuffer>;
  /** Set when body is base64-encoded raw DEFLATE of the original bytes. */
  deflated?: true;
  /** Set by the build when the path contains a hash of the content, so it can never change. */
  hashedPath?: true;
}

/** Files by URL path. Pages are not among them: the worker writes those. */
export type StaticFiles = Record<string, StaticFile>;

import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

export const contentTypes: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=UTF-8',
  '.csv': 'text/csv; charset=UTF-8',
  '.geojson': 'application/geo+json; charset=UTF-8',
  '.html': 'text/html; charset=UTF-8',
  '.ico': 'image/x-icon',
  '.ics': 'text/calendar; charset=UTF-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=UTF-8',
  '.txt': 'text/plain; charset=UTF-8',
  '.webmanifest': 'application/manifest+json; charset=UTF-8',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=UTF-8',
};

interface AddOptions {
  /** A file name with the extension that sets the type, for a path that has none. */
  name?: string;
  /** True when the path contains a hash of the content. Browsers then keep the file for a year. */
  hashedPath?: boolean;
}

/** The files the worker will serve, by URL path. */
export class FileCollection {
  readonly #files = new Map<string, { type: string; content: Buffer; hashedPath: boolean }>();

  add(path: string, content: Buffer, { name = path, hashedPath = false }: AddOptions = {}): void {
    const type = contentTypes[extname(name)];
    if (!type)
      throw new Error(`${name}: no content type is set for this extension in ${import.meta.url}`);
    if (this.#files.has(path)) throw new Error(`Two files would be served at ${path}`);
    this.#files.set(path, { type, content, hashedPath });
  }

  /** Adds every file under a folder at the same path on the site. The folder may be absent. */
  async addFolder(folder: string): Promise<void> {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      },
    );
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      const path = file.slice(folder.length).split(sep).join('/');
      this.add(path.startsWith('/') ? path : `/${path}`, await readFile(file));
    }
  }

  /** A module whose default export is the worker's StaticFiles. */
  toModule(): string {
    const entries = [...this.#files].map(([path, { type, content, hashedPath }]) => {
      const hash = createHash('sha256').update(content).digest('hex');
      // Text is stored as it is. Anything else is decoded once, when the worker starts.
      const body = type.includes('charset=')
        ? JSON.stringify(content.toString('utf8'))
        : `bytes("${content.toString('base64')}")`;
      const flag = hashedPath ? ', hashedPath: true' : '';
      return `${JSON.stringify(path)}: { type: ${JSON.stringify(type)}, hash: "${hash}", size: ${content.length}, body: ${body}${flag} }`;
    });
    return [
      'const bytes = (base64) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));',
      `export default {\n${entries.join(',\n')}\n};`,
    ].join('\n');
  }
}

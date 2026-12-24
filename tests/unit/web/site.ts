// Opens addresses of the site in Node, through the worker, with the real pages and the real data on
// a fixed day. The tests of a page start with
//
//   const { open, data } = await openSite();
//   const page = await open('/glossary?q=gas');
//   page.text('h1');  page.all('tbody tr');  page.one('main a[href="/sources"]');
import assert from 'node:assert/strict';
import { extname, join } from 'node:path';
import { selectAll } from 'css-select';
import type { Document, Element, ParentNode } from 'domhandler';
import { textContent } from 'domutils';
import { parse } from 'parse5';
import { adapter } from 'parse5-htmlparser2-tree-adapter';
import { importModule, root } from '../../../scripts/lib/bundle.ts';
import { contentTypes } from '../../../scripts/lib/static-files.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import type { ClientFiles } from '../../../src/shared/rendering.ts';
import type { SiteData } from '../../../src/shared/types.ts';
import type { StaticFiles } from '../../../src/worker/static-files.ts';
import { createWorker } from '../../../src/worker/router.ts';

export type { Element };
export const origin = 'https://site.example';

/** Names of the shape and the length that the build gives them. */
const client: ClientFiles = {
  firstPaint: '/assets/first-paint-ABCD2345.js',
  styles: '/assets/styles-ABCD2345.css',
  pageStyles: { about: '/assets/about-ABCD2345.css' },
  main: ['/assets/app-ABCD2345.js'],
  islands: {},
};

export interface SiteOptions {
  /** Other records than the ones in data/. */
  data?: SiteData;
  /** The records behind the files at /data/v1/, when the build would refuse to publish `data`. */
  published?: SiteData;
  /** The day in Lagos. Without it, the day on which the data was last checked. */
  today?: string;
  /** A folder with more pages. */
  extraPages?: string;
}

export async function openSite({ data, published, today, extraPages }: SiteOptions = {}) {
  const files = await loadData(join(root, 'data'));
  const records = freeze(data ?? siteData(files));
  const day = today ?? records.site.checkedOn;
  const pages = await importModule<typeof import('../../fixtures/web-parts.ts')>(
    'tests/fixtures/web-parts.ts',
    extraPages,
  );
  const { fetch } = createWorker({
    data: records,
    files: (await publishedFiles(published ?? records)) satisfies StaticFiles,
    version: 'test',
    pages,
    client,
    now: () => new Date(`${day}T11:00:00Z`),
  });
  return {
    data: records,
    today: day,
    pages,
    /** The answer to a request, as it is. */
    fetch: (path: string, init?: RequestInit) => fetch(new Request(origin + path, init)),
    /** Opens a page that has to exist. */
    async open(path: string, init?: RequestInit): Promise<Page> {
      const response = await fetch(new Request(origin + path, init));
      assert.equal(response.status, 200, `${path} gives HTTP ${response.status}`);
      return new Page(await response.text());
    },
  };
}

export type Site = Awaited<ReturnType<typeof openSite>>;

/** Makes a page fail that changes the records, because the pages after it would show the change. */
function freeze<Value>(value: Value): Value {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

/** The files at /data/v1/, which pages link to and islands fetch. */
async function publishedFiles(data: SiteData): Promise<StaticFiles> {
  const { publishFiles } = await importModule<
    typeof import('../../../src/data/publish/publish.ts')
  >('src/data/publish/publish.ts');
  return Object.fromEntries(
    [...publishFiles(data)].map(([path, body]) => [
      path,
      {
        type: contentTypes[extname(path)] ?? '',
        hash: path,
        size: Buffer.byteLength(body),
        body,
      },
    ]),
  );
}

/** A page as a browser reads it, whatever is wrong with its HTML. */
export class Page {
  readonly html: string;
  readonly document: Document;
  constructor(html: string) {
    this.html = html;
    this.document = parse(html, { treeAdapter: adapter, sourceCodeLocationInfo: true }) as Document;
  }

  /** Every element that a CSS selector finds, inside another one if that is given. */
  all(selector: string, within: ParentNode = this.document): Element[] {
    return selectAll<ParentNode | Element, Element>(selector, within);
  }

  /** The only element that a CSS selector finds. */
  one(selector: string, within?: ParentNode): Element {
    const found = this.all(selector, within);
    assert.equal(found.length, 1, `${selector} finds ${found.length} elements`);
    return found[0] as Element;
  }

  /**
   * Fails with the text of what a CSS selector finds. Comparing the elements themselves with an
   * empty list would write out the whole page around them, and use up the memory with that.
   */
  none(selector: string, about = selector, within?: ParentNode): void {
    const found = this.all(selector, within).map(textOf);
    assert.deepEqual(found, [], `${about} (${found.length} found)`);
  }

  /** The text of the only element that a CSS selector finds, or of the element given. */
  text(place: string | Element): string {
    return textOf(typeof place === 'string' ? this.one(place) : place);
  }
}

/** The text of an element, with every run of spaces and line breaks as one space. */
export const textOf = (element: ParentNode | Element): string =>
  textContent(element).replace(/\s+/g, ' ').trim();

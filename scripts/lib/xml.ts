// Reads the plain XML that office programs write. It knows no document types and no own entities.

export interface XmlElement {
  /** Without the prefix: "row" for "x:row". */
  name: string;
  attributes: Map<string, string>;
  children: XmlElement[];
  /** The text directly inside the element. */
  text: string;
}

const token =
  /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[(?<raw>[^]*?)\]\]>|<(?<close>\/?)(?<name>[\w:.-]+)(?<attributes>(?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(?<empty>\/?)>|(?<text>[^<]+)/y;
const attribute = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

const entities: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi,
    (all, hex?: string, number?: string, name = '') =>
      hex || number
        ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(number))
        : (entities[name] ?? all),
  );
const localName = (name: string) => name.slice(name.indexOf(':') + 1);

/** Returns the outermost element. Throws when the text is not well-formed. */
export function parseXml(source: string): XmlElement {
  const document: XmlElement = { name: '', attributes: new Map(), children: [], text: '' };
  const open = [document];
  const fail = (at: number) => new Error(`is not well-formed XML at character ${at}`);
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  token.lastIndex = 0;
  for (let at = 0; at < text.length; at = token.lastIndex) {
    token.lastIndex = at;
    const groups = token.exec(text)?.groups;
    const parent = open.at(-1);
    if (!groups || !parent) throw fail(at);
    if (groups['text'] !== undefined) parent.text += decode(groups['text']);
    else if (groups['raw'] !== undefined) parent.text += groups['raw'];
    else if (groups['name'] !== undefined) {
      const name = localName(groups['name']);
      if (groups['close']) {
        if (open.length === 1 || parent.name !== name) throw fail(at);
        open.pop();
        continue;
      }
      const attributes = new Map(
        [...(groups['attributes'] ?? '').matchAll(attribute)].map(([, key = '', a, b]) => [
          localName(key),
          decode(a ?? b ?? ''),
        ]),
      );
      const element = { name, attributes, children: [], text: '' };
      parent.children.push(element);
      if (!groups['empty']) open.push(element);
    }
  }
  const [root] = document.children;
  if (!root || open.length !== 1) throw fail(text.length);
  return root;
}

export const childrenOf = (element: XmlElement | undefined, name: string): XmlElement[] =>
  element?.children.filter((child) => child.name === name) ?? [];

export const childOf = (element: XmlElement | undefined, name: string): XmlElement | undefined =>
  element?.children.find((child) => child.name === name);

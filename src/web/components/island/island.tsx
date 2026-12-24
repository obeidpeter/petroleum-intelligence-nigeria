import { createContext, type ComponentProps, type ComponentType } from 'preact';
import { useContext } from 'preact/hooks';
import islands from '../../islands.gen.ts';

export type Islands = typeof islands;

/** The scripts of each island, by its name. The build lists them; renderPage() passes them on. */
export const IslandScripts = createContext<Readonly<Record<string, readonly string[]>>>({});

interface Props<Name extends keyof Islands> {
  /** The folder and the part: "explore/explorer" for pages/explore/explorer.island.tsx. */
  of: Name;
  /** Plain JSON. All of it is sent to the reader, so pass what the part shows and nothing more. */
  props: ComponentProps<Islands[Name]>;
  /** "visible" waits until the reader comes near. Use it for everything below the first screen. */
  when: 'now' | 'visible';
  /** The start of a "#" in the address that this part reads. With it the part starts at once. */
  reads?: `#${string}`;
  class?: string;
}

/**
 * A part of a page that works in the browser. The worker writes its finished HTML and its props;
 * src/web/client/islands.ts finds it, loads its script and draws it again with the same props.
 * docs/architecture.md has the rules for such parts. An island is not used inside another one.
 */
export function Island<Name extends keyof Islands>({
  of,
  props,
  when,
  reads,
  ...look
}: Props<Name>) {
  const name = String(of);
  const Part = (islands as unknown as Record<string, ComponentType<object> | undefined>)[name];
  const scripts = useContext(IslandScripts)[name] ?? [];
  if (!Part) throw new RangeError(`There is no island ${name}`);
  const given = props as object;
  return (
    <>
      <div {...look} data-island={name} data-when={when} data-reads={reads}>
        <Part {...given} />
      </div>
      {/* eslint-disable-next-line no-restricted-syntax -- toScriptText() escapes the text */}
      <script type="application/json" dangerouslySetInnerHTML={{ __html: toScriptText(given) }} />
      {/* The browser asks for these together, and not one after the other. The page can be read
          without them, so they wait until startIslands() runs, which is after the styles. */}
      {when === 'now' &&
        scripts.map((path) => <link rel="modulepreload" href={path} media="not all" key={path} />)}
    </>
  );
}

const escapes: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/** JSON that cannot end the script element it stands in, whatever the texts in it say. */
const toScriptText = (props: object): string =>
  JSON.stringify(props).replace(/[<>&\u2028\u2029]/g, (sign) => escapes[sign] ?? sign);

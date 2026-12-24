/** What `listPages` in src/web/render.tsx says about a type of page. */
export interface PageKind {
  id: string;
  /** Its patterns, such as "/states/:id". */
  paths: readonly string[];
  addresses: readonly string[];
}

/** One address for each pattern of a page that has any. */
export const exampleAddresses = ({ paths, addresses }: PageKind): string[] =>
  paths.flatMap((path) => {
    const shape = new RegExp(`^${path.replace(/:[a-z]+/g, '[^/]+')}$`);
    const fitting = addresses.filter((address) => shape.test(address));
    // The one in the middle, because the first is often a short or a special one.
    return fitting.slice(fitting.length >> 1).slice(0, 1);
  });

/** The items without those that came before. */
export const unique = <Item>(items?: Iterable<Item>): Item[] => [...new Set(items)];

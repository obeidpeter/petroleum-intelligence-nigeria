/** The record with this id. */
export const byId = <Item extends { id: string }>(
  items: readonly Item[],
  id: string | undefined,
): Item | undefined => items.find((item) => item.id === id);

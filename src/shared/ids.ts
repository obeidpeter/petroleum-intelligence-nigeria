/** Ids are lower-case words joined by hyphens. They appear in addresses and file names. */
export const isId = (text: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text);

/** The id for a name: "akwa-ibom" for "Akwa Ibom". */
export function toId(name: string): string {
  const id = name
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!id) throw new RangeError(`"${name}" has no letters or digits to make an id from`);
  return id;
}

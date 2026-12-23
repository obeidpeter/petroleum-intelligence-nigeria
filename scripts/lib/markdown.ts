// Text for GitHub. Much of it comes from data/ or from web pages, so it is only ever shown as text:
// it cannot fold, link, embed or address anything.

/** Text that GitHub shows as it is written. */
export const plain = (text: string): string =>
  text.replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').replace(/[\\`*_[\]<>&|~$@#]/g, (sign) => {
    const entity = `&#${sign.charCodeAt(0)};`;
    // Without a gap, "@name" sends that person a message, and "#1" links to an issue.
    return sign === '@' || sign === '#' ? `${entity}&#8203;` : entity;
  });

/** Commands, names of files and addresses from strangers. GitHub makes no links in them. */
export function code(text: string, longest = 300): string {
  const line = text
    .replace(/[\p{C}\s]+/gu, ' ')
    .replaceAll('`', "'")
    .trim();
  return `\`${line.length > longest ? `${line.slice(0, longest)}…` : line}\``;
}

/** A link to an address from data/, whose form the build has checked. */
export const link = (url: string, label: string): string =>
  `[${plain(label)}](<${url.replace(/[<>\s\\]/g, encodeURIComponent)}>)`;

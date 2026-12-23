// Reads robots.txt as RFC 9309 describes it.

export interface Robots {
  /** The address may be requested. */
  allows(url: URL): boolean;
  /** Seconds to wait between requests, when the file asks for it. */
  crawlDelay: number | undefined;
}

export const noRobots: Robots = { allows: () => true, crawlDelay: undefined };

interface Group {
  agents: string[];
  rules: { allow: boolean; pattern: string }[];
  crawlDelay: number | undefined;
}

/** The rules for the tool with this name, or those for every tool when it is not named. */
export function parseRobots(text: string, agent: string): Robots {
  const groups: Group[] = [];
  let startsGroup = true;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const [, field = '', value = ''] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line) ?? [];
    const key = field.toLowerCase();
    let group = groups.at(-1);
    if (key === 'user-agent') {
      // Several names in a row share the rules that follow.
      if (startsGroup || !group)
        groups.push((group = { agents: [], rules: [], crawlDelay: undefined }));
      group.agents.push(value.trim().toLowerCase());
      startsGroup = false;
    } else if (group && (key === 'allow' || key === 'disallow')) {
      startsGroup = true;
      // An empty rule forbids nothing.
      if (value.trim()) group.rules.push({ allow: key === 'allow', pattern: decode(value.trim()) });
    } else if (group && key === 'crawl-delay') {
      startsGroup = true;
      const seconds = Number(value.trim() || NaN);
      if (seconds >= 0) group.crawlDelay = seconds;
    }
  }

  const forAgent = (name: string) => groups.filter((group) => group.agents.includes(name));
  const named = forAgent(agent.toLowerCase());
  const own = named.length ? named : forAgent('*');
  const rules = own.flatMap((group) => group.rules);
  return {
    crawlDelay: own.find((group) => group.crawlDelay !== undefined)?.crawlDelay,
    allows(url) {
      const path = decode(url.pathname + url.search);
      const matching = rules.filter((rule) => matches(rule.pattern, path));
      const longest = Math.max(...matching.map((rule) => rule.pattern.length));
      // The longest rule decides, and "allow" wins between two of the same length.
      const deciding = matching.filter((rule) => rule.pattern.length === longest);
      return !deciding.length || deciding.some((rule) => rule.allow);
    },
  };
}

/** Replaces "%61" with "a". Gives one character for each byte, so it also works without UTF-8. */
export const unescapePath = (path: string): string =>
  path.replace(/%[0-9a-f]{2}/gi, (escape) => String.fromCharCode(parseInt(escape.slice(1), 16)));

/** Rules and addresses may write the same character differently. */
const decode = (path: string): string => unescapePath(Buffer.from(path, 'utf8').toString('latin1'));

/** "*" stands for any characters, and "$" at the end for the end of the address. */
function matches(pattern: string, path: string): boolean {
  const toEnd = pattern.endsWith('$');
  const [first = '', ...others] = (toEnd ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(first)) return false;
  const last = toEnd ? others.pop() : undefined;
  let position = first.length;
  for (const part of others) {
    const found = path.indexOf(part, position);
    if (found < 0) return false;
    position = found + part.length;
  }
  if (!toEnd) return true;
  if (last === undefined) return position === path.length;
  return path.length - last.length >= position && path.endsWith(last);
}

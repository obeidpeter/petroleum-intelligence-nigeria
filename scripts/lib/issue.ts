// The one issue in which GitHub keeps the text of the weekly look.
import { userAgent } from './http.ts';
import { readState } from './weekly-state.ts';

export const label = 'weekly-look';
const title = 'Weekly look: what needs a person';
/** Only this account writes the issue. Others can use the label too. */
const author = 'github-actions[bot]';

export interface Tracker {
  /** The address of GitHub's interface, such as https://api.github.com. */
  api: string;
  /** "owner/project" */
  repository: string;
  token: string;
}

export interface Project {
  hasIssues: boolean;
  mainBranch: string;
  /** The day of the last push. */
  pushedOn: string | undefined;
}

export interface Issue {
  number: number;
  isOpen: boolean;
  hasLabel: boolean;
  body: string;
}

class GitHubError extends Error {
  readonly status: number;
  constructor(status: number, action: string) {
    super(`GitHub answered HTTP ${status} to "${action}"`);
    this.status = status;
  }
}

async function send(tracker: Tracker, method: string, path: string, body?: object) {
  const response = await fetch(`${tracker.api}/repos/${tracker.repository}${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${tracker.token}`,
      'user-agent': userAgent,
      'x-github-api-version': '2022-11-28',
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new GitHubError(response.status, `${method} ${path.replace(/\?.*/, '')}`);
  }
  return (await response.json()) as unknown;
}

export async function readProject(tracker: Tracker): Promise<Project> {
  const answer = (await send(tracker, 'GET', '')) as {
    has_issues: boolean;
    default_branch: string;
    pushed_at?: string | null;
  };
  return {
    hasIssues: answer.has_issues,
    mainBranch: answer.default_branch,
    pushedOn: answer.pushed_at?.slice(0, 10),
  };
}

/**
 * The issues of the weekly look, the newest first. An open one whose label somebody took away is
 * known by its title or by the state in its text. Otherwise it would stay open beside a new one.
 */
export async function readIssues(tracker: Tracker): Promise<Issue[]> {
  const read = async (query: string) => {
    const path = `/issues?${query}&sort=created&direction=desc&per_page=100`;
    const answer = (await send(tracker, 'GET', path)) as {
      number: number;
      title: string;
      state: string;
      body: string | null;
      user: { login: string } | null;
      pull_request?: object;
    }[];
    return answer.filter((item) => item.user?.login === author && !item.pull_request);
  };
  const labelled = await read(`labels=${label}&state=all`);
  const others = (await read('state=open')).filter(
    (item) =>
      !labelled.some(({ number }) => number === item.number) &&
      (item.title === title || readState(item.body ?? '')),
  );
  return [...labelled, ...others]
    .map(({ number, state, body }) => ({
      number,
      isOpen: state === 'open',
      hasLabel: labelled.some((item) => item.number === number),
      body: body ?? '',
    }))
    .sort((a, b) => b.number - a.number);
}

/** The issue that holds the last text: the open one, or else the last one that was closed. */
export const lastIssue = (issues: Issue[]): Issue | undefined =>
  issues.find(({ isOpen }) => isOpen) ?? issues[0];

/**
 * Leaves one open issue when something needs a person, and none when nothing does. The last issue
 * gets the new text in both cases, because the next look compares with it.
 */
export async function keepIssue(
  tracker: Tracker,
  issues: Issue[],
  { body, needsPerson }: { body: string; needsPerson: boolean },
): Promise<string> {
  const edit = (number: number, changes: object) =>
    send(tracker, 'PATCH', `/issues/${number}`, changes);
  const closed = { state: 'closed', state_reason: 'completed' };
  const last = lastIssue(issues);
  for (const { number, isOpen } of issues)
    if (isOpen && number !== last?.number) await edit(number, closed);
  if (last && !last.hasLabel) {
    await makeLabel(tracker);
    await send(tracker, 'POST', `/issues/${last.number}/labels`, { labels: [label] });
  }

  if (!needsPerson) {
    if (!last) return 'Nothing needs a person, so there is no issue.';
    await edit(last.number, { body, ...(last.isOpen && closed) });
    return `Nothing needs a person. Issue ${last.number} is closed.`;
  }
  if (last?.isOpen) {
    await edit(last.number, { body });
    return `Issue ${last.number} has the new text.`;
  }
  await makeLabel(tracker);
  const issue = (await send(tracker, 'POST', '/issues', { title, body, labels: [label] })) as {
    number: number;
  };
  return `Opened issue ${issue.number}.`;
}

const makeLabel = (tracker: Tracker) =>
  send(tracker, 'POST', '/labels', {
    name: label,
    color: '257358',
    description: 'Written by the weekly look. docs/operations.md explains it.',
  }).catch((error: unknown) => {
    // The label is there already.
    if (!(error instanceof GitHubError && error.status === 422)) throw error;
  });

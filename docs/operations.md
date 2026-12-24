# Checks

What the commands do that look after the site. [maintenance.md](maintenance.md) says when to use them.

`check:links`, `check:releases` and `smoke` make requests to other computers. They use a neutral name in their requests, always check certificates, and never run as part of `npm test`. `due` makes no requests.

## The weekly look

Every Monday morning, GitHub runs `due`, `check:links` and `check:releases` and joins their results into one text. The text is in the issue with the label `weekly-look` and in the summary of the run (Actions, Weekly look). It never changes `data/`, commits or publishes anything.

| Part of the text | What it says                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| What to do first | Up to ten tasks, the most urgent first. Work from the top. Every kind of task gets a line before any gets a second one |
| What has changed | What is new on the list, what is worse or better, and what has gone from it                                            |
| The folded lists | Every result, cut to 25 lines. The command at the end of a list gives all of it                                        |

| Task                                 | What to do                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figures are late, due or may be out  | Look for the file on the page. When it is there, load it with the command, as [refresh.md](refresh.md) says. When it is not, the publisher is behind: write the day into `checkedOn` of the source and commit it. The file then waits in a folded list and is no task for two weeks. When no more will come, or the next one has a source of its own, write `"ended": true` into the source |
| Tables were left behind              | A newer file is loaded, but these tables were not made from it. Load all their files together, as the page in `docs/refresh/` says. There is nothing to download                                                                                                                                                                                                                            |
| A publisher changed a file           | Download it and compare it with `npm run ingest`. It shows revised figures. When no figure differs, write the new `sha256`, `bytes` and `retrievedOn` into the record in `data/releases/`                                                                                                                                                                                                   |
| A file may have changed              | The site gives another size, but the file was above the limits of the check. Download it, and do the same                                                                                                                                                                                                                                                                                   |
| A file may be new                    | Open the page. The file has the name of a known one with a later month or year, and may still be another. Load it when it is the next one                                                                                                                                                                                                                                                   |
| A link is dead                       | Find the new address, or another source that says the same. Until then, record it: `npm run check:links -- --write`. That settles the main address of a source. A dead address elsewhere stays on the list until it is replaced                                                                                                                                                             |
| A publisher's file is gone           | Correct `fileUrl` in the record when it has moved. Otherwise write into its `notes` that the publisher removed the file, and when. The words "removed", "withdrawn" or "taken down" settle the line                                                                                                                                                                                         |
| A date has passed                    | Enter the next date, or delete the file                                                                                                                                                                                                                                                                                                                                                     |
| A date is not confirmed              | Look whether it is announced. Correct it, or set `certainty` to `confirmed`, and set `reviewedOn`                                                                                                                                                                                                                                                                                           |
| A link gave no answer for two weeks  | Open it in a browser. Write what you saw and the day into the `link` of the source                                                                                                                                                                                                                                                                                                          |
| Records, texts or sources to look at | Take a few each week, see [maintenance.md](maintenance.md)                                                                                                                                                                                                                                                                                                                                  |
| A file in `data/` cannot be read     | It is not valid JSON. `npm run validate` says where. Nothing else can be checked before it is corrected                                                                                                                                                                                                                                                                                     |
| A command did not finish             | Open the run and read the message. One bad connection on a Monday is no reason to act: start it again under Actions, Weekly look, Run workflow                                                                                                                                                                                                                                              |

**The issue.** There is one open issue at most. Its text is replaced each week, it is closed when nothing needs a person, and a new one is opened when something does again. What it found last time is packed into a hidden line at the end of the text, so do not edit the text; write comments instead. The look knows its issue by the label. When somebody takes the label away, it finds an open issue by its title or that hidden line and puts the label back. GitHub sends a message to those who watch the project when an issue is opened. Do not count on one when its text is replaced. When issues are switched off for the project, there is only the summary of the run, and nothing to compare with.

**The run** fails when a command crashed, when there was no connection, or when GitHub refused the issue. A dead link, a changed file or late figures do not make it fail.

### When the weekly look has stopped

GitHub switches off scheduled jobs in a public repository after 60 days without activity. [Its documentation](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) says so. The text warns three weeks before, as far as the day of the last push tells, and in the last week the warning comes first.

- **How to notice.** The date at the top of the issue is more than eight days old, or the last run under Actions, Weekly look is. A closed issue is no proof that all is well, so look at its date too.
- **What to do.** On GitHub, open Actions, choose Weekly look on the left and click Enable workflow. Then click Run workflow, because the schedule only starts again on the next Monday. From a terminal: `gh workflow enable weekly.yml` and `gh workflow run weekly.yml`.
- **How to avoid it.** Any commit that is pushed counts. Loading the figures each month is enough.

A single Monday can also be missed, because GitHub drops scheduled jobs when it is very busy. Start the run by hand then.

### Without GitHub

```sh
mkdir -p .cache/weekly
npm run --silent due -- --json > .cache/weekly/due.json
npm run --silent check:links -- --json --skip-releases > .cache/weekly/links.json
npm run --silent check:releases -- --json > .cache/weekly/releases.json
npm run weekly -- .cache/weekly
```

This prints the same text without the part about changes. It opens no issue.

## What is due: `npm run due`

Lists what needs a person, from `data/` and the date alone. `--today 2027-03-31` shows what will be due on that day if nobody does anything. The text cuts each list after ten; `--all` prints the whole lists, and `--json` prints them as JSON.

| List                         | A record is on it when                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Figures                      | The next month of a series is expected (`cadence.lagDays` days after its end), and late 14 days after that. A publisher without a fixed day (`cadence.lookAfterDays`) is never late, but worth a look from that day on. A table follows the `frequency` of its source and the delay of its last file, until its source has `"ended": true`. Without a schedule it is worth a look every six months |
| Waiting for the publisher    | The file is expected, but somebody looked less than two weeks ago, after the day on which it was expected. The later of `checkedOn` of the source and `retrievedOn` of its last file counts as the last look                                                                                                                                                                                       |
| Dates that have passed       | An event with a fixed date is over, and so is the licensing round that it belongs to. An event that comes round never is                                                                                                                                                                                                                                                                           |
| Dates that are not confirmed | An event with `certainty` `expected` comes within 60 days. One that comes round every year is settled by a `reviewedOn` within those 60 days, and one that comes round more often is left to the six months of the texts                                                                                                                                                                           |
| Map records                  | `reviewBy` has passed or comes within 30 days                                                                                                                                                                                                                                                                                                                                                      |
| Texts and fees               | `reviewedOn` of a route, a guide section or an event, or `retrievedOn` of a fee table, is more than six months ago                                                                                                                                                                                                                                                                                 |
| Sources                      | `checkedOn` is more than six months ago. The number of records that use a source decides the order                                                                                                                                                                                                                                                                                                 |

Each file of figures comes with its page, the command that loads it, and whether a person has to download it. The command is the one in `docs/refresh/<extractor>.md`, because only that page knows which files are loaded together. The names of the files are examples. Without such a page the command names one file, and when the page has no command the list sends you to the page. A file is for a person when its place is in `keepOut`, or when its release record names the page and not the file. "Loaded, but not for these tables" means that a newer file is in `data/` and some tables were left behind; load them again with all their files.

It ends with 0 also when something is due, and with 2 when it could not run.

## Links: `npm run check:links`

Visits every address in `data/` once and prints a table with the problems first. `--json` prints the same as JSON; add `--silent` after `npm run` to get nothing but JSON.

| Result      | Meaning                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| ok          | The page or file is there, possibly after redirects, which are listed                                                 |
| dead        | The site answers 404 or 410                                                                                           |
| unreachable | Any other failure, with the reason: a refusal, an error, no answer, a bad certificate. Open the link in a browser     |
| not checked | The site asks automated tools to stay out, in its robots.txt or in the list below. Open the link in a browser as well |

A site that does not answer in time for two addresses in a row is left alone for the rest of the run. Its other addresses are listed as unreachable with that reason.

`--skip-releases` leaves out the addresses that only records in `data/releases/` name, because `check:releases` looks at those files. The weekly look uses it, so that no file is asked for twice.

`--write` records the result, the day and a note in the `link` of each source in `data/sources/` and changes nothing else. It leaves a source whose address was not asked for as it is. A note written by hand stays until the status changes or the check has something to say.

The command ends with 1 only when the link of a source was `ok` in `data/` and is dead now. It ends with 2 when it could not run. That includes a computer without a connection: when fewer than half of the visited addresses gave any answer, nothing is recorded.

`keepOut` in `scripts/check-links.config.ts` lists places that must never be requested automatically, whatever their robots.txt says. Do not remove an entry to get a link checked. Add one when a site's terms ask for it.

Behind a proxy, Node needs `NODE_USE_ENV_PROXY=1` to use the address in `HTTPS_PROXY`.

## The publishers' files: `npm run check:releases`

Compares the files that the records in `data/releases/` name with what the publishers have there now, and looks on the publishers' pages for the next ones. It asks for the size and the date only. It loads a file and compares its checksum when these differ from the record, or when the site gives neither. It keeps nothing. `--json` prints the result as JSON.

| Result          | Meaning                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| same            | The size and the date fit the record, or the checksum is the same                                                                                       |
| changed         | The checksum is another one. The new one is printed                                                                                                     |
| perhaps changed | The size is another one, but the file was not loaded, because it is above the limits. Nobody has compared the content                                   |
| gone            | The site answers 404 or 410                                                                                                                             |
| unclear         | A refusal, an error, no answer, a web page in the place of the file, or a file above the limits whose size the site does not give. Open it in a browser |
| not looked at   | A closed place, a record that names the page and not the file, or an older version of a file at the same address                                        |

A size that stayed the same does not prove that the content did. A site that gives a size and no date can hide a small correction.

A file may be new when it is in the same folder as a known one, its name differs only in numbers and months, and the month or year is later. Pages that load their list with a script show nothing here, and the page of a closed place is not opened, so this never replaces a look by a person. That holds for the reports with the figures of NUPRC, which are in a closed place.

One run loads 50 MB for a file and 200 MB in all at most, the newest files first, with a second between two requests to a site. A site that does not answer in time for two files in a row is left alone. The limits are in `scripts/check-links.config.ts`, and `keepOut` and each site's robots.txt hold here too.

It ends with 0 whatever it finds, and with 2 when it could not run or no site answered.

## A published copy: `npm run smoke -- https://site.example`

Opens the start page and one page of every kind, such as one state and one source, with their stylesheets and scripts. Then it checks the addresses, caching, compression, the published figures, the files to download with their newest month, the site search, one answer of the assistant with its month, figure and source, the answers to wrong requests, `/healthz`, that a made-up identity opens nothing, and that the security headers come with every one of these answers. It takes the addresses and the figures from the pages and `data/` in your checkout, and the headers from `src/worker/headers.ts`, so check out the commit that was published first. `--expect-version x` also compares the version in `/healthz`.

Each check prints `pass`, `fail` or `check by hand`. A list of what only a person can check follows, for example that the hosting platform removes an identity that a visitor sends.

| Ends with | When                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| 0         | No check failed                                                                                             |
| 1         | A check failed, the site did not answer, or another page is at the address                                  |
| 2         | The command could not run, for example without an address or with a damaged token                           |
| 3         | The site asks for sign-in, refuses the request or lets only browsers in, so nothing behind that was checked |

To check a site that asks for sign-in, let the hosting platform create an access token, and put it in the environment variable `SITE_ACCESS_TOKEN` for this one command. It is sent only to the address you give, in the header `OAI-Sites-Authorization`, and never printed. Never store it in a file. Withdraw it afterwards.

To try the command, run `npm run dev` and then `npm run smoke -- http://localhost:3000`.

## Search engines

Every answer asks search engines not to list the site, because it is a pilot. The hosting platform decides who can open it; this line decides nothing about that. When everybody may find the site, delete `X-Robots-Tag` from `src/worker/headers.ts` and from `tests/unit/worker/router.test.ts`, and publish.

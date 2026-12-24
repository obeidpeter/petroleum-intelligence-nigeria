# Petroleum Intelligence Nigeria

A website about Nigerian petroleum: monthly production figures, a map of infrastructure, routes into the business and an assistant that answers questions from the same data. Every figure names its source. It is an independent reference and not an official publication; the publishers' own documents are the record.

This is a pilot. It asks search engines to stay away until its owner decides otherwise.

This repository is public. Never commit secrets, internal data or files downloaded from a publisher. The code has no licence yet. What may be reused of the data depends on each publisher; see [docs/data-terms.md](docs/data-terms.md).

## What is on it

| Address                                            | What a reader finds                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/`                                                | The newest national figures, what changed, the next dates and the ways in            |
| `/explore`                                         | Up to four measures over time, as values, an index or changes, with files and images |
| `/map`, `/states`, `/assets/<facility>`            | Facilities on a map and as a list, a page for each state and for each facility       |
| `/business`, `/business/<route>`, `/business/fees` | What a business needs: permits in order, costs, dates and the official fees          |
| `/licensing`                                       | The licensing round: the blocks, the dates and what the documents ask for            |
| `/calendar`                                        | Dates in the law and announced ones, also as files for a calendar program            |
| `/guide`, `/glossary`                              | The Petroleum Industry Act in plain words, and the terms                             |
| `/sources`, `/catalogue`                           | Every source with its limits, and every measure and table with all months and files  |
| `/ask`                                             | Answers to questions in plain words, each with its sources and a way to change it    |
| `/changes`, `/about`, `/search`                    | What changed, how the site works, and everything that the words name                 |

## Where to read on

| Page                                         | For                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------- |
| This page                                    | Running the site, refreshing the figures, and who may see what       |
| [docs/architecture.md](docs/architecture.md) | The folders, adding a page or a question type, what the worker sends |
| [docs/pages.md](docs/pages.md)               | Building a page, with the list of components                         |
| [docs/data.md](docs/data.md)                 | The files in `data/` and their checks                                |
| [docs/data-terms.md](docs/data-terms.md)     | What each publisher allows                                           |
| [docs/operations.md](docs/operations.md)     | The weekly look, the checks of links and files, a published copy     |
| [docs/maintenance.md](docs/maintenance.md)   | What to do each week, month and half year, and handing the site over |

## Run the site

Use Node.js 22.18 or later. The published site is one file with everything bundled into it; nothing is installed at runtime.

```sh
npm ci
npm run build
npm test
npm run dev
npm run check
```

`npm run build` deletes `dist/` before it starts, and `npm test` builds first, so a failed build cannot be hidden by an older bundle. `npm run check` runs everything the pull request checks run: formatting, lint, types, build, unit tests, golden questions, sizes and times, and browser tests. The browser tests need Chromium once: `npx playwright install chromium`. They build the site and serve it on port 4173; set `E2E_PORT` to use another port.

Prettier formats the code and data. Run `npm run format` after editing or importing data. To keep formatting-only commits out of `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone.

The code is TypeScript. Node runs the scripts and tests directly, and esbuild bundles the site:

- `src/web/` holds the pages, written in TSX with Preact. The worker sends each one as complete HTML. A few parts have a script in the browser. The build names scripts and styles after their content and serves them under `/assets/`.
- `src/worker/` is the Cloudflare Worker, `src/assistant/` answers questions and `src/shared/` holds types and helpers for both sides.
- `data/` holds every published fact, one file per record. `src/data/` describes and checks those files.
- `tests/golden/` holds questions for the assistant with the answers they need. `npm run test:golden` asks them and prints the accuracy. [docs/assistant.md](docs/assistant.md) describes the assistant.
- `tests/limits/` checks the sizes of the pages and the time that they take. `npm run test:limits` runs it on its own, because other work on the same computer makes every time longer.
- Files in an optional `public/` folder are served as they are, at the same path.

`npm run due` lists what needs a person: figures to load, dates to confirm and records to review. `npm run check:links` checks the links in `data/`, `npm run check:releases` compares the publishers' files with their records, and `npm run smoke -- <address>` checks a published copy of the site with a page of every kind. The first three run every Monday on GitHub, which keeps the result in an issue. [docs/maintenance.md](docs/maintenance.md) says what to do with it.

The build first checks everything in `data/`: the form of each file, the references between files, the terms of each source, the figures, the positions on the map and the sums in the business routes. Any problem stops the build, and all problems are listed with their file and field. `npm run validate` runs only this check. The output is `dist/server/index.js` and `dist/.openai/hosting.json`. Source maps go to `.cache/sourcemaps/` and are not published.

`npm run dev` builds the site into its own folder, serves it at `http://localhost:3000` to this computer only, and rebuilds it when a file in `src/`, `data/` or `public/` changes. Set `PORT` to use another port. The browser's developer tools show the original source. A narrow viewport QA iframe is available at `/__qa/mobile`. The server answers only to the names `localhost` and `127.0.0.1`, and ignores any visitor identity a browser sends. To test as a reviewer, start it with `DEV_REVIEWER_ID=ada npm run dev`. Any id works that follows the rules under [Permissions and AI](#permissions-and-ai). `DEV_TODAY=2027-02-28` shows the site as on another day, and `DEV_PAGES=tests/fixtures/pages` adds the pages that the browser tests use. The published site ignores all of these settings.

## Refresh public data

1. Check the regulator publications linked in the files in `data/sources/`. Keep each verified source release in the steward's controlled evidence archive. Record a publication date, reporting period, methodology, geography, units, limitations, reuse and cadence. Retain a copy and checksum under the regulator's reuse terms.
2. Correct the source before the import. The site credits every figure of a series to the `source` in its file in `data/series/`, and the import does not change that.

   - When the publisher replaces the document, for example with one that adds a month, update the file in `data/sources/` that the series names: `title`, `url`, `published`, `period`, `method`, `gaps`, `checkedOn` and `link`. This is the usual case, and the id stays the same.
   - For a source of another kind, add `data/sources/<id>.json` and set `source` to its id in each series that now comes from it. The import refuses a source that no record names. Keep the older one while a record still names it.

   Enter only verified national monthly observations. List every month from the first to the last. Zero is a figure; a month without one has the value `null` and the status `missing`, or `not_yet_published`. Use the source's stated provisional or reported status and record documented revisions.

3. Load the publisher's file with `npm run ingest`, which shows what would change before it writes. [docs/refresh.md](docs/refresh.md) explains it step by step, and how to add a dataset. For figures that no script can read, prepare a reviewed JSON file and run `npm run import -- /absolute/path/reviewed-observations.json`:

   ```json
   {
     "checkedOn": "2027-01-15",
     "observations": [
       {
         "series": "combined",
         "period": "2026-12",
         "value": 1700.5,
         "status": "provisional",
         "release": "nuprc-oil-2026-12"
       }
     ]
   }
   ```

   `series` is the name of a file in `data/series/`, and `release` the name of the record of the publisher's file in `data/releases/`, which you write first. If a published figure changes, add `revisionNote` with the reason. If a figure differs by more than 40% from the one before it, add `note` with the explanation. `checkedOn` may not lie in the future. The command prints each change. If anything is wrong, it lists every problem and changes no file.

4. Review the change list and Git diff. Compare values and units against the original table. Run `npm run check`. The unit and browser tests take their expected values from `data/`, so they need no edits. The golden questions may, because a new month changes what a few of them expect. [tests/golden/README.md](tests/golden/README.md) says what to do then. Look at the start page, the explorer and the page of each measure in the catalogue, and try the downloads and the assistant. Keep superseded snapshots in Git. An editor approves correct sources, differences and disclosures before publishing the new revision through Sites.
5. Check the files in `data/assets/` and `data/routes/` when `npm run due` lists them. Verify the geographic precision of an asset and move its `lastVerified` and `reviewBy` dates. Review regulator guidance and dated quotes before changing cost or permit assumptions.

## Permissions and AI

Everything published is public data. The only thing behind a role is a made-up test record for reviewers, and by default nobody is a reviewer.

The `REVIEWER_USER_IDS` setting of the published site makes people reviewers. **Leave it unset.** The worker takes the visitor's id from the `oai-authenticated-user-id` header. The hosting platform's documentation does not describe that header, and does not say whether the platform removes one that a visitor adds. If it does not, anyone who knows a listed id can pose as that reviewer. Set it only after a test on the published site has shown that a made-up id is refused. The unit tests cover the worker's own check, not the platform.

The setting is a list of user ids with commas between them, such as `id-one, id-two`:

- An id may have letters without accents, digits and the signs `_ . : @ | / + = -`. Spaces around an id are ignored, and capitals matter.
- One mistake turns off every reviewer: a space inside an id, a quotation mark, or an empty entry such as the one after a trailing comma.

Do not load any internal data on the strength of this role. How far the visitor's identity can be trusted, and how the data is classified, must be reviewed first.

The assistant combines a local statistical language model for request types with explicit checks for measures, dates, entities and qualifiers. It answers from the same structured data as the pages, with calculations in its code. See [assistant evaluation](docs/assistant-evaluation.md) for rotating and held-out checks. It does not require a model service. It has no restricted records, so a reviewer gets no more from it than everyone else. Add an external model integration only after approval, with the same read-only data scope and server-side access boundary.

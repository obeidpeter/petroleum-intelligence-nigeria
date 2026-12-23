# Architecture

The site is one worker file. It holds the page, the data and the code that answers questions. Nothing is stored at runtime and no other service is called.

```
data/  ->  src/data (read, check, assemble)  ->  scripts/build.ts  ->  dist/server/index.js
```

## Folders

A feature is one folder, its data files and its tests. Whoever works on the feature owns those, and changes nothing else, so several people can work at the same time.

| Folder                          | Holds                                                                           | May import                        |
| ------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- |
| `data/`                         | The only place for published facts, one file per record. See [data.md](data.md) |                                   |
| `src/shared/`                   | Types, measures, months, units, number formats, CSV and ids. No page, no Node   | types from `src/data/schema.ts`   |
| `src/data/`                     | Describes, reads and checks `data/`. Runs at build time only, never in a bundle | `shared`                          |
| `src/data/publish/<name>/`      | Makes files that the site serves under `/data/v1/`                              | `data`, `shared`                  |
| `src/assistant/`                | The new assistant, see [assistant.md](assistant.md)                             | `shared`                          |
| `src/assistant/contract.ts`     | The response and the types its parts hand to each other. Types only             | types from `shared`               |
| `src/assistant/taggers/<name>/` | Recognises one kind of thing in a question, such as months                      | `assistant`, `shared`             |
| `src/assistant/intents/<name>/` | One kind of question each, for the new assistant                                | `assistant`, `shared`             |
| `src/assistant/legacy/`         | The first assistant, which still answers. No changes until it is removed        | `shared`                          |
| `src/worker/`                   | `router.ts` lists the routes; `handlers/<name>.ts` holds one handler each       | `assistant`, `shared`             |
| `src/web/`                      | Browser code, with `pages/<name>/` for one page each. See below                 | `shared`, `assistant/contract.ts` |
| `scripts/`                      | Build, dev server and the commands that load figures                            | all of `src/` except `src/web/`   |
| `scripts/ingest/<id>/`          | Reads one kind of publisher file. See [refresh.md](refresh.md)                  | `scripts/lib`, `src/shared`       |
| `tests/unit/`                   | Unit tests, in the same folders as the code they test                           | anything                          |
| `tests/golden/`                 | Questions with the answers they need, one `<category>.json` each                | see below                         |
| `tests/e2e/`                    | Browser tests                                                                   | nothing from `src/`               |

Lint enforces the last column, and a unit test looks at what the browser file was made from. Of the assistant, scripts and the page may import `contract.ts` only. The bundles contain no package except Preact.

`src/shared/`, the shared parts of `src/assistant/`, `src/worker/router.ts` and `scripts/lib/` serve several features and belong to none. One person at a time changes them, in a commit of its own, before the features that need the change.

## The page in the browser

`src/web/` is written in TSX and rendered by Preact.

- `app/` is the frame around every page: navigation, menu, breadcrumb, addresses and loading the data. It also belongs to no single feature.
- `pages/<name>/` is one page. `components/<name>/` is a part that several pages use. `lib/` holds helpers without a look of their own, and what pages tell each other, such as the months to compare in `comparison.ts`. A page never imports from another page.
- `prerender.tsx` puts the frame into `index.html` during the build, so that it is visible before the script has loaded. Code that runs while rendering must therefore work without `window` and `document`. Effects and event handlers run in the browser only.

To add a page, create `pages/<name>/index.ts` with a default export of the type `Page` from `app/page.ts`: id, address, title, icon, navigation group and place in the group. It then appears in the navigation.

Rules:

- Never write HTML strings. JSX escapes every value, and lint refuses `innerHTML` and the like.
- Every address from the data goes through `ExternalLink`, which shows plain text instead of a link when the address is not https. Lint refuses an `<a>` whose `href` is worked out, unless it is a template that starts with `#`.
- Keep to the supported browsers, listed below.
- Layer colours, the atlas view of a business route and every count in the text come from the dataset. Use `formatCount()` for a count in a sentence.
- A page is mounted again on every change of address. State that must survive that goes into a `Memory` (`lib/memory.ts`).
- When a control moves or is disabled after it was pressed, use `useFocusAfterRender()` so that keyboard users keep their place.
- Calculations and file contents go into `.ts` files without page elements, such as `components/chart/scale.ts`, so that unit tests can import them. `tests/unit/web/render.tsx` renders whole pages for tests.

The oldest supported browsers are Chrome and Edge 93, Firefox 92 and Safari 15.4, also on phones. esbuild rewrites newer syntax for them but adds no missing functions. So `src/web/tsconfig.json` allows only the functions of ES2022, lint refuses newer ones of the browser itself, such as `URL.canParse()`, and a browser test opens every page without them. Code in `src/shared/` runs in the browser as well and follows the same rule.

Each component or page imports a stylesheet of its own, and holds its rules for narrow screens too. `styles/` has the design tokens, the rules for plain elements, and the classes many parts share. Where two rules are equally specific, the one imported later wins, so import the stylesheet of a file after its components.

## Lists are generated

Pages, assistant taggers and intents, published files, and data extractors are found by folder, so there is no common list to edit.

1. Add a folder named with lower-case words and hyphens, for example `src/assistant/intents/state/`.
2. Give it an `index.ts` or `index.tsx` whose default export describes the feature.
3. Import the list from `index.gen.ts` in the parent folder. It maps each folder name to that default export, in alphabetical order. A feature that needs another order or a priority says so in its description.

`scripts/generate.ts` writes the `index.gen.ts` files, and packs the assistant's list of ordinary words into `common-words.gen.ts`. Git ignores them. `build`, `dev`, `typecheck`, `lint`, `test:unit` and `test:golden` run it first, and so does `test:golden:new`; run `npm run generate` after adding a folder if the editor reports a missing file. A subfolder without an index file stops the build. Shared files of a feature folder sit next to the subfolders, not in one of them.

`npm run ingest` uses the list of `scripts/ingest/`.

To add another discovered folder, add its path to `scripts/lib/indexes.ts`.

## Adding a route to the worker

Add a handler in `src/worker/handlers/` and a line to the table in `src/worker/router.ts`. A GET route also answers HEAD, and every route answers OPTIONS and refuses other methods. A path without a route is looked up among the static files.

- Build JSON responses with `respond.ts`. They are never cached.
- To refuse a request, throw a `Refusal` with a reason the visitor may read. Any other error becomes a 500 with a random id, and one log line with the same id. Never log a question, an identity or an address.
- Read a JSON body with `readJsonObject()`, which checks its type, size and form.
- Use web-standard names only. The host does not say which Node modules it has, so a unit test runs the built worker without any.

## What the worker sends

`src/worker/headers.ts` has the headers and the reasons for them. The router adds the security headers to every response.

- **Security policy.** Scripts and styles come from this site only and nothing may be inline, so do not write a `<style>` or a `style` attribute in the HTML files or in the frame that `prerender.tsx` writes. A `style` attribute in JSX is fine in the browser, because the script sets it. Framing is not restricted yet; `headers.ts` says why and when to change that.
- **Caching.** The script and stylesheet, which the build names after their content, are kept for a year. A file from `public/` never is, whatever its name. Pages, data and other files have an ETag, and the browser asks before it uses its copy.
- **Unknown addresses.** Visitors get `src/web/not-found.html`. Paths under `/api`, `/data`, `/assets` or `/.well-known` get JSON. So do file names other than `.html` and `.htm`, unless the browser says that a person opened the address (`Sec-Fetch-Mode: navigate`).
- **Health check.** `/healthz` gives `version`, a short hash of the built worker, and `dataCheckedOn`. Two builds of the same files have the same version, so it shows whether a build is live.
- **Crawlers.** `public/robots.txt` asks all of them to stay away until the owner decides otherwise.

## The forms of the data

`src/data/dataset.ts` assembles the records in two ways:

- `publicDataset()` gives `/data/public.json`, which the page and the first assistant read. Its shape is older than the files in `data/` and stays the same until nothing reads it. It holds four measures from January 2026, eight map records, three routes and seven terms, whatever is added to `data/`. Its types are in `src/shared/types.ts`. Tests with made-up records use `toPublicShape()`, which leaves nothing out.
- `siteData()` gives every record in full, in the order to show it. The worker imports it as `virtual:site-data`. It has the type `SiteData`, and one record has a type such as `Entity.Asset`. Both come from `src/shared/types.ts`.

From `siteData()`, the publications in `src/data/publish/` make the files under `/data/v1/`:

| Address                                   | Holds                                                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `index.json`                              | Every series and table: name, unit, months, statuses, when the next month is expected, rule, credit and links to its files |
| `series/<id>.json` and `tables/<id>.json` | The description, the figures, the sources and the files of the publisher that they are from                                |
| `series/<id>.csv` and `tables/<id>.csv`   | The figures, with the notes and the source of each row                                                                     |

A file with figures takes its credit from `creditFor()`, which stops the build when the terms of a source do not allow the figures. `originOfTable()` gives the sources of a table, which are more than one when it repeats series. A row of its CSV file then names each source and file, separated by semicolons, and the earliest day of a check. `series` and `tables` give national figures. A publication with one row for each company, place, licence or incident asks for `'rows'`. The build refuses a JSON file without a credit and a rule. A file without figures says so with `"credit": null`.

`src/shared/csv.ts` writes every CSV file, also those that the page makes. They are UTF-8 and start with a byte order mark, without which Excel shows signs such as ₦ wrongly. A program may have to skip the mark: Python reads such a file with the encoding `utf-8-sig`. A text that a spreadsheet would run as a formula starts with an apostrophe.

Whether a series is up to date depends on today's date. The page works it out with `freshnessOf()` in `src/shared/freshness.ts`, and nothing stores it.

## Golden questions

`npm run test:golden` asks the assistant every question in `tests/golden/<category>.json`, prints how many answers are correct in each category, and lists the silent wrong answers. Those are answers that show a figure for another measure, month or operation than the one asked.

- `npm run test:golden:new` asks the new assistant instead of the one on the site. `npm test` runs both.
- `GOLDEN_ONLY=points,derived` asks only the questions in these files, and `GOLDEN_INTENT=glossary` only those that belong to an intent. [tests/golden/README.md](../tests/golden/README.md) says which belong to which.
- `GOLDEN_SHOW=all npm run test:golden` also lists every other wrong answer. A category name shows that category only.
- `tests/golden/lib/types.ts` describes a case. Expected figures are rules worked out from `data/`. `tests/golden/README.md` says what to look at after a data refresh.
- A file whose name starts with `_` is skipped. A case with the status `pending` is counted and not asked.
- `thresholds.json` sets the fewest cases, the lowest accuracy and the most silent wrong answers allowed: for each assistant, and for a run of the new one that is limited to some questions.
- `tests/golden/lib/` grades and imports nothing from `src/`. `facts.ts` is the only file there that knows the layout of `data/`.
- `tests/golden/options.test.ts` asks everything that the new assistant offers to ask instead.
- `tests/golden/subject.ts` loads the assistant to ask. `legacy.ts` translates the answers of the first one until that is replaced, and asks it about fixed months, so that new figures do not move its score.

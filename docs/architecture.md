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
| `src/shared/`                   | Types, months, units, number formats, CSV and ids. No page and no Node          | types from `src/data/schema.ts`   |
| `src/data/`                     | Describes, reads and checks `data/`. Runs at build time only, never in a bundle | `shared`                          |
| `src/assistant/contract.ts`     | The response of the new assistant                                               | nothing                           |
| `src/assistant/intents/<name>/` | One kind of question each, for the new assistant                                | `assistant`, `shared`             |
| `src/assistant/legacy/`         | The first assistant, which still answers. No changes until it is removed        | `shared`                          |
| `src/worker/`                   | `router.ts` lists the routes; `handlers/<name>.ts` holds one handler each       | `assistant`, `shared`             |
| `src/web/`                      | Browser code, with `pages/<name>/` for one page each                            | `shared`, `assistant/contract.ts` |
| `scripts/`                      | Build, dev server and import, with `ingest/<publisher>/` for one extractor each | `src/data`, `src/shared`          |
| `tests/unit/`                   | Unit tests, in the same folders as the code they test                           | anything                          |
| `tests/golden/`                 | Questions with the answers they need, one `<category>.json` each                | see below                         |
| `tests/e2e/`                    | Browser tests                                                                   | nothing from `src/`               |

`src/shared/`, `src/assistant/contract.ts`, `src/worker/router.ts` and `scripts/lib/` serve several features and belong to none. One person at a time changes them, in a commit of its own, before the features that need the change.

`src/web/main.ts` still holds every page. New pages go into `src/web/pages/`.

## Lists are generated

Pages, assistant intents and data extractors are found by folder, so there is no common list to edit.

1. Add a folder named with lower-case words and hyphens, for example `src/assistant/intents/state/`.
2. Give it an `index.ts` or `index.tsx` whose default export describes the feature.
3. Import the list from `index.gen.ts` in the parent folder. It maps each folder name to that default export, in alphabetical order. A feature that needs another order or a priority says so in its description.

`scripts/generate.ts` writes the `index.gen.ts` files. Git ignores them. `build`, `dev`, `typecheck`, `lint`, `test:unit` and `test:golden` run it first; run `npm run generate` after adding a folder if the editor reports a missing file. A subfolder without an index file stops the build. Shared files of a feature folder sit next to the subfolders, not in one of them.

To add another discovered folder, add its path to `scripts/lib/indexes.ts`.

## Adding a route to the worker

Add a handler in `src/worker/handlers/` and a line to the table in `src/worker/router.ts`. A GET route also answers HEAD. A path without a route is looked up among the static files. Build JSON responses with `respond.ts`, so that they carry the headers in `headers.ts`.

## The two forms of the data

`src/data/dataset.ts` assembles the records in two ways:

- `publicDataset()` gives `/data/public.json`, which the page and the first assistant read. Its shape is older than the files in `data/` and stays the same until nothing reads it. Its types are in `src/shared/types.ts`.
- `siteData()` gives every record in full, in the order to show it. The worker imports it as `virtual:site-data`. It has the type `SiteData`, and one record has a type such as `Entity.Asset`. Both come from `src/shared/types.ts`.

## Golden questions

`npm run test:golden` asks the assistant every question in `tests/golden/<category>.json`, prints how many answers are correct in each category, and lists the silent wrong answers. Those are answers that show a figure for another measure, month or operation than the one asked.

- `GOLDEN_SHOW=all npm run test:golden` also lists every other wrong answer. A category name shows that category only.
- `tests/golden/lib/types.ts` describes a case. Expected figures are rules worked out from `data/`, so a data refresh does not break them.
- A file whose name starts with `_` is skipped. A case with the status `pending` is counted and not asked.
- `thresholds.json` sets the fewest cases, the lowest accuracy and the most silent wrong answers allowed.
- `tests/golden/lib/` grades and imports nothing from `src/`. `facts.ts` is the only file there that knows the layout of `data/`.
- `tests/golden/subject.ts` calls the assistant. It translates the answers of the first one until that is replaced.

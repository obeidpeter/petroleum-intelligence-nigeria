# Architecture

The site is one worker file. It holds the data, the code that writes the pages and the code that answers questions. Nothing is stored at runtime and no other service is called.

```
data/  ->  src/data (read, check, assemble)  ->  scripts/build.ts  ->  dist/server/index.js
```

The worker answers a request for `/about` with a complete HTML page. Links are ordinary links, and every address can be shared. A browser script is added only to the parts that need one, so every page can be read without JavaScript and before a script arrives.

## Folders

A feature is one folder, its data files and its tests. Whoever works on the feature owns those, and changes nothing else, so several people can work at the same time.

| Folder                          | Holds                                                                           | May import                        |
| ------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- |
| `data/`                         | The only place for published facts, one file per record. See [data.md](data.md) |                                   |
| `src/shared/`                   | Types, measures, months, units, number formats, CSV and ids. No page, no Node   | types from `src/data/schema.ts`   |
| `src/data/`                     | Describes, reads and checks `data/`. Runs at build time only, never in a bundle | `shared`                          |
| `src/data/publish/<name>/`      | Makes files that the site serves under `/data/v1/`                              | `data`, `shared`                  |
| `src/assistant/`                | The assistant, see [assistant.md](assistant.md)                                 | `shared`                          |
| `src/assistant/contract.ts`     | The response and the types its parts hand to each other. Types only             | types from `shared`               |
| `src/assistant/taggers/<name>/` | Recognises one kind of thing in a question, such as months                      | `assistant`, `shared`             |
| `src/assistant/intents/<name>/` | One kind of question each                                                       | `assistant`, `shared`             |
| `src/worker/`                   | `router.ts` lists the routes; `handlers/<name>.ts` holds one handler each       | `assistant`, `shared`             |
| `src/web/`                      | The pages. See below                                                            | `shared`, `assistant/contract.ts` |
| `scripts/`                      | Build, dev server and the commands that load figures                            | all of `src/` except `src/web/`   |
| `scripts/ingest/<id>/`          | Reads one kind of publisher file. See [refresh.md](refresh.md)                  | `scripts/lib`, `src/shared`       |
| `tests/unit/`                   | Unit tests, in the same folders as the code they test                           | anything                          |
| `tests/golden/`                 | Questions with the answers they need, one `<category>.json` each                | see below                         |
| `tests/e2e/`                    | Browser tests                                                                   | nothing from `src/`               |

Lint enforces the last column, and a unit test looks at what the browser files were made from. The one exception is `src/worker/index.ts`, which imports `src/web/render.tsx`. Of the assistant, scripts and pages may import `contract.ts` only. The bundles contain no package except Preact and the part of it that writes HTML.

`src/shared/`, the shared parts of `src/assistant/`, `src/worker/router.ts` and `scripts/lib/` serve several features and belong to none. One person at a time changes them, in a commit of its own, before the features that need the change.

## Pages

| Folder in `src/web/` | Holds                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `pages/<name>/`      | One type of page. Nothing imports a page, except the generated list                           |
| `components/<name>/` | A part that several pages use, with its styles and its examples for the gallery               |
| `shell/`             | The document around every page, the navigation, and the pages for errors                      |
| `client/`            | What runs in the browser on every page. Every file in `client/parts/` runs once for each page |
| `lib/`               | Helpers without a look: the query, the look-ups, the search                                   |
| `styles/`            | The tokens and the rules for plain elements and the layout                                    |
| `render.tsx`         | Finds the page for an address and writes it. The worker imports nothing else from `src/web/`  |

A page is a folder with an `index.ts`, whose default export has the type `PageModule` from `lib/page.ts`. The comments there explain each field. [pages.md](pages.md) shows how to build one, with the list of components, and `pages/glossary/` is the example to copy.

1. `paths` are the addresses, such as `/glossary` and `/glossary/:id`.
2. `load()` gets the records, the ids and the query from the address, and today's date in Lagos. It returns what the page shows, a `NotFound`, or a `Redirect`. It reads no clock, so a test can open the page on any day.
3. `head()` gives the title and the description, and `component` draws the page.
4. `addresses()` lists every address, and `examples()` some with a query. The tests open all of them, so a new page is tested without a line in a test.
5. With `nav` the page appears in the header, or `within` names the page there that it belongs to. With `search()` its records are in the site search.

All requests share the records. Their types are read-only, and the tests freeze them, so that one page cannot change what the next one shows. `prepare()` in `render.tsx` works out the words of the site search when the worker starts. `prepare()` in `src/worker/assistant.ts` gets the assistant ready, and the worker calls it after its first response, through the `waitUntil()` of the host. A page module can have a `prepare()` too, for what its first answer would wait for, such as the two maps of the start page.

Rules:

- **Links.** `SiteLink` takes a link as the data writes it, such as `glossary/condensate`. `ExternalLink` shows plain text when an address is not safe to open. Lint refuses `<a>` everywhere else. Only `src/shared/links.ts` knows where a page is, and `lib/labels.ts` how it is called.
- **The query.** A page lists its parameters with `readQuery()` from `lib/query.ts`. It gives a value for each, and a notice for each value that it had to replace. The page shows them with `AddressNotice`.
- **HTML.** Never write HTML strings. JSX escapes every value, and lint refuses `innerHTML` and the like. The `style` attribute is refused too, because the security policy blocks it: use a class, or an attribute in SVG.
- **Styles.** The build joins `styles/tokens.css`, `styles/base.css`, then the `.css` files of `components/` and `shell/` in alphabetical order, into one stylesheet for every page. A page has at most one file of its own, named after its folder, which only that page loads after the first. So a class of one page has no effect on another. No file imports a stylesheet. Every class starts with the name of its file, so the order between components does not matter. The breakpoints are 45, 62.5, 80 and 90em, and colours stand only in the tokens. `tests/unit/web/styles.test.ts` checks this.
- **Components have a gallery.** A file `<name>.gallery.tsx` beside a component shows it in every state. `npm run gallery` serves them all at `/gallery`, a page that only test builds have. The browser tests open it like any other page, so a component is tested in both themes before a page uses it.
- **Calculations** go into `.ts` files without page elements, so that unit tests can import them. What the assistant needs as well goes into `src/shared/`.

### Islands

A part that needs a script is an island: a file `<part>.island.tsx` with a component as its default export, in the folder of a page or a component.

```tsx
<Island of="explore/explorer" when="visible" props={{ series: ['crude'] }} />
```

The worker writes the HTML of the part with its props as JSON beside it. The browser loads the script of the part and draws it again over the same HTML, with `when="now"` as soon as the styles are there, or when the reader comes near with `when="visible"`. Until the first scroll only what is on the screen counts as near, because many readers never go further. A part that keeps what the reader has typed in the address names the beginning of that in `reads`, such as `reads="#quotes="`. It starts at once when the address has it, so a print has the amounts as well.

- **The first drawing must equal the worker's HTML.** Preact does not repair an attribute that differs. Read the clock, the window or the stored settings in an effect. Lint refuses the usual causes, and a browser test compares both drawings.
- **Props are plain JSON and small.** They are part of the page. Fetch what grows with the data from `/data/v1/`, with `fetchJson()` from `lib/fetch-json.ts`.
- **What the reader chose belongs in the address.** `useAddress()` from `lib/address.ts` keeps it there, with the parameters that `load()` reads.
- **Controls that need the script have `data-needs-script`.** They stay hidden without JavaScript, until the script of the part runs, and when it fails. `data-without-script` is for the button of a form that the script answers by itself. It comes back when the script fails.
- **A failure keeps the page readable.** When a script does not load or a part throws, the HTML of the worker comes back with a note.
- **What was typed before the script arrived stays**, and the part gets an `input` and a `change` event for it.
- No part takes the focus while the page loads. When a control moves or is disabled after it was pressed, use `useFocusAfterRender()`.
- An island cannot stand inside another one.

### Figures, charts and maps

- **One form of each measure.** `shownMeasures()` in `src/shared/shown.ts` gives every measure under the name, in the unit and with the digits that all pages use, also the ones that the site works out from others, which `src/shared/measures.ts` defines. The charts, the tables, the search and the sentences start from it. `words.ts`, `summary.ts`, `coverage.ts` and `parts.ts` beside it say in words what several pages say.
- **Two official figures.** The series keeps the monthly table of the publisher. What a later report gives for a whole year is in `annual` of the series, and the months that it gives again are in a table in `data/tables/`, which `lib/reconciled.ts` reads. The explorer and the catalogue show both.
- **Charts.** `chartProps()` runs in the worker and picks the months, the statuses and the sources, which are the props of the island `chart/chart`. The worker writes the readout and the table, and the script draws the lines. The same shapes make the image that a reader saves.
- **Maps.** The worker draws the first view as part of the page. The script then loads `/data/v1/map/ground.json` and `records.json`, once for all maps of a page, and draws on. When they do not arrive, the picture stays.
- **What each costs.** A page loads the script of a chart or a map only when it has one, and with `when="visible"` only when the reader comes near. The build prints the sizes.

### Lists with filters

A list with filters is a form that asks for the same page with other values after the "?". The page filters the list in `load()`, which works without JavaScript. Put the fields into `LiveForm` and the list into an element whose id is `results`. In the browser the list then follows the reader while they type, and so do the count, the address and the title. The link that clears the filters works in the same way. No page needs a script for it. The sentence about a wrong value in the address goes when the reader changes that value. Values in the address that belong to an island on the same page are named in `keep`, and stay when a filter changes.

### What runs on every page

Each file in `src/web/client/parts/` has a function as its default export, which runs once when the page has loaded. Copy buttons are one of them: `<button data-copy="#citation">` copies the text of an element, `data-copy="address"` the address of the page, and `data-with-address` adds the address to a text, or the address that is its value. Where a browser refuses, a field with the same text appears, already selected. `client/parts/find-box.ts` adds suggestions to the search in the header, which without it is a form that leads to the search page.

`client/first-paint.ts` is a small file of its own that sets the theme before anything is drawn and says that scripts run. When the main script does not arrive, it takes that back, and the page is the one for readers without JavaScript.

- **The address.** Live forms and islands put what the reader chose into the address without a step in the history, always through `lib/shown-address.ts`. When the Back button leads to an address that is not the one shown, `client/parts/back-button.ts` loads the page.
- **After midnight** the Back button or an open tab would show yesterday's page with yesterday's "days left". `client/parts/kept-pages.ts` loads it again. When the reader has typed something, it offers that instead.

### Limits

| What                                                                | Limit               |
| ------------------------------------------------------------------- | ------------------- |
| A first visit to `/`: HTML, styles and scripts, without later parts | 200 KB uncompressed |
| The HTML of any page                                                | 200 KB              |
| The scripts that every page loads                                   | 40 KB               |
| The worker                                                          | 5 MiB               |
| The memory of the worker after every page and 200 questions         | 80 MB               |
| Writing a page, the middle of several tries                         | 10 ms               |
| The first page that a worker writes after its start                 | 80 ms               |
| The start of the worker, with the search and some maps prepared     | 600 ms              |
| The assistant's preparation, after the first response               | 400 ms              |
| The first question after that                                       | 100 ms              |

The host does not say how long a request or a start may take, so the last five are budgets and not its rules. They are times of the processor in Node. The host runs on Cloudflare Workers. [Cloudflare's limits](https://developers.cloudflare.com/workers/platform/limits/) are one second for a start, with the time to read the code, and 128 MB of memory. A version that starts more slowly is refused when it is published. The budgets leave room below both, because machines differ: the start took 0.3 seconds on the build machine and 0.45 on the one that GitHub runs the checks on. Other programs on the same machine make them longer and never shorter, so a test that finds a time above its limit measures again and takes the least. The start prepares the search and some maps, because the first page would wait for them. The assistant is prepared after the first response, when no reader waits: it answers one question that nobody sees. Each question that the page `/ask` offers is measured as the first one after that. An example in a gallery file that works something out is a function, or every start of a test build would pay for it. `npm run test:limits` checks all of them, apart from the unit tests, which run many at once and make every time longer. The build prints the sizes. The limits for pages also have to hold with twice as many records and months, and each kind of page and each address from `examples()` is measured on its own.

### Browsers

The oldest supported browsers are Chrome and Edge 93, Firefox 92 and Safari 15.4, also on phones. esbuild rewrites newer syntax for them but adds no missing functions. So `src/web/tsconfig.json` allows only the functions of ES2022, lint refuses newer ones of the browser itself, such as `URL.canParse()`, and a browser test opens every type of page without them. Code in `src/shared/` runs in the browser as well and follows the same rule. In styles they lack `@layer`, `@container`, `:has()`, nesting and `dvh`, and one unknown selector in a list makes them drop the whole rule.

### Tests

- `tests/unit/web/site.ts` opens an address in Node as the worker would and gives the page to query. Tests of a page are in `tests/unit/web/pages/<name>.test.ts` and pass a fixed day.
- `tests/unit/web/every-address.test.ts` opens every address of the site: headings, titles, ids, links, parameters, classes, forgotten values, and elements that a browser would nest in another way.
- `tests/e2e/every-page.spec.ts` opens one address for each pattern in a browser: accessibility in both themes, 320 px and large text, the security policy, no JavaScript.
- `tests/unit/web/one-site.test.ts` compares pages with each other: the newest figure of a measure is the same wherever it stands.
- `tests/fixtures/pages/` has pages that only test builds contain. They show the frame at work and fail on purpose, so the tests of the frame depend on no real page.
- Expected values come from `data/` and never from the code under test.

## Lists are generated

Pages, assistant taggers and intents, published files, and data extractors are found by folder, so there is no common list to edit. The same goes for islands and for the parts that run on every page, which are found by file.

1. Add a folder named with lower-case words and hyphens, for example `src/assistant/intents/state/`.
2. Give it an `index.ts` or `index.tsx` whose default export describes the feature.
3. Import the list from `index.gen.ts` in the parent folder. It maps each folder name to that default export, in alphabetical order. A feature that needs another order or a priority says so in its description.

`scripts/generate.ts` writes the `index.gen.ts` files, and packs the assistant's list of ordinary words into `common-words.gen.ts`. Git ignores them. `build`, `dev`, `typecheck`, `lint`, `test:unit` and `test:golden` run it first; run `npm run generate` after adding a folder if the editor reports a missing file. A subfolder without an index file stops the build. Shared files of a feature folder sit next to the subfolders, not in one of them.

`npm run ingest` uses the list of `scripts/ingest/`.

To add another discovered folder, add its path to `scripts/lib/indexes.ts`.

## Adding a route to the worker

Add a handler in `src/worker/handlers/` and a line to the table in `src/worker/router.ts`. A GET route also answers HEAD, and every route answers OPTIONS and refuses other methods. A path without a route is looked up among the static files.

- Build JSON responses with `respond.ts`. They are never cached.
- To refuse a request, throw a `Refusal` with a reason the visitor may read. Any other error becomes a 500 with a random id, and one log line with the same id. Never log a question, an identity or an address.
- Read a JSON body with `readJsonObject()`, which checks its type, size and form. A page with `acceptsForm` gets the fields of a form of at most 8,000 bytes; other pages refuse POST.
- Use web-standard names only. The host does not say which Node modules it has, so a unit test runs the built worker without any.

## What the worker sends

`src/worker/headers.ts` has the headers and the reasons for them. The router adds the security headers to every response.

- **Security policy.** Scripts and styles come from this site only and nothing may be inline. The JSON beside an island is data, which the policy does not block. Framing is not restricted yet; `headers.ts` says why and when to change that.
- **Caching and static files.** Scripts and styles, which the build names after their content, are kept for a year. A file from `public/` never is, whatever its name. Data and other files have an ETag, and the browser asks before it uses its copy. Larger bundled static files are stored with raw DEFLATE (`scripts/lib/static-files.ts`) and inflated on demand for `GET` requests (`src/worker/inflate.ts`), skipping decompression on `304` and `HEAD`. The tag of a page is made of the version, today's date in Lagos and the address, so an unchanged page is not even written again. The answer to a form may stay in the browser of the reader, where the Back button needs it, and nowhere else.
- **One spelling.** Capitals, a slash at the end and `/index.html` lead to the one address of a page, always on the same host.
- **Errors on a page.** People get a page with the id from the log, and programs get JSON.
- **The site search.** `src/web/lib/search.ts` ranks what `lib/entries.ts` lists: names first, then everyday words, then texts, and a word that is not there is read as the nearest one. The worker prepares this when it starts and not with the first search. `/search?q=` shows all results by kind, with the answer first when the words name one thing. `/api/find?q=` gives the first eight as JSON for the suggestions below the field. Without them the form still leads to the page.
- **The assistant.** `POST /api/ask` takes `{ "question": "…" }` and gives the `AskResponse` of `src/assistant/contract.ts`. A question may have 420 characters. A longer one is refused and never cut, and so is a list of questions. `src/worker/assistant.ts` is the only file that calls the assistant (through `src/worker/understanding/`). `prepare()` asks it one question after the first response of a worker, so that the first reader who asks something does not wait. It passes on the records, the day in Lagos and whether the visitor is a reviewer; nothing else in a request counts. When the assistant fails, the visitor gets an answer that says so, and the log one line without the question. The page `/ask` calls the same function for a form, and `src/web/pages/ask/` sends the other questions to this address.
- **Dated series CSV export.** `GET /api/series.csv?s=<id>&from=<YYYY-MM>&to=<YYYY-MM>` exports a single public monthly series (up to 360 months) as an uncached CSV with sources, statuses and revisions.
- **The feed.** `/feed.xml` has the records in `data/changes/` as Atom.
- **The sitemap.** `/sitemap.xml` lists every canonical page address from `listPages()` with `data.site.checkedOn` as `lastmod`, ready for crawlers once the owner lifts the pilot restrictions in `robots.txt` and `headers.ts`.
- **Long addresses.** More than 4,000 characters get HTTP 414. A search field takes far fewer.
- **Unknown addresses.** Visitors get the page `src/web/shell/not-found.tsx`. Paths under `/api`, `/data` or `/.well-known` get JSON, and so do file names under `/assets`, where the pages of the facilities are as well. Elsewhere it is the same for file names other than `.html` and `.htm`, unless the browser says that a person opened the address (`Sec-Fetch-Mode: navigate`).
- **Health check.** `/healthz` gives `version`, a short hash of the built worker, and `dataCheckedOn`. Two builds of the same files have the same version, so it shows whether a build is live.
- **Crawlers.** `public/robots.txt` asks all of them to stay away until the owner decides otherwise.

## The forms of the data

`src/data/dataset.ts` assembles the records in two ways:

- `publicDataset()` gives `/data/public.json`, for programs that read the first version of this site. No page and no part of the assistant reads it, and `npm run smoke` compares its figures with `data/`. Its shape is older than the files in `data/` and stays the same. It holds four measures from January 2026, eight map records, three routes and seven terms, whatever is added to `data/`. Its types are in `src/shared/types.ts`. Tests with made-up records use `toPublicShape()`, which leaves nothing out.
- `siteData()` gives every record in full, in the order to show it, for the pages and the assistant. The worker imports it as `virtual:site-data`. It has the type `SiteData`, and one record has a type such as `Entity.Asset`. Both come from `src/shared/types.ts`.

From `siteData()`, the publications in `src/data/publish/` make the files under `/data/v1/`:

| Address                                                                 | Holds                                                                                                                                                                                                                |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.json`                                                            | Every series, every measure that the site works out and every table: name, unit, months, statuses, when the next month is expected (`null` for a publisher without a fixed day), rule, credit and links to its files |
| `series/<id>.json` and `tables/<id>.json`                               | The description, the figures, the sources and the files of the publisher that they are from                                                                                                                          |
| `series/<id>.csv` and `tables/<id>.csv`                                 | The figures, with the notes and the source of each row                                                                                                                                                               |
| `derived/<id>.json` and `derived/<id>.csv`                              | A measure that the site works out, such as condensate: the formula, the figures, and the sources and files of the series it is made from                                                                             |
| `shown/<id>.json`                                                       | Each measure as the pages show it, also one that the site works out, in the short form of `src/shared/packed.ts`                                                                                                     |
| `map/ground.json`                                                       | The land, the sea and the states that a map draws, from `data/geo/ground.json`                                                                                                                                       |
| `map/records.json`                                                      | Every facility: name, kind, place, how exact the place is, operator and status                                                                                                                                       |
| `map/records/<id>.json`                                                 | What the record of one facility says beyond that: its description, the day of its status, its capacity and its sources                                                                                               |
| `calendar/all.ics`, `calendar/kinds/<kind>.ics` and `calendar/<id>.ics` | Every date, those of one kind, and one event, as iCalendar files. They change with the records and never with the clock                                                                                              |

A file with figures takes its credit from `creditFor()`, which stops the build when the terms of a source do not allow the figures. `src/shared/origins.ts` says which source and file a figure comes from, for the files and the pages, and `originOfDerived()` there says it for a figure that is worked out from several. `originOfTable()` gives the sources of a table, which are more than one when it repeats series. A row of its CSV file then names each source and file, separated by semicolons, and the earliest day of a check. The credit of `map/records.json` is for the places, which come from open geodata; the file and the page of each facility name its other sources. The only figure in the file of a facility is its capacity, so the credit there is for that. `series` and `tables` give national figures. A publication with one row for each company, place, licence or incident asks for `'rows'`. The build refuses a JSON file without a credit and a rule. A file without figures says so with `"credit": null`.

`src/shared/csv.ts` writes every CSV file, also those that a page makes. They are UTF-8 and start with a byte order mark, without which Excel shows signs such as ₦ wrongly. A program may have to skip the mark: Python reads such a file with the encoding `utf-8-sig`. A text that a spreadsheet would run as a formula starts with an apostrophe.

A publication can also make `.geojson`, `.ics` and `.xml` files. [pages.md](pages.md#files-that-a-page-offers) has an example.

Whether a series is up to date depends on today's date. A page works it out with `freshnessOf()` in `src/shared/freshness.ts`, and nothing stores it.

## Golden questions

`npm run test:golden` asks the assistant every question in `tests/golden/<category>.json`, prints how many answers are correct in each category, and lists the silent wrong answers. Those are answers that show a figure for another measure, month or operation than the one asked.

- `GOLDEN_ONLY=points,derived` asks only the questions in these files, and `GOLDEN_INTENT=glossary` only those that belong to an intent. [tests/golden/README.md](../tests/golden/README.md) says which belong to which.
- `GOLDEN_SHOW=all npm run test:golden` also lists every other wrong answer. A category name shows that category only.
- `tests/golden/lib/types.ts` describes a case. Expected figures are rules worked out from `data/`. `tests/golden/README.md` says what to look at after a data refresh.
- A file whose name starts with `_` is skipped. A case with the status `pending` is counted and not asked.
- `thresholds.json` sets the fewest cases, the lowest accuracy and the most silent wrong answers allowed: for all questions, and for a run that is limited to some of them.
- `tests/golden/lib/` grades and imports nothing from `src/`. `facts.ts` is the only file there that knows the layout of `data/`.
- `tests/golden/options.test.ts` asks everything that the assistant offers to ask instead.
- `tests/golden/subject.ts` loads the assistant with all of `data/`, as the worker does.

# Petroleum Intelligence Nigeria

Owner-private Sites pilot for ministry review. The published content uses public petroleum records. The reviewer test fixture is synthetic and available only to a server-side role.

## Run the pilot

Use Node.js 22.18 or later. The published site is one file with everything bundled into it; nothing is installed at runtime.

```sh
npm ci
npm run build
npm test
npm run dev
npm run check
```

`npm run build` deletes `dist/` before it starts, and `npm test` builds first, so a failed build cannot be hidden by an older bundle. `npm run check` runs everything the pull request checks run: formatting, lint, types, build, unit tests, golden questions and browser tests. The browser tests need Chromium once: `npx playwright install chromium`. They build the site and serve it on port 4173; set `E2E_PORT` to use another port.

Prettier formats the code and data. Run `npm run format` after editing or importing data. To keep formatting-only commits out of `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone.

The code is TypeScript. Node runs the scripts and tests directly, and esbuild bundles the site:

- `src/web/` is the browser code, written in TSX and rendered by Preact. The build gives its script and stylesheet names that contain a hash of their content, and serves them under `/assets/`.
- `src/worker/` is the Cloudflare Worker, `src/assistant/` answers questions and `src/shared/` holds types and helpers for both sides.
- `src/data/` reads and checks the files in `data/`.
- `tests/golden/` holds questions for the assistant with the answers they need. `npm run test:golden` asks them and prints the accuracy.
- Files in an optional `public/` folder are served as they are, at the same path.

[docs/architecture.md](docs/architecture.md) explains the folders, how pages and question types are added, and which files are generated.

The build validates the source, status, period and value of each series, checks crude and combined oil consistency, verifies the gas relationship, and checks atlas and founder references. A problem stops the build and is listed with its file and record. The output is `dist/server/index.js` and `dist/.openai/hosting.json`. Source maps go to `.cache/sourcemaps/` and are not published.

`npm run dev` builds the site into its own folder, serves it at `http://localhost:3000` to this computer only, and rebuilds it when a file in `src/`, `data/` or `public/` changes. Set `PORT` to use another port. The browser's developer tools show the original source. A narrow viewport QA iframe is available at `/__qa/mobile`. The server ignores any visitor identity a browser sends. To test as a reviewer, start it with `DEV_REVIEWER_ID=any-name npm run dev`.

## Refresh public data

1. Check the regulator publications linked in `data/sources.json`. Keep each verified source release in the steward's controlled evidence archive. Record a publication date, reporting period, methodology, geography, units, limitations, reuse and cadence. Retain a copy and checksum under the regulator's reuse terms.
2. Add a new source entry with a unique ID. Keep older source entries where observations still reference them. Enter only verified national monthly observations. Keep records with zero separate from `null` and status `missing`. Use the source's stated provisional or reported status and record documented revisions.
3. Prepare a reviewed JSON file containing `checkedOn` and an `observations` array. Each observation has `metric`, `period` (YYYY-MM), `value`, `status` and `source` (source ID). If a previously reported number changes, add `revisionNote`. Run `node scripts/import-series.ts /absolute/path/reviewed-observations.json`.
4. Review the change list and Git diff. Compare values and units against the original table. Repeat the build, update snapshot expectations in tests when the verified values change, and test filters, downloads and the assistant. Keep superseded snapshots in Git. An editor approves correct sources, differences and disclosures before publishing the new revision through Sites.
5. Check GIS assets and founder permit or estimate sources on their own schedules. Edit the cited asset profile in `data/gis.json` and verify its geographic precision. Review regulator guidance and dated quotes before changing founder cost or permit assumptions.

## Permissions and AI

Cloudflare Sites provides authenticated visitor identity in `oai-authenticated-user-id`. Grant any future synthetic reviewer role using the restricted `REVIEWER_USER_IDS` Sites secret with approved, site-specific IDs. The hosted pilot is configured without reviewer IDs. The local test calls the Worker with a synthetic trusted identity and checks both the denied and allowed results. Production identity trust and data classification require review before loading any internal dataset.

The assistant uses text matching and allowlisted operations over the same structured data as the dashboard. It does not require a model service. Briefings and charts use published records and explicit calculations. Add a model integration only after approval, with the same read-only data scope and server-side access boundary.

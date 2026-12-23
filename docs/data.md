# The files in data/

Every published fact is in `data/`, one file per record. `src/data/schema.ts` lists the fields of each file, and `npm run validate` checks all of them.

| Path                 | Holds                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `site.json`          | The day the figures were last checked, notes for the whole site, and sources to list that no record cites |
| `sources/<id>.json`  | A cited document or page, with its limits, terms of use and the last check of its link                    |
| `releases/<id>.json` | A downloaded publisher file: address, checksum, size and the months it covers                             |
| `series/<id>.json`   | One measure by month                                                                                      |
| `tables/<id>.json`   | A national snapshot that is not a series of months, such as licence counts                                |
| `states.json`        | The 36 states and the Federal Capital Territory                                                           |
| `layers.json`        | The layers of the map. Each has its own shape, and a group shares one colour                              |
| `assets/<id>.json`   | A record on the map                                                                                       |
| `routes/<id>.json`   | A business route with costs, steps, permits and reasons to stop. Amounts are in naira                     |
| `fees/<id>.json`     | The rows of a fee schedule that a route, a guide section or an event refers to                            |
| `glossary/<id>.json` | One term                                                                                                  |
| `guide/<id>.json`    | One section of a written guide                                                                            |
| `calendar/<id>.json` | A regulatory event                                                                                        |
| `blocks/<id>.json`   | A block of a licensing round                                                                              |
| `topics/<id>.json`   | A subject the site does not cover, with the reason and the nearest thing it does cover                    |
| `geo/`               | The boundary file, and `boundary.json` with its credit, licence and changes                               |

A folder without records does not exist yet. To add a record, add a file. No list, count or unit test needs a change.

## Rules

- The name of a file is the `id` of its record: lower-case words joined by hyphens.
- Dates are `YYYY-MM-DD` and months are `YYYY-MM`. Positions are longitude, then latitude.
- Dates that say when something was checked, published or decided cannot lie in the future. One day is allowed for time zones. `reviewBy`, `effectiveOn` and the days of events may.
- Text is plain and on one line. HTML tags, two spaces in a row, invisible characters and unusual spaces are refused. Links start with `https:` and hold no user name.
- An unknown or misspelt field is refused. Leave an optional field out when the fact is not known; do not guess it. A field that is given twice is refused too.

## Sources and terms

Records name a source by its id. The title, the publisher and the address are kept once, in `data/sources/`, and `cites` adds the page or section with `locator`. Every source in `data/` is used: a record cites it, or `site.json` names it in `listedSources`.

`terms.policy` of a source decides what may come from it:

| Policy       | Allows                                                                               |
| ------------ | ------------------------------------------------------------------------------------ |
| `publish`    | Single rows. Needs the status `open-licence` or `stated`                             |
| `aggregates` | National and zone figures, averages, rankings and shares, and the rows of fee tables |
| `link`       | A link and our own words, no figures. The only policy for the status `restricted`    |

The status `not-applicable` also allows `link` only. It is for a page that the site only links to.

`terms.statement` holds the publisher's own words, or what was read without finding any. It is a note for the next check. Readers see the text that `src/shared/terms.ts` makes from the policy and the status, and the publisher's words only when they allow something. With the status `stated`, leave out the list of pages read, because readers see the whole statement.

## Links between pages

A record links to a page of this site as `page` or `page/id`: `home`, `explore/<series>`, `map/<asset or layer>`, `states/<state>`, `assets/<asset>`, `business/<route>`, `fees/<table>`, `guide/<section>`, `licensing`, `calendar`, `glossary/<term>`, `catalogue/<series or table>`, `sources/<source>`, `changes`, `about` or `ask`. `src/shared/links.ts` turns a link into an address, so a page can move without a change to the data. The nearest pages of a topic may also be `https:` addresses.

## Costs and fees

Each cost of a business route has a basis:

| Basis             | Amount                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `statutory`       | None of its own. `fee` names a row of a fee table, and `quantity` how many times it is paid |
| `published-price` | `low` and `high`, and the source                                                            |
| `assumption`      | `low` and `high`                                                                            |
| `quote`           | None, because it is not known. The label names what to ask for, and `note` says whom to ask |

`startup`, `workingCapital` and `workingCapitalBasis` go together. A route has them only when every cost has an amount in naira. A cost needs `quantity` when its fee row is a rate, with `per`.

A row of a fee table keeps the amount and the text as the schedule prints it. An amount of `null` means that there is no single amount and the printed text says what applies. It never means zero. A table has the status `in-force` and the day it took effect in `effectiveOn`, or the status `start-date-unconfirmed`.

## What is checked between files

- **References.** Every id, fee row and site link names a record that exists. Two records of a kind share no name or alias.
- **Use.** Something cites every source and refers to every fee row.
- **Sources.** Two sources do not share an address, and one `publisherId` has one publisher name.
- **Terms.** Series, tables, fee tables and capacities come from a source that allows figures, and blocks from one that allows single rows. A table from an `aggregates` source has no row or column for a single company, licence, incident, terminal, state or asset.
- **Figures.** A series has at least one figure. Every month from the first to the last is listed, in order and once; a month without a figure has the value `null`. No figure is for a month after `checkedOn` in `site.json`. A part, such as crude oil, is never larger than the series in its `partOf`. A figure that differs by more than 40% from the one before it needs a `note`. Once one figure of a series names its release, all of them must, and the release must cover the month.
- **Units.** `src/data/checks/units.ts` lists the units of series, each with its `quantity`, the ways to show it, and a size that no national figure reaches. A series in a new unit needs an entry there.
- **Tables.** Each row has one cell for each column, of the type of the column. The first column names the row, and no name appears twice.
- **Map records.** Positions lie in a box around Nigeria and its waters. An onshore record with the precision `site` or `locality` lies in one of its states, or within 0.15 degrees of it. The mark of a `region` or a `corridor` may be 0.5 degrees away. An offshore record lists no state, and lies in none by more than 0.15 degrees. No asset or layer has the id `all` or `gas`, which name views of the map. The precision `site` needs a position that a source states or an open data point. A capacity does not come from a table of statistics. A `status` other than `not-stated` needs a date, and `operating` needs evidence dated 2025 or later.
- **Business routes.** The costs add up to `startup`. The page needs the steps `customers`, `validation`, `launch`, `first-customer`, `equipment`, `permits`, `safety` and `intelligence`; others may follow. Each permit has its own place in the order.
- **Guides.** A section of `petroleum-industry-act` or `licensing-round` cites a source. The sections of a guide have different places in the order.
- **States.** Each state has one area in the boundary file, and each area has one state.

## Drafts

New records can be checked before they are in `data/`. Put them in a folder laid out like `data/`, such as `drafts/sources/<id>.json` and `drafts/glossary/<id>.json`, and run:

```sh
npm run validate -- --with drafts --only drafts
```

`--with` checks `data/` together with a folder, and can be given several times. A draft takes the place of the file of the same name in `data/`, and two drafts of the same file must be equal. A draft of `states.json` or `layers.json` is the whole file. Sources and fee rows that nothing uses are warnings.

`--only` shows the problems and warnings of the files whose path contains the text. The command then fails for those problems only.

## Add a kind of record

A new folder, such as `data/depots/`, needs these steps. If one of the first four is left out, `npm run typecheck` or a unit test says which.

1. `src/data/schema.ts`: write the schema and list it in `folders`, or in `lists` when all records are in one file. Loading, `npm run validate` and `SiteData` know it from there.
2. `src/data/checks/references.ts`: say in `words` what one is called in an error message.
3. `src/shared/kinds.ts`: add an entry to `namedKinds`, with the names of a record, its longer texts, whether the names are ordinary words, and its page. From this entry come the check for names used twice, the names that the assistant recognises, and the links to the records. A kind without names of its own goes into `withoutNames`.
4. `tests/fixtures/large.ts`: add some made-up records, as many as are expected. The tests of the assistant ask for each kind by name.
5. `src/shared/links.ts`: when a page can show one record, add the kind to that page.
6. `src/data/checks/`: add a check for what the schema cannot see, such as a date that depends on another file.
7. Add a row to the table at the top of this page.

The assistant then finds the names and links the records. For a question about them to get an answer, an intent has to use them; see [assistant.md](assistant.md).

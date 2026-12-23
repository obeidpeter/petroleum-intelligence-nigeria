# The files in data/

Every published fact is in `data/`, one file per record. `src/data/schema.ts` lists the fields of each file, and `npm run validate` checks all of them.

| Path                 | Holds                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------- |
| `site.json`          | The day the figures were last checked, and notes that apply to the whole site          |
| `sources/<id>.json`  | A cited document or page, with its limits, terms of use and the last check of its link |
| `releases/<id>.json` | A downloaded publisher file: address, checksum, size and the months it covers          |
| `series/<id>.json`   | One measure by month                                                                   |
| `states.json`        | The 36 states and the Federal Capital Territory                                        |
| `layers.json`        | The layers of the map, each with its own colour and shape                              |
| `assets/<id>.json`   | A record on the map                                                                    |
| `routes/<id>.json`   | A business route with costs, steps and permits. Amounts are in naira                   |
| `fees/<id>.json`     | A dated table of statutory fees                                                        |
| `glossary/<id>.json` | One term                                                                               |
| `guide/<id>.json`    | One section of a written guide                                                         |
| `calendar/<id>.json` | A regulatory event                                                                     |
| `blocks/<id>.json`   | A block of a licensing round                                                           |
| `topics/<id>.json`   | A subject the site does not cover, with the reason and the nearest thing it does cover |
| `geo/`               | The boundary file, and `boundary.json` with its credit, licence and changes            |

A folder without records does not exist yet. To add a record, add a file. No list, count or test needs a change.

## Rules

- The name of a file is the `id` of its record: lower-case words joined by hyphens.
- Dates are `YYYY-MM-DD` and months are `YYYY-MM`. Positions are longitude, then latitude.
- Text is plain and on one line. HTML tags are refused. Links start with `https:`.
- An unknown or misspelt field is refused. Leave an optional field out when the fact is not known; do not guess it.

## What is checked between files

- **References.** Every id that a record names exists. Two records of a kind share no name or alias.
- **Terms.** `terms.policy` of a source decides what may come from it. `publish` allows single rows, `aggregates` allows national and zone figures, averages, rankings and shares, and `link` allows no figures. Fee tables and blocks are single rows.
- **Figures.** Months are in order and appear once, and none is later than `checkedOn` in `site.json`. A part, such as crude oil, is never larger than the series in its `partOf`. A figure that differs by more than 40% from the one before it needs a `note`. Once one figure of a series names its release, all of them must, and the release must cover the month.
- **Map records.** Positions lie in a box around Nigeria and its waters. An onshore record with the precision `site` or `locality` lies in one of its states, or within 0.15 degrees of it. A `status` other than `not-stated` needs a date.
- **Business routes.** The costs add up to `startup`. A cost that is not an assumption names its source. The page needs the steps `customers`, `validation`, `launch`, `first-customer`, `equipment`, `permits`, `safety` and `intelligence`; others may follow.
- **States.** Each state has one area in the boundary file, and each area has one state.

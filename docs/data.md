# The files in data/

Every published fact is in `data/`, one file per record. `src/data/schema.ts` lists the fields of each file, and `npm run validate` checks all of them.

| Path                 | Holds                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `site.json`          | The day the figures were last checked, notes for the whole site, and sources to list that no record cites |
| `sources/<id>.json`  | A cited document or page, with its limits, terms of use and the last check of its link                    |
| `releases/<id>.json` | A downloaded publisher file: address, checksum, size and the months it covers                             |
| `series/<id>.json`   | One measure by month                                                                                      |
| `tables/<id>.json`   | A national snapshot that is not a series of months, such as licence counts                                |
| `balances/<id>.json` | Series that add up to another one, how exactly, and the months in which they do not                       |
| `changes/<id>.json`  | Something that changed on the site and that a reader would want to know                                   |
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
| `geo/`               | The boundary file, `boundary.json` with its credit, licence and changes, and `ground.json`                |

`geo/ground.json` is what the map draws under its marks: the states, the coasts and borders round them, and the distances from the coast. Nobody edits it. `npm run ground -- <file>` makes it from the publisher's file of the states and from Natural Earth, which comes with the package `world-atlas`. `sourceDownload` in `boundary.json` says where the first one is. Run it again when either has changed; it takes a minute or two. The boundary file beside it only checks where records lie.

A folder without records does not exist yet. To add a record, add a file. No list, count or unit test needs a change.

## Rules

- The name of a file is the `id` of its record: lower-case words joined by hyphens.
- Dates are `YYYY-MM-DD` and months are `YYYY-MM`. Positions are longitude, then latitude.
- Dates that say when something was checked, published or decided cannot lie in the future. One day is allowed for time zones. `reviewBy`, `effectiveOn` and the days of events may.
- Text is plain and on one line. HTML tags, two spaces in a row, invisible characters and unusual spaces are refused. Links start with `https:` and hold no user name.
- `contact` in `site.json` is where readers report a mistake: a web page or a `mailto:` address. It is left out, because this site has no public contact address. If that changes, add it and correct `guide/about-corrections.json`, which says so.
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

A fee, a penalty, a minimum or a deadline in a law or a public notice is a rule that readers have to meet, not a figure of a dataset. A route, a guide section or an event may state it in our own words, with the section, whatever the policy. Sources with the status `restricted` are the exception: no amount is taken from them.

`terms.statement` holds the publisher's own words, or what was read without finding any. It is a note for the next check. Readers see the text that `src/shared/terms.ts` makes from the policy and the status, and the publisher's words only when they allow something. With the status `stated`, leave out the list of pages read, because readers see the whole statement.

`published` starts with the date, and says in brackets what it is the date of when that is not the publication: “6 July 2026 (PDF created)”. A page without a date has “No date shown on the page”. How often an issue comes goes into `frequency`, and anything a reader has to know into `gaps`.

`"ended": true` says that no newer issue will come under this record: the publisher has stopped, or the next one has a record of its own, such as the annual report of the next year. `npm run due` then stops asking for a newer version of the tables from it.

Only a statement with the status `stated` is in the worker. The build leaves out the others, so no page can show them.

`link.status` says what the last check of the address found: `ok`, `dead` or `unreachable`. It is `by-hand` where the publisher asks automated tools to stay out, and `checkedOn` is then the day on which a person last opened the address. A test compares these sources with the list in `scripts/check-links.config.ts`.

## Figures and where they come from

Figures are loaded with `npm run ingest`, which reads a publisher's file. [refresh.md](refresh.md) shows how. The rest of a series or a table, such as its name and its unit, is written by hand.

The page of a series or a table puts the first sentence of `description` at the top. The rest of it and `method` stand further down under “What is counted, and how”, so the second sentence and the first one of `method` name what they are about and do not begin with “It” or “This”.

Each figure has a `status`: `reported`, `provisional`, `revised` with a `revisionNote`, or for a month without a figure `missing` when the publisher skipped it and `not_yet_published` when it is still to come. A month before the newest figure is never still to come. A `note` explains an unusual figure to readers.

`release` of a figure or a table names the publisher's file in `data/releases/`. Only the series in `awaitingRelease` of `site.json` may still go without. `extractor` of a release names the folder in `scripts/ingest/` that reads the file.

When the rows of a table are from several files of one publisher, such as one for each year, `rowReleases` names the release of each row, in order, and `release` is the newest of them. The CSV file then gives each row the address of its own file. A column that repeats the figures of a series names it in `series`. The published files then also credit the source of that series and list its files. The rows of such a table are named by months.

When a column comes from another file than the table, `releases` of the column names it, and a column that the site works out from two files names both. The page, the citation and the published files then name every document, each with the columns that it gives. A table has either `rowReleases` or columns with `releases`, not both.

`lastRow` marks a last row that is the `total` of the rows above it, or the whole `year` of these months. A year holds averages weighted by the days in each month, and percentages worked out from those averages. The page sets it apart, and the files say so, so that nobody adds it up again.

`cadence` of a series says how long after the end of a month its figure comes. No publisher here promises a day, so the pages say "expected", and "later than usual" two weeks after that:

- `{ "lagDays": 13 }` when several issues show about the same delay. It is the number of days within which nearly all of them were there, counted from the day on which the file could be downloaded and not from a date printed in it.
- `{ "lookAfterDays": 90 }` when the files come irregularly, or when too few of them have a known day. The pages then say that the month was not out on the day in `checkedOn` of the source and that no usual day for it is known, and they never call it late. The number is for `npm run due` only, which asks for a look from that day on.

`annual` of a series holds what a report of the publisher prints for a whole year: the total of a volume or the average of a daily rate, in the unit of the series, with the report as `source` and the page and table in `locator`. It never replaces a month. Where it is not what the months give, the yearly table of the explorer and the page of the series show both, and the site works out the same for the measures that it derives from two series. Take the figure from the report of that year, or from a later one that calls it reconciled. The validation refuses a year without a month on record and a figure less than half or more than twice of what the months give, because that is a wrong unit.

`smallChange` of a series is meant for small counts and remainders. A change of that size or less needs no note, even when it is more than 40%.

## Balances

A balance names a `total`, its `parts`, and a `tolerance`: `absolute` in the unit of the series, `relative` as a fraction of the total (0.001 is 0.1%), or both. A month passes when it meets either.

```json
{
  "id": "gas-use",
  "title": "Field use, domestic sales and exports make up the gas that was used",
  "total": "gas-utilised",
  "parts": ["gas-field-use", "domestic", "gas-exports"],
  "tolerance": { "absolute": 0.05 },
  "exceptions": [{ "period": "2024-05", "note": "The publisher's own total is 12.4 higher." }]
}
```

Every month with a figure for the total and for all parts is checked. An exception is for a month in which the publisher's own figures do not add up. It becomes a problem when the month adds up after all, so remove it then. The figures for whole years in `annual` have to add up to within 0.01%.

## Place and names of a map record

`geography` says in words where a facility is. The pages show it under the name, and the page of a state finds what lies off its coast by the name of the state in it.

| Where      | Pattern                                                                                                               | Example                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| On land    | The nearest place first, then the state with the word “State”                                                         | “Ijora, Lagos State”, “Kaduna State”, “Gwagwalada, Federal Capital Territory (FCT)” |
| A pipeline | From one end to the other, with the states that the sources name                                                      | “Escravos to Odidi, Delta State”                                                    |
| At sea     | “Offshore, in shallow water off” or “in deep water off” and the coast. “Offshore, off” when no source gives the depth | “Offshore, in shallow water off Bayelsa State”, “Offshore, off Bonny, Rivers State” |

At sea the coast is the state or the town that a source names. When no source names one and open data puts the facility within about 30 km of the shore, it is the nearest state, and `precisionNote` says so. In all other cases it is the Niger Delta, or the part of it that a source names. The name of a state always has the word “State”, because Niger is also a country and Lagos and Kaduna are also cities.

No alias repeats the name or another alias with other signs or capitals. The search and the assistant read “Trans-Amadi” and “Trans Amadi” alike.

## Sector of a map record

`sector` follows the definitions in section 318 of the Petroleum Industry Act. The Act has no power sector, so `Power` is this site’s own label.

| Sector       | What it holds                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Upstream`   | Fields. At sea also a production vessel, and a storage vessel that a document puts at a field or inside a licence area                                                                                                                     |
| `Midstream`  | Refineries, gas plants, LNG plants, pipelines, and export terminals on land. At sea a storage vessel outside the licence area, and an export terminal whose place the documents do not settle, because the Act names export terminals here |
| `Downstream` | Depots, LPG terminals, filling stations, stations that refuel vehicles with gas, and city gates                                                                                                                                            |

For a plant that compresses gas onto trailers, a mother station, the Act and the fee schedule mostly point to `Downstream` without settling it. The records and the business routes use `Downstream`. Where the documents do not settle the sector of a record, its description says so.

## Status of a map record

`status` says how things stood on the day in `statusAsOf`, as a source reports them. A plan, an agreement or a target date does not change it; the description tells about those.

| Status               | Holds when                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `operating`          | A source reports it running, producing or in use                                                                                           |
| `commissioning`      | A source reports its start-up or its opening, and none says yet that it is in regular use                                                  |
| `under-construction` | Building has begun, by a groundbreaking or later, and it is not finished                                                                   |
| `rehabilitation`     | Work to restore it has begun on the site. An agreement on such work is not enough                                                          |
| `planned`            | It is not built, and no source shows that building has begun. An investment decision does not show it                                      |
| `idle`               | It has been built and stands still: a source reports it shut or without any output, whatever is planned for it                             |
| `not-stated`         | No source says how things stand, the sources disagree, the newest report is too old to go by, or the parts of it stand at different stages |

The first sentence of a record that is shut says since when, if a source does.

## Changes

`changes/<date>-<a few words>.json` has the same `id`, the `date`, a `kind` (`data` for new figures, `correction`, `content` or `site`), a `title`, a `text` and `links` to pages of the site. Add one for each load of figures and each correction that a reader would care about.

## Other names

The assistant finds a record by its names and `aliases`. An alias is what people call the record in a question: "KRPC" for the Kaduna refinery, "sell cooking gas" for a business route. Layers, guide sections and events need `aliases` only when people use other words than the title, so the field may be left out there. No page shows those.

- Write an alias as it stands in a question, with the small words inside it: "transfer of a lease". Every word is compared.
- Do not list what the assistant works out itself: "block 2A139", "Seplat Energy" without "Plc", "II" for "2", or a map record named by its town and kind. [assistant.md](assistant.md#names-in-the-words-of-a-visitor) has these forms.
- A figure gets no alias that is another of its names with "total" before it. The assistant reads "total" as a sum, and such an alias would hide it: "total gas production in 2026" is the gas of the whole year.
- Two events may share an alias, such as the monthly and the yearly "royalty return". For all other kinds that is a problem.

## Links between pages

A record links to a page of this site as `page` or `page/id`: `home`, `explore/<series>`, `map/<asset or layer>`, `states/<state>`, `assets/<asset>`, `business/<route>`, `fees/<table>`, `guide/<section>`, `licensing/<block>`, `calendar/<event>`, `glossary/<term>`, `catalogue/<series or table>`, `sources/<source>`, `changes`, `about` or `ask`. `src/shared/links.ts` turns a link into an address, so a page can move without a change to the data. The nearest pages of a topic may also be `https:` addresses.

The `aliases` of a topic are the words that people use for the subject. The assistant takes a question with one of them for a question about the topic, so an alias must not fit a question that the site can answer: "pump price" is one, and "price" is not.

## Costs and fees

Each cost of a business route has a basis:

| Basis             | Amount                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `statutory`       | None of its own. `fee` names a row of a fee table, and `quantity` how many times it is paid |
| `published-price` | `low` and `high`, and the source                                                            |
| `assumption`      | `low` and `high`                                                                            |
| `quote`           | None, because it is not known. The label names what to ask for, and `note` says whom to ask |

`startup`, `workingCapital` and `workingCapitalBasis` go together. `startup` is the sum of the allowances and published prices, so a route has it only when none of them is still a quote. Fees set by law are never in it: the page adds them up apart. When an allowance is meant to pay for them, `costNote` says so. A cost needs `quantity` when its fee row is a rate, with `per`.

A row of a fee table keeps the amount and the text as the schedule prints it. An amount of `null` means that there is no single amount and the printed text says what applies. It never means zero. A table has the status `in-force` and the day it took effect in `effectiveOn`, or the status `start-date-unconfirmed`.

`everyYear` says what a later year costs: `same-fee` when this fee is paid again, or the row that is paid in its place, such as `{ "table": "registry-fees", "row": "renewal" }`. That row has `everyYear: same-fee` itself. A licence that ends each year, whose renewal needs the prescribed fee, and for which the schedule prints only one, also has `same-fee`. Its `note` then says that the schedule gives no fee for a renewal. `again` holds what the documents say about a fee that comes back in another way, such as after a change, with the document and the place. Leave both out when no document says anything. The page then tells the reader to ask.

### Costs that do not apply to everyone

Some costs are alternatives, such as the classes of a licence, and some come later or never. A sum over every row would then be wrong, so a route names what its reader has to pick:

```json
"choices": [
  {
    "id": "licence-class",
    "label": "Licence class",
    "help": "The areas you may supply decide the class.",
    "pick": "one",
    "options": [{ "id": "one-state", "label": "One state" }, { "id": "nationwide", "label": "Nationwide" }],
    "start": ["one-state"]
  }
]
```

- `pick` is `one` when exactly one option applies, and `any` when none, one or several may apply.
- `start` holds the options to begin with: the smallest usual way to start, not a guess about the reader.
- A cost with `when: { "choice": "licence-class", "option": "nationwide" }` counts only when that option is picked. A cost without `when` applies to everyone.
- A cost with `optional: true` is one that the regulator or its fee schedule asks for only in some cases. Its `note` says when.
- A cost with `step` is explained at that permit, although the permit does not name its fee: the reservation of a name belongs to the registration of the company. Leave it out when no permit explains the fee.

In a route with `startup`, the costs that it counts apply to everyone, and only fees belong to an option. `routeCosts()` in `src/shared/costs.ts` adds up a route for the picked options. It keeps naira and dollars apart, leaves the optional costs out of the totals and lists the costs without an amount.

### Payments that nobody has confirmed

`unconfirmed` of a route lists what a law asks for with the licence, while no document says whether a business of this kind is charged. The page shows each payment beside the sums and adds it to none of them.

```json
"unconfirmed": [
  {
    "id": "remediation-fund",
    "name": "environmental remediation fund",
    "authority": "NMDPRA",
    "yearly": { "currency": "USD", "low": 11680, "high": 14600 },
    "note": "The rate is US$32 to US$40 a day for each licence on land, here for 365 days.",
    "when": [{ "choice": "business", "option": "retail-station" }],
    "link": "glossary/environmental-remediation-fund",
    "cites": [{ "source": "nmdpra-remediation-fund-regulations-2023", "locator": "Regulations 5 and 6" }]
  }
]
```

`name` stands in the middle of a sentence, so it begins with a small letter. `yearly` is what a full year comes to for one licence, and the page says that it is for each. `when` names the options that it belongs to, as it does at a permit. Once a document settles the question, the payment becomes a cost with a fee, or it goes.

### Steps

A permit names its fee in `fee`, or in `fees` when it has several or when the class or the size decides which one applies. Each of them is also a cost of the route. The page shows only what the picked options cost, so the text of a permit has to be right with any of them: it names the amounts, and never "the fee shown". `link` leads to the page of this site that has more on the step, such as `business/lpg-refilling-plant`. Three more fields say whom it concerns:

| Field      | Holds                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `main`     | `true` for a licence, permit or certificate that the business stands on. The page names it at its top |
| `when`     | The options that the step belongs to, such as `[{ "choice": "later-steps", "option": "import" }]`     |
| `optional` | `true` when it is asked for only in some cases. The title or the text says when                       |

`dates` of a permit holds the ids of the events that come with it, such as its renewal. The page shows them only when the step belongs to what is picked, so nobody who needs a permit sees the last day of a licence. `dates` of a route holds the events that apply to whoever runs the business, whichever options are picked. An event stands in one of the two places. The page lists what has to be renewed first, the main permits before the others, and then the rest by day.

### Places

`atlasTarget` says what the page of a business marks on its map: the id of a record or of a layer, `gas` for the three gas layers, or `all`. Several of them stand in a list, the closest to the business first: `["depot", "refinery"]`. Single records are for a business that no layer fits, such as one around cooking gas, whose places lie in three layers. A record that stands in a layer of the list is not named again, because the pages would count it twice. A new record that handles LPG has to join the list of the routes around cooking gas, unless its layer is there; a unit test says so. The pages of the states and of the facilities find the business that goes with them by the same field.

## Events

An event of the calendar has at most one of these:

| Field       | Holds                                                                                                                                                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`      | One day, or the first of several days with `endDate`                                                                                                                                                                                                      |
| `yearly`    | A day that comes round every year, as `MM-DD`. `02-29` stands for the last day of February. For a rule that counts days, such as "within 90 days of the end of the year", the number of the day: `{ "day": 90 }` is 31 March, and 30 March in a leap year |
| `quarterly` | A day that comes round every quarter: `{ "day": 30 }` is its 30th day, and `{ "day": -30 }` is 30 days before the next quarter begins                                                                                                                     |
| `monthly`   | A day that comes round every month, as `{ "day": 21 }`. A shorter month has it on its last day                                                                                                                                                            |

An event without any of them needs a `rule`, which says in words how the date is set. `deadline` says whether the day itself is still in time: with `before`, the last safe day is the day before. `nextDates()` in `src/shared/calendar.ts` works out the next dates from a given day, and `daysBetween()` how many days are left.

Three more fields say what the date is about. The pages find it by them, never by its id.

- `guide` lists the sections of the guide that explain the rule, the closest one first. Leave it out when no section does.
- `round` is the licensing round, as its blocks name it: `2026`. The page about the rounds shows every event of the newest one.
- `task` says what a company does on this date or by it: `apply` or `bid` in a round, or `renew` when a permit, a licence or a certificate runs out. When several dates of a round have the same task, it begins on the first and ends on the last. A permit that ends a year after its issue has no day here, because every holder has another one. Its event has only a `rule`.

A title names what happens, not what has happened: "evaluation of applications", because the same title stands there before the date and after it. The part after ": " also stands alone on the page about the rounds.

## What is checked between files

- **References.** Every id, fee row and site link names a record that exists. Two records of a kind share no name or alias.
- **Use.** Something cites every source and refers to every fee row.
- **Sources.** Two sources do not share an address, and one `publisherId` has one publisher name. `published` starts with the day in `publishedOn`.
- **Terms.** Series, tables, fee tables and capacities come from a source that allows figures, and blocks from one that allows single rows. A series or a table from an `aggregates` source has no name, row or heading for a single state, map record, block or licence. The checks find these names in any spelling and inside a longer text. They know a company only when its name ends in Ltd, Plc or Limited, or when a map record has it, so a person still has to look for company names.
- **Figures.** A series has at least one figure. Every month from the first to the last is listed, in order and once; a month without a figure has the value `null`. None before the newest figure is `not_yet_published`. No figure is for a month after `checkedOn` in `site.json`. A part, such as crude oil, is never larger than the series in its `partOf`. A figure that differs by more than 40% from the one before it, and by more than `smallChange`, needs a `note`. Every figure names its release, and the release covers the month. A series in `awaitingRelease` may go without until one of its figures names one. Each series has its own place in `display.order`, and those of a group stand together.
- **Units.** `src/data/checks/units.ts` lists the units of series, each with its `quantity`, the ways to show it, and a size that no national figure reaches. A series in a new unit needs an entry there.
- **Balances.** The parts add up to the total in every month that has all the figures, except in the months listed as exceptions, and there they do not. Parts and total have the same unit.
- **Releases.** The extractor of a release is a folder in `scripts/ingest/`. A file is not downloaded before the last month it covers, before the day it was published or after `checkedOn` in `site.json`. No two releases are the same file.
- **Tables.** Each row has one cell for each column, of the type of the column. The first column names the row, and no name appears twice. The table names its release, and its day or months lie within those of the release, or of all its releases together. `rowReleases` has one release for each row, and the release of a row that is named by a month or a year covers it. A column that names a `series` needs rows that are named by months, and the `releases` of a column cover all the months of the table. A last row that is marked as the total adds up, and one that is marked as the average lies between the others.
- **Topics.** No series or table has a name that a topic uses for a subject the site does not cover.
- **Map records.** Positions lie in a box around Nigeria and its waters. An onshore record with the precision `site` or `locality` lies in one of its states, or within 0.15 degrees of it. The mark of a `region` or a `corridor` may be 0.5 degrees away. An offshore record lists no state, and lies in none by more than 0.15 degrees. No asset or layer has the id `all` or `gas`, which name views of the map. The precision `site` needs a position that a source states or an open data point. A capacity does not come from a table of statistics. A `status` other than `not-stated` needs a date, and `operating` needs evidence dated 2025 or later.
- **Business routes.** The allowances and published prices add up to `startup`. Every fee that a permit names is a cost of the route. The page needs the steps `customers`, `validation`, `launch`, `first-customer`, `equipment`, `permits`, `safety` and `intelligence`; others may follow. Each permit has its own place in the order, and at least one is marked as `main`.
- **Choices of a route.** Every option has at least one cost, and every `when` names an option that exists. A choice with `pick: one` starts with exactly one option. A fee and its processing or service charge are both costs of the route, under the same conditions. A step whose fees belong to some options belongs to the same ones.
- **Later years.** The row that `everyYear` names is itself paid every year, and it is a rate only when the first one is. A row has `everyYear` or `again`, not both.
- **Guides.** A section of `petroleum-industry-act` or `licensing-round` cites a source. The sections of a guide have different places in the order.
- **Events.** The sections in `guide` are about a law or a licensing round, and none is listed twice. A `round` has a block on record. The tasks `apply` and `bid` need a round, and `renew` has none.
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

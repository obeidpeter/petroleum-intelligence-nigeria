# NUPRC licence counts

How to load the next edition of the register with the extractor `nuprc-licences`. [refresh.md](../refresh.md) explains the command itself.

|                   |                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------- |
| Page of the files | <https://www.nuprc.gov.ng/reports/acreage-situation-report>                               |
| File to load      | The PDF "Nigerian Upstream Concession Situation Report"                                   |
| Tables            | `licence-counts`, `licences-by-contract`, `licences-by-expiry`                            |
| Terms             | Counts only. Never a row for one licence, a holder, or a count that points to one of them |
| How often         | Not stated. The site has one edition, of 1 November 2026                                  |

A person downloads the file. NUPRC does not allow automated tools in the folder that holds it.

```sh
npm run ingest -- nuprc-licences ~/Downloads/register.pdf --url <address of the file> --retrieved <day of the download>
```

## What to know about the file

- There are five tables, one for each type: PEL, PPL, PML, OPL and OML. Each row has a serial number, which starts again at 1 in each table. The number stands in the middle of a row that may have several lines, one for each holder.
- **Count the rows, not the licence numbers in the text.** A search finds 15 more in the edition of November 2026. They are blocks that a licence was cut from, and stand in a column of their own.
- Numbers such as PPL 2A10 and 2A11, 300-CS and 300-DO, or 2003 and 2003-DO are different licences. An asterisk marks a licence that is being processed for a possible extension.
- Some rows have "Conversion in progress" in place of an expiry date. One date is typed `07/07.2031`.
- Exploration licences have no contract type. Some have no terrain, and others only "Offshore".

The extractor stops at a heading, a terrain, a contract type or a date that it does not know, and when a serial number is out of order.

## Small counts

The extractor also stops when a count is 1 or 2, because that would point to single licences. A count that is the total of its type may be that small. Put the count into a larger group: mining leases of both kinds already share a row in `licences-by-contract`, and later expiry dates share a band of years. Change the labels of the table, the test and the note that explains the group.

Above that limit, look at the register once: a count should not consist of the licences of one holder.

## A second count

An edition is loaded without a second count, but make one before you publish it. Count the types, terrains, contract types and expiry dates by eye or in another way, and add the totals to `counted` in `scripts/ingest/nuprc-licences/index.ts`, under the day of the register. The command then compares them each time.

## Expiry dates

The bands are seen from the day of the register, because that is the day the table describes. A licence still runs on the day that is printed. The wording is "past the printed expiry date" and never "expired", since an extension may have been granted.

## After loading

Correct what names the edition: `period` and `gaps` in `data/sources/nuprc-concession-situation-report.json`, the notes of the three tables in `data/tables/`, and `data/guide/methods-licences.json`. The note in `licences-by-expiry` with the 16 licences belongs to the edition of November 2026.

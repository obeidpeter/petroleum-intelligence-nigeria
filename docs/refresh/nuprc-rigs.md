# NUPRC rig counts

How to load the next file with the extractor `nuprc-rigs`. [refresh.md](../refresh.md) explains the command itself.

|                   |                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| Page of the files | <https://www.nuprc.gov.ng/reports/rig-disposition-report>                                                     |
| File to load      | The workbook "Rig Disposition Statistics", one for each year                                                  |
| File to compare   | The PDF of the same table. Optional, but give it when there is one                                            |
| Series            | `rigs-active`, `rigs-standby`, `rigs-stacked`, `rigs-moving`, `rigs-total`                                    |
| Terms             | Monthly national counts only. Nothing from the report or workbook that lists single rigs                      |
| How often         | Irregular. The counts to March 2026 came out at the end of June 2026, so the series expect a delay of 90 days |

A person downloads the files. NUPRC does not allow automated tools in the folder that holds them.

```sh
npm run ingest -- nuprc-rigs ~/Downloads/statistics.xlsx ~/Downloads/statistics.pdf \
  --url <address of the workbook> --retrieved <day of the download>
```

The PDF needs no `--url`, because no figure comes from it.

## What to know about the file

- One sheet has a line for each month from January. Eight columns follow: active, standby, stacked, rig move and total for rigs, then active, non-active and total for vessels and barges. The site does not show the vessels. They are read to see that no column has moved.
- **A zero in every column means that the month is still to come.** November and December 2025 are printed that way. A zero in one column is a count: no rig was stacked in July 2024. The extractor stops when a month of zeros stands before a month with counts, because then somebody has to find out whether it was skipped.
- A month can be filled in later, in a new file for the same year. Load that file as usual. It covers later months, so it counts as the newer one.
- The report that lists single rigs may give another count. For August 2025 it has 42 active rigs and 70 in total, and the statistics have 41 and 68. The site uses the statistics and says so in a note.
- NUPRC does not list stacked rigs in the same way over time. Fourteen of them left the list in May 2024. The total therefore cannot be compared over time, and pages should lead with the active rigs.

## Steps that need a note

The counts are small, so a few rigs are a large percentage. A change of five rigs or less needs no note for the rigs on standby, stacked and moving (`smallChange`). Larger steps above 40% do, and so does every such step of the active rigs.

To find the cause, open the workbook that lists each rig and compare the two months: how many rigs changed from one state to another, and how many are new to the list or gone from it. Write down the numbers only, never the name of a rig, a place or a company.

## After loading

Correct `period` and `gaps` in `data/sources/nuprc-rig-disposition.json`, and read `data/guide/methods-rigs.json` and the glossary terms `active-rig`, `stacked-rig` and `drilling-rig`, which name months and counts.

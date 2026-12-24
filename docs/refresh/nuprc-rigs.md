# NUPRC rig counts

How to load the next file with the extractor `nuprc-rigs`. [refresh.md](../refresh.md) explains the command itself.

|                   |                                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Page of the files | <https://www.nuprc.gov.ng/reports/rig-disposition-report>                                                                                      |
| File to load      | The workbook "Rig Disposition Statistics", one for each year                                                                                   |
| File to compare   | The PDF of the same table. When there is none, see [Confirm the counts](#confirm-the-counts)                                                   |
| Series            | `rigs-active`, `rigs-standby`, `rigs-stacked`, `rigs-moving`, `rigs-total`                                                                     |
| Terms             | Monthly national counts only. Nothing from the report or workbook that lists single rigs                                                       |
| How often         | Irregular. The counts to March 2026 came out at the end of June 2026, 91 days after the last month in them. The series have `lookAfterDays` 90 |

A person downloads the files. NUPRC does not allow automated tools in the folder that holds them.

```sh
npm run ingest -- nuprc-rigs ~/Downloads/statistics.xlsx ~/Downloads/statistics.pdf \
  --url <address of the workbook> --retrieved <day of the download>
```

The PDF needs no `--url`, because no figure comes from it.

## What to know about the file

- One sheet has a line for each month from January. Eight columns follow: active, standby, stacked, rig move and total for rigs, then active, non-active and total for vessels and barges. The site does not show the vessels. They are read to see that no column has moved.
- **A zero in every column means that there is no count for the month.** The extractor takes it as still to come. Once a later month has counts, the command makes it `missing`, as for November and December 2025: the file of 2025 prints them that way, and the counts of January to March 2026 came out after it. A zero in one column is a count: no rig was stacked in July 2024. The extractor stops when a month of zeros stands before a month with counts, because then somebody has to find out whether it was skipped.
- A month can be filled in later, in a new file for the same year. Load that file as usual. It covers later months, so it counts as the newer one.
- The report that lists single rigs may give another count. For August 2025 it has 42 active rigs and 70 in total, and the statistics have 41 and 68. The site uses the statistics and says so in a note.
- NUPRC does not list stacked rigs in the same way over time. Fourteen of them left the list in May 2024. The total therefore cannot be compared over time, and pages should lead with the active rigs.

## Confirm the counts

The parts always make up the total where the total is a formula, whatever the parts are. That is so in all 12 months of the workbook of 2024 and in 10 of 12 in 2025; the workbook of 2026 has typed totals. The check of the total therefore finds neither a mistyped count nor two columns whose figures changed places. Only a second file does. Use one each time:

- **The PDF of the statistics.** Give it to the command, which then compares every count. There was one for 2025 and one for 2026.
- **The workbook that lists each rig**, when there is no PDF, as for 2024. Do not give it to the command. Open it and compare by eye the headline counts above the list of each month. They come with these limits:
  - Until September 2024 they have standby and moving rigs in one figure. From April 2025 they split the stacked rigs into warm and cold.
  - The sheet of April 2024 has no headline. Count its list.
  - The headlines have faults of their own. In September 2024 the parts add up to 49 and the total is 50, and August 2025 differs from the statistics. A difference is a reason to look, not a reason to change the count.

## Steps that need a note

The counts are small, so a few rigs are a large percentage. A change of five rigs or less needs no note for the rigs on standby, stacked and moving (`smallChange`). Larger steps above 40% do, and so does every such step of the active rigs.

To find the cause, open the workbook that lists each rig and compare the two months: how many rigs changed from one state to another, and how many are new to the list or gone from it. Write down the numbers only, never the name of a rig, a place or a company.

## After loading

Correct `period` and `gaps` in `data/sources/nuprc-rig-disposition.json`, and read `data/guide/methods-rigs.json` and the glossary terms `active-rig`, `stacked-rig` and `drilling-rig`, which name months and counts.

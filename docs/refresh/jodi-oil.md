# JODI: three sources for crude oil production

Read [Refresh the figures](../refresh.md) first. This page has what is special about the comparison of NUPRC, the Central Bank and the Joint Organisations Data Initiative (JODI).

|       |                                                                                              |
| ----- | -------------------------------------------------------------------------------------------- |
| Fills | The table `crude-sources-compared`, from January 2024                                        |
| Page  | <https://www.jodidata.org/oil/database/data-downloads.aspx>, annual CSV files, primary table |
| When  | On or around the 20th of each month, with the figures of two months before                   |
| Terms | All rights reserved. The difference from NUPRC only, with the name of JODI                   |

The table is made anew each time, from the files of JODI for every year since 2024 and from two series in `data/`. Load NUPRC's oil file and the [Central Bank](cbn-crude.md) first, and then:

```sh
npm run ingest -- jodi-oil data/series/crude.json data/series/crude-cbn.json ~/Downloads/2024.csv ~/Downloads/2025.csv ~/Downloads/primaryyear2026.csv --url https://www.jodidata.org/_resources/files/downloads/oil-data/annual-csv/primary/primaryyear2026.csv --retrieved 2027-01-25
```

- The file of the running year has another name than the others. Take each address from the page.
- Give `--url` once for each file that is new, in the order of the files. JODI also changes the files of earlier years, and a changed file counts as new. Each file gets a release record, and the table names them all.
- The last column is JODI's figure less NUPRC's. JODI's own monthly figures stay out of `data/`, by [the terms](../data-terms.md).
- The table repeats the two series, so it also credits NUPRC and the Central Bank. The published CSV file gives the three files behind each row.
- When JODI, NUPRC or the Central Bank changed a month that is in the table, give `--reason`.
- Afterwards read the title, the `description`, the `method` and the `notes` of the table, and `data/guide/methods-comparison.json`. They say how many months agree and which gap is the largest.

A unit test compares the table with the two series. It fails when NUPRC revises a month and the table was not loaded again.

## What to know about the figures

- The extractor takes the rows with `NG`, `CRUDEOIL`, `INDPROD` and `KBD`: Nigeria, crude oil, production, thousand barrels a day. The rows in tonnes (`KTONS`) are wrong for 2024, and exports and stocks were not assessed by JODI. None of them is used.
- `-`, `x` and `..` stand for a cell without a figure. The extractor stops when it finds one for crude oil production.
- JODI marks each figure with a code. 1 means that it is reasonably comparable, 2 that it needs caution, 3 that it was not assessed and 4 that it is being verified. The extractor stops when crude oil production no longer has a 1.
- Crude oil, gas liquids and other products have to add up to JODI's total exactly, and the barrels of the month have to give the daily rate, but for rounding.
- The checks allow 5 thousand barrels a day between NUPRC and the Central Bank, which is what rounding can explain, and 25 between NUPRC and JODI. A larger gap is news for readers. Find out what happened, change the notes of the table, and only then the limit.

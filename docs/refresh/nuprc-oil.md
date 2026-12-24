# Refresh the oil production figures

NUPRC publishes one table for each year and replaces it every month, around the 11th. The extractor `nuprc-oil` reads it, and also the table of reconciled months in the annual report. [refresh.md](../refresh.md) explains the steps that are the same for all files.

## Load a new month

1. Open the [list of oil production reports](https://www.nuprc.gov.ng/reports/oil-production-report) in a browser and download the table for the current year. NUPRC does not allow automated downloads.
2. Give the command the new file together with the last table of each earlier year, from 2024 on:

   ```sh
   npm run ingest -- nuprc-oil 2024.pdf 2025.pdf new.pdf --url <address of the new file> --retrieved <date>
   ```

   The earlier files are known by their content and need no address. Their addresses are in `data/releases/`. Keep a copy of each file, because an address can stop working.

3. After `--write`, correct `period`, `published` and `checkedOn` in `data/sources/oil.json`.

With the new file alone, the two series are updated and the table of the five largest terminals stays at the month it has. It is worked out for all years at once.

## What it loads

| Record                       | From                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `combined`                   | The national daily average on the last page, row "Total"                                   |
| `crude`                      | The same, row "Crude Oil"                                                                  |
| `oil-terminal-concentration` | The rows of the terminals, added up for the five largest of each year. Crude oil only      |
| `oil-2025-reconciled`        | The annual report for 2025, beside the monthly table for 2025. Needs both files in one run |

Condensate is not stored, because it is `combined` less `crude`. It can be 0.01 kb/d away from the blended and unblended condensate that NUPRC prints, because each of these is rounded.

The site shows national figures and shares only, because no terms for reusing the table were found. The terminals are read to check the national figures, and no figure or name of one leaves the extractor. The output of the command names a terminal only when it says where the largest difference of a check is. Do not copy that into `data/`.

## The two layouts

|                   | 2024 and 2025                                      | 2026                                     |
| ----------------- | -------------------------------------------------- | ---------------------------------------- |
| Title             | "Crude oil and condensate production - 2025"       | "2026: Daily average … (Provisional)"    |
| Terminals         | Barrels in the month                               | Thousand barrels a day                   |
| National figures  | Barrels in the month, and barrels a day            | Thousand barrels a day                   |
| Check on the days | Barrels divided by the days give the daily average | Not possible                             |
| Status            | `reported`                                         | `provisional`, because the title says so |

- The status follows the title. When a new file no longer says "provisional", its months become `reported`.
- "-" stands for a month to come, and for a terminal without a figure. Some cells have 0.00 instead. A month in which all national figures are "-" or zero has no figure: it is `not_yet_published`, or `missing` when a later month has figures. The file does not say whether the dash of a terminal means zero. The national total is therefore the printed one, never a sum.
- The name of a terminal with a blend stands on any of its three rows. The same terminal can have another row further down for condensate that is not blended. Both count.
- NUPRC renames, adds and drops terminals. That needs no change to the extractor.

The extractor stops when a title, a heading, a label with a unit or a kind of liquid is not one it knows. Add a layout to `layouts` in `monthly.ts` when NUPRC changes the table for good.

## In January

The table with December completes the year, and its release is called `nuprc-oil-<year>`. The table for the new year follows about a month later. Both use the source `oil`, so no new source is needed. From then on, give the command one more file for the table of the five largest terminals.

## When an annual report comes out

Load it together with the complete monthly table of the same year. It fills `oil-<year>-reconciled`, and gives the months of `combined` a note that points to that table. The note is the same for every month, so that the pages show it once. Before that, write by hand:

- `data/sources/nuprc-annual-report-<year>.json`
- `data/tables/oil-<year>-reconciled.json`, copied from 2025 without its rows
- the average of the year in `annual` of both series. The report for 2025 gives it for two years in Table 11
- the comparison with the reconciled figures in the `method` of both series, and in `data/guide/methods-oil.json`
- `"ended": true` in the source of the annual report of the year before, because no newer issue of it will come. `npm run due` then stops asking for one

The report for 2025 has the months in Table 13. The report for 2024 has no such table, so the extractor refuses it.

## Known differences

- Condensate for 2025 is 27.2% to 52.9% higher in the monthly table than in the annual report. The series keeps the monthly table, because reconciled months exist for 2025 only. The note on the months of `combined` also shows on condensate, because a derived month keeps the notes of its inputs.
- For 2024, the annual report for 2025 gives reconciled figures for the year only (Table 11). In the monthly table crude oil is 2.2% higher, condensate 1.1% lower and the total 1.8% higher. The method of both series says so.
- The files for 2024 and 2025 have three decimals and the one for 2026 has two. The data keeps all of them. Texts show two, so that no figure gets a decimal that NUPRC did not print.
- A news item of NUPRC from October 2026 gives a volume as "1,687,710 million barrels", which cannot be right. This extractor reads no news items.

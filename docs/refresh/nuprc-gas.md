# NUPRC gas production

The extractor `nuprc-gas` reads the gas production status reports of NUPRC. It fills nine series: `gas`, `gas-associated`, `gas-nonassociated`, `gas-utilised`, `gas-field-use`, `domestic`, `gas-exports`, `gas-flared` and `gas-shrinkage`. All are national volumes in million standard cubic feet (MMSCF) a month, from January 2021.

[Refresh the figures](../refresh.md) explains the command. This page has what is special about these files.

## The next file

NUPRC reissues the table of the current year. On 23 December 2026 the newest one was dated 14 September 2026 and ended in August.

1. Open the [list of reports](https://www.nuprc.gov.ng/reports/gas-production-status-report) in a browser and download the newest file. NUPRC does not allow automated downloads.
2. Check in the file which year and months it shows. The list has named a wrong year before. When only the worksheet names the year, compare January with January of the years next to it in `data/series/gas.json`. The extractor stops when two files of one run have the same figures for different years, but it does not see what is in `data/`.
3. Look at what would change:

   ```sh
   npm run ingest -- nuprc-gas ~/Downloads/file.pdf --url <address of the file> --retrieved <day>
   ```

4. Revised months need a `--reason`. NUPRC says that provisional months can change after a reconciliation each quarter. Expect that for July and August 2026.
5. After `--write`, set `publisherDate` in the new release record when the list or the file has a date. The table prints none. Then correct `published`, `period` and `gaps` in `data/sources/gas.json` and `data/sources/nuprc-gas-production-status.json`.

A release is named after its year when the table is complete, such as `nuprc-gas-2025`, and otherwise after its last month, such as `nuprc-gas-2026-08`.

## When an annual report comes out

It gives the volumes of the whole year in the tables on gas use and on gas production and flaring, which had the numbers 22 and 23 in the report for 2025. No extractor reads them. Write by hand:

- `data/sources/nuprc-annual-report-<year>.json`, and `"ended": true` in the one of the year before
- one entry in `annual` of each of the nine series, with the page of the PDF and the table. Field use is fuel gas, gas lift and re-injection added up, and its `locator` says so
- the comparison of the months in the `method` of `gas-flared` and `gas`, and in `data/guide/methods-gas.json`

## The files

| Year         | Loaded from | Year is printed in    | Also read                                    |
| ------------ | ----------- | --------------------- | -------------------------------------------- |
| 2021 to 2023 | Workbook    | Name of the worksheet | PDFs for 2021 and 2023, to confirm the table |
| 2024         | Workbook    | Worksheet and title   | PDF for 2024, to confirm the table           |
| 2025, 2026   | PDF         | Note under the table  | Nothing. There is no workbook                |

- Workbooks hold more decimals than the PDFs print. Two are kept.
- A PDF without a year is never loaded alone. Given together with the workbooks, it is compared with the one that has the same figures.
- The columns "% UTILIZED" and "% FLARED" are not stored, because they follow from the volumes. They are used as a check.
- Two sources share the figures. The releases from 2026 belong to `gas`, and earlier ones to `nuprc-gas-production-status`. The series name the second one, because it covers all years. Months without a figure have no release and link to it.

## What is checked

- Associated and non-associated gas make up the production.
- Field use, domestic sales and exports make up the gas utilised.
- Gas utilised, gas flared and shrinkage make up the production.
- The printed shares follow from the volumes.
- The months of each year add up to the total row, within the rounding of the file: 0.01 for a workbook, and 0.5 and 0.005 for each month for a PDF with whole totals. A total that is wrong by one can still pass there when the exact sum lies near a half.
- The note under the table has one of the wordings that are known, and nothing else stands there.
- A PDF repeats the workbook of its year.

## Known oddities

- **The PDF listed as 2022 holds 2024.** It has January to June 2024, in an early version, with no year and no total row. The extractor refuses it. Use the 2022 workbook.
- **Shrinkage of zero is not a measurement.** In provisional months the column can show zero, `(0.00)` or 0.21, because flaring was taken as all that was left. These months are stored without a figure, as `missing`, with a note. So far they are October to December 2024 and July and August 2026. Zero in any other month stops the extractor.
- **October and November 2024 do not add up by type.** The total is 2.30 MMSCF higher and 54.16 MMSCF lower than the two kinds of gas.
- **Six months of 2023 come to more than the production.** They are February to June and November, by 3.74 to 59.60 MMSCF.
- **Flaring for October to December 2025 differs from the annual report.** The report gives 18,954, 18,821 and 20,618 MMSCF, which is 13.5%, 18.8% and 33.5% more. The site shows the table and says so in the notes. Below Table 23 the report explains the rise in December with re-injection compressors at one offshore field. It does not speak of field use.
- **Flaring differs in the reports for 2023 and 2024 as well.** Table 1.9 of each gives less for some months: up to 4.0% for November 2023 and 5.1% for October 2024. The `method` of `gas-flared` says so.
- **The last quarters of 2024 and 2025 are still marked provisional.** No later table was found.
- **Shrinkage is much larger from January 2026**, and no reason is given.

The faults of 2023 and 2024 are named in the extractor and in `data/balances/`. When NUPRC corrects one, the check fails and says so. Remove the exception in both places.

## When it stops

| Message                                        | What to do                                                                                                                                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prints no year`                               | Find a file for that year that names it, or load the workbook together with the PDF                                                                                              |
| `the table has no row "TOTAL"`                 | It is an extract or an early version, such as the PDF listed as 2022. Look for the full table                                                                                    |
| `the text under the table is new`              | Read it. The note says which months are provisional, and its wording changes often. Add the new wording to `provisionalNote`, with a test. A row under TOTAL needs a closer look |
| `has the same figures as`                      | Two files give one month alike for different years. Find out which file has the wrong year                                                                                       |
| `stands outside the 12 columns`                | A workbook has a figure beside the table. Find out what it is                                                                                                                    |
| `the note does not call the month provisional` | Shrinkage is zero in a settled month. Find out whether it is a figure before you change the rule                                                                                 |
| A heading, a unit or the number of columns     | The layout changed. Compare the file with an earlier one, and change the extractor and `tests/unit/ingest/nuprc-gas.test.ts`                                                     |

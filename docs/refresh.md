# Refresh the figures

Every published figure comes from a file of a publisher, read by a script in `scripts/ingest/`. One command compares a new file with `data/` and shows what would change. It never downloads anything.

`npm run due` lists the files that are expected, the page of each and the command that loads it. The issue with the label `weekly-look` on GitHub says the same every Monday.

## Load next month's file

1. **Download the file in a browser.** Go to the page of the publisher that the source in `data/sources/` links to. NUPRC and NCDMB do not allow automated downloads, so do not use a script for theirs. Save the file itself and not the page that shows it. Copy the address of the file and note the day.

2. **Look at what would change.** `npm run ingest` without anything else lists the extractors.

   ```sh
   npm run ingest -- <extractor> ~/Downloads/file.pdf --url https://publisher.example/file.pdf --retrieved 2027-01-15
   ```

   Do not leave out the two dashes before the extractor, or npm keeps the options for itself. Several files can be loaded together, such as one for each year. Repeat `--url` for each new one, in the same order. Files that give the same months, such as the reports of September and October, are loaded one after the other, the older one first. A file that was loaded before is recognised by its content, whatever its name, and needs no address.

3. **Read the output.**
   - _Files_ says which file is new and which release record it gets. It also says when a file is older than the one that `data/` has its figures from. What the newer file gave then stays, and the older one only fills months that have no figure yet. The newer file is the one with the later `publisherDate`, or, when one of them has none, the one that covers later months. A file that was loaded before never undoes what came after it.
   - _Checks_ lists what was compared, such as the parts and the total, the largest difference and what is allowed.
   - _Figures_ lists new months, revised months with the old and the new figure, and months that are in `data/` but no longer in the file. The last ones stay. Find out why they are gone.
   - _Problems_ lists what has to be solved first.

4. **Compare the new figures with the document by eye.** A check finds a wrong sum, not a wrong heading.

5. **Solve the problems.**
   - A revised figure needs `--reason "The regulator settled the third quarter."` Give the reason only when a figure changes, and in a few words, because readers see it next to the first figure. When figures changed for different reasons, load them and correct the `revisionNote` of each in `data/series/` afterwards.
   - A step of more than 40% needs an explanation: `--note "rigs-active 2026-02: Eighteen fewer rigs were active."` Repeat it for each figure. Find the cause, or say that the publisher gives none.
   - A figure that was published cannot go back to `not_yet_published`. When the publisher withdrew it, its status is `missing`, with a reason.
   - A message about a heading, a unit or the number of columns means that the publisher changed the layout. Look at the file, and change the extractor and its test. Never edit the file.
   - A formula that was never calculated has no value in the file. Open the file in Excel or LibreOffice, save a copy, and use the copy to compare only. The release record belongs to the file of the publisher.

6. **Add `--write`.** The command changes `data/` only when every check and the whole validation pass. Otherwise it changes nothing. It writes the figures, the release record and, when the download is more recent, `checkedOn` in `site.json`.

7. **Finish by hand.**
   - Read every field of `data/sources/<id>.json` and correct what the new file changes: `title`, `url`, `published`, `publishedOn`, `period`, `method`, `gaps`, `checkedOn` and `link`. A title and an address without a month need no change, see [Add a dataset](#add-a-dataset). The release record has those of the file.
   - When the new file has a source of its own, as the annual report of each year has, add `"ended": true` to the source of the one before. Otherwise `npm run due` goes on asking for its next issue.
   - Add `data/changes/<date>-<a few words>.json`, so that readers see what is new.
   - Run `npm run check` and look at the diff before you commit. New months do not move the score of the first assistant in the golden questions. When a score moves all the same, [tests/golden/README.md](../tests/golden/README.md#after-a-data-refresh) says what to do.

Do not commit the file of the publisher. The release record has its address and its checksum, so anyone can check that a copy is the same file.

Figures that no script can read, such as those in a scanned page, go through `npm run import`. The [README](../README.md#refresh-public-data) shows the file it needs. Write the release record by hand, and give each figure its `release`.

## What is special about each publisher

Read the page of the publisher before you load its file. It says which files go together and what to check by eye.

- NUPRC: [oil production](refresh/nuprc-oil.md), [gas](refresh/nuprc-gas.md), [rigs](refresh/nuprc-rigs.md) and [licences](refresh/nuprc-licences.md)
- NMDPRA: [the monthly fact sheet](refresh/nmdpra-factsheet.md)
- Central Bank of Nigeria: [Bonny Light price and crude oil production](refresh/cbn-crude.md)
- JODI: [the comparison of three sources](refresh/jodi-oil.md)
- World Bank: [flaring seen by satellite](refresh/world-bank-flaring.md)

Load the oil production of NUPRC first, then the file of the Central Bank, then JODI. The later ones are compared with the earlier ones.

## Rules for figures

- Values are stored as published. Do not round them, and do not add digits.
- A month that the publisher shows as a dash or as zeros because it is still to come has no figure and the status `not_yet_published`. A month that was skipped is `missing`. When a later month gets a figure, the command sets the months before it that are still to come to `missing` by itself, so read their notes. Zero is a figure.
- The terms of a source decide what may be loaded; see [data.md](data.md#sources-and-terms). A single company, terminal, state, licence or incident from a source with the policy `aggregates` never enters `data/`, not even in a note.
- Shares and differences that can be worked out from other series are not stored.
- The checks find the names of states, map records, blocks and licences in the names of series and in tables. They know a company only when the name ends in Ltd, Plc or Limited, or when a map record has it. Look for other companies yourself.
- Notes are for readers: one plain sentence, without file names.

## Add a dataset

`tests/fixtures/example/` has a complete one with made-up figures, and `tests/unit/ingest/example.test.ts` runs it. Copy from there.

1. **Write the records by hand.** The source in `data/sources/`, and for each measure a file in `data/series/` or `data/tables/` with everything but the figures. Leave `observations` out of a series. A table has `"rows": []` and neither `release`, `asOf`, `covers` nor `checkedOn`. Until the figures are loaded, `npm run validate` reports these files, and the command accepts them. Give the source a title without a month and the address of the page that lists the files, so that it stays right when the next file comes. The release records name each file.

2. **Write the extractor.** `scripts/ingest/<id>/index.ts` has a default export of the type `Extractor` from `scripts/ingest/extractor.ts`. It gets the files and returns, for each of them, the months or rows it holds and a release record without the address. It also returns the checks it made. It is found by its folder name, which release records keep, so do not rename it later.
   - Read the period from the content, never from the name of the file.
   - Stop with `expectLayout()` or `expectHeadings()` when a heading, a unit or the number of columns is not the one you know. Never guess.
   - Give every month that the file lists, also those without a figure.
   - Compare something in every file with `compare()`: parts with totals, or one file with another. Without a check, nothing is loaded. Name a known fault of the publisher in `except`, with the reason. It fails once the fault is gone.
   - In a workbook, expect a fixed number of rows, and stop at a row that has figures and no month. A merged cell holds its value in the first cell only.
   - Give `publisherDate` when the file prints the day it was published. It tells which of two files is newer.
   - When the rows of a table are from several files, such as one for each year, give `rowFiles` with the file of each row. Each row is then published with its own file, and each file gets a release record.
   - A file that only confirms another one needs no entry in `documents`.

3. **Write a balance** in `data/balances/` when series add up. See [data.md](data.md#balances).

4. **Test the extractor** in `tests/unit/ingest/<id>.test.ts`. `makePdf()` and `makeWorkbook()` in `tests/fixtures/` write files in the layout of the publisher. Use made-up figures and names, and never commit a file of the publisher. Test the layout you know and each way in which it must stop.

5. **Run the command** on the real files, all years together. Every figure and every table names its release. The first series were entered before there were releases, and `awaitingRelease` in `site.json` lists those that still wait for theirs. Their first load has to cover every month that is already there, and the command then takes them off the list. No other series can be added to it. While you work on the extractor, a second load with other figures counts as a revision by the publisher. If the first load was wrong and never published, take its figures and release records out of `data/` and load again.

6. **Correct the topics.** A file in `data/topics/` says that the site does not cover a subject. Correct or remove each one that the new figures cover, in whole or in part. The checks find a topic that shares a name with a series or a table. They do not find one that describes the subject in other words, so read them all.

7. **Write a page** `docs/refresh/<id>.md` when the file has something special, such as others that have to be loaded with it or steps by hand. Put the whole command into a block marked `sh`, with every file it takes. `npm run due` and the weekly look print the first such command, and put in the placeholders for the address and the day themselves. Bring it up to date when the files change, for example at the start of a year.

8. **Add an entry** in `data/changes/`.

The site then serves the figures at `/data/v1/series/<id>.json` and `.csv`, or under `/data/v1/tables/`, and lists them in `/data/v1/index.json`. Nothing else needs a change. When a page needs its own compact file, add `src/data/publish/<name>/index.ts` with a default export of the type `Publication`. A JSON file needs the `credit` and the `rule` that `creditFor()` gives, or `"credit": null` when it holds no figures.

## Reading files

| Function                                      | Gives                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `readPdf()` in `scripts/lib/pdf.ts`           | The texts of each page with position, width, size, angle and font. A scanned page has none                    |
| `rowsOf()`, `columnsOf()` and `toGrid()`      | A table from these texts. Take out watermarks, titles and remarks first, by angle, size, font or position     |
| `readWorkbook()` in `scripts/lib/workbook.ts` | Each sheet with its name, whether it is hidden, and its cells with the exact value and the number format      |
| `readNumber()`, `readMonth()`                 | The number or month that is printed, or an error. A dash is an error, because its meaning depends on the file |

A PDF that is cut off, a formula that was never calculated and a cell far outside the table are errors. In a workbook, 90% is the number 0.9 in a cell with `percentage`, and a month is a number in a cell with `date`. Headings that are wider than their column can join two columns, so pass `toGrid()` the columns of the figures: `toGrid(texts, columnsOf(figures))`.

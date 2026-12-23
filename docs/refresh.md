# Refresh the figures

Every published figure comes from a file of a publisher, read by a script in `scripts/ingest/`. One command compares a new file with `data/` and shows what would change. It never downloads anything.

## Load next month's file

1. **Download the file in a browser.** Go to the page of the publisher that the source in `data/sources/` links to. NUPRC and NCDMB do not allow automated downloads, so do not use a script for theirs. Copy the address of the file and note the day.

2. **Look at what would change.** `npm run ingest` without anything else lists the extractors.

   ```sh
   npm run ingest -- <extractor> ~/Downloads/file.pdf --url https://publisher.example/file.pdf --retrieved 2027-01-15
   ```

   Several files can be loaded together. Repeat `--url` for each new one, in the same order. A file that was loaded before is recognised by its content, whatever its name, and needs no address.

3. **Read the output.**
   - _Files_ says which file is new and which release record it gets.
   - _Checks_ lists what was compared, such as the parts and the total, the largest difference and what is allowed.
   - _Figures_ lists new months, revised months with the old and the new figure, and months that are in `data/` but no longer in the file. The last ones stay. Find out why they are gone.
   - _Problems_ lists what has to be solved first.

4. **Compare the new figures with the document by eye.** A check finds a wrong sum, not a wrong heading.

5. **Solve the problems.**
   - A revised figure needs `--reason "The regulator settled the third quarter."` Readers see the reason next to the first figure. When figures changed for different reasons, load them and correct the `revisionNote` of each in `data/series/` afterwards.
   - A step of more than 40% needs an explanation: `--note "rigs-active 2026-02: Eighteen fewer rigs were active."` Repeat it for each figure. Find the cause, or say that the publisher gives none.
   - A message about a heading, a unit or the number of columns means that the publisher changed the layout. Look at the file, and change the extractor and its test. Never edit the file.

6. **Add `--write`.** The command changes `data/` only when every check and the whole validation pass. Otherwise it changes nothing. It writes the figures, the release record and, when the download is more recent, `checkedOn` in `site.json`.

7. **Finish by hand.** Update `published`, `period` and `checkedOn` in `data/sources/<id>.json`. Add `data/changes/<date>-<a few words>.json`, so that readers see what is new. Run `npm run check` and look at the diff before you commit.

Do not commit the file of the publisher. The release record has its address and its checksum, so anyone can check that a copy is the same file.

Figures that no script can read, such as those in a scanned page, go through `npm run import`. The [README](../README.md#refresh-public-data) shows the file it needs. Write the release record by hand, and give each figure its `release`.

## Rules for figures

- Values are stored as published. Do not round them, and do not add digits.
- A month that the publisher shows as a dash or as zeros because it is still to come has no figure and the status `not_yet_published`. A month that was skipped is `missing`. Zero is a figure.
- The terms of a source decide what may be loaded; see [data.md](data.md#sources-and-terms). A single company, terminal, state, licence or incident from a source with the policy `aggregates` never enters `data/`, not even in a note.
- Shares and differences that can be worked out from other series are not stored.
- Notes are for readers: one plain sentence, without file names.

## Add a dataset

`tests/fixtures/example/` has a complete one with made-up figures, and `tests/unit/ingest/example.test.ts` runs it. Copy from there.

1. **Write the records by hand.** The source in `data/sources/`, and for each measure a file in `data/series/` or `data/tables/` with everything but the figures. Leave `observations` out of a series. A table has `"rows": []` and neither `asOf`, `covers` nor `checkedOn`. Until the figures are loaded, `npm run validate` reports these files, and the command accepts them.

2. **Write the extractor.** `scripts/ingest/<id>/index.ts` has a default export of the type `Extractor` from `scripts/ingest/extractor.ts`. It gets the files and returns, for each of them, the months or rows it holds and a release record without the address. It also returns the checks it made. It is found by its folder name, which release records keep, so do not rename it later.
   - Read the period from the content, never from the name of the file.
   - Stop with `expectLayout()` or `expectHeadings()` when a heading, a unit or the number of columns is not the one you know. Never guess.
   - Give every month that the file lists, also those without a figure.
   - Compare something in every file with `compare()`: parts with totals, or one file with another. Without a check, nothing is loaded. Name a known fault of the publisher in `except`, with the reason. It fails once the fault is gone.
   - A file that only confirms another one needs no entry in `documents`.

3. **Write a balance** in `data/balances/` when series add up. See [data.md](data.md#balances).

4. **Test the extractor** in `tests/unit/ingest/<id>.test.ts`. `makePdf()` and `makeWorkbook()` in `tests/fixtures/` write files in the layout of the publisher. Use made-up figures and names, and never commit a file of the publisher. Test the layout you know and each way in which it must stop.

5. **Run the command** on the real files, all years together. Once one figure of a series names its release, all of them must, so the first load has to cover every month that is already there. While you work on the extractor, a second load with other figures counts as a revision by the publisher. If the first load was wrong and never published, take its figures and release records out of `data/` and load again.

6. **Add an entry** in `data/changes/`.

The site then serves the figures at `/data/v1/series/<id>.json` and `.csv`, or under `/data/v1/tables/`, and lists them in `/data/v1/index.json`. Nothing else needs a change. When a page needs its own compact file, add `src/data/publish/<name>/index.ts` with a default export of the type `Publication`.

## Reading files

| Function                                      | Gives                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `readPdf()` in `scripts/lib/pdf.ts`           | The texts of each page with position, width, size, angle and font. A scanned page has none                    |
| `rowsOf()`, `columnsOf()` and `toGrid()`      | A table from these texts. Take out watermarks, titles and remarks first, by angle, size, font or position     |
| `readWorkbook()` in `scripts/lib/workbook.ts` | Each sheet with its name, whether it is hidden, and its cells with the exact value and the number format      |
| `readNumber()`, `readMonth()`                 | The number or month that is printed, or an error. A dash is an error, because its meaning depends on the file |

In a workbook, 90% is the number 0.9 in a cell with `percentage`, and a month is a number in a cell with `date`. Headings that are wider than their column can join two columns, so pass `toGrid()` the columns of the figures: `toGrid(texts, columnsOf(figures))`.

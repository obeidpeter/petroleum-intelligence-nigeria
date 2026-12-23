# A made-up dataset, from the publisher's file to the site

Copy these files when you add a dataset. [docs/refresh.md](../../../docs/refresh.md) explains the steps.

| File             | Shows                                                                  | Belongs in                         |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------- |
| `extractor.ts`   | How to read a PDF with a watermark and a workbook, and compare them    | `scripts/ingest/<id>/index.ts`     |
| `files.ts`       | How to write test files in the layout of the publisher                 | `tests/unit/ingest/<id>.test.ts`   |
| `data.ts`        | The files written by hand: two series, a table, a balance and a change | `data/`                            |
| `publication.ts` | How to make another file for a page                                    | `src/data/publish/<name>/index.ts` |

`tests/unit/ingest/example.test.ts` runs all of it.

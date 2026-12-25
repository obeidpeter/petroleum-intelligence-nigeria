# Independent assistant checks

Use Node.js 22.18 or newer. From the project root, run `npm ci` and `npm run generate` on a fresh checkout. The evaluator calls the local JSON handler, which runs the public assistant through `answer()`. It needs no credentials or live Site.

## Check reported figures

```sh
node scripts/evaluate-assistant.ts --seed 17 --date 2026-12-24
```

Each monthly series contributes its newest published point and one older point. The older month advances with each integer seed and wraps after all eligible months have been used. Zero counts as a value. Missing or unpublished points are ineligible. A series with fewer than two published observations stops the run.

The questions name the measure and month explicitly. Expected values come from a separate read of the raw series, release and source JSON files. Each answer must have the right operation, measure, period, raw numeric value, unit and publication status. Both the series and release sources must be cited. Each citation must match the register's title, URL, coverage period or publication date, and last check date.

Save the commit, seed and date with each result. The default seed counts weeks since the Unix epoch, rotating the historical months every seven days. The test clock defaults to the date in `data/site.json`. The existing CI job runs the rotating checks after the regression set. Use an explicit seed to reproduce a previous selection. Use `--json` to capture the full case list, headline, checks and failures. Any failed case returns exit code 1. Invalid input also stops the run.

## Check unseen questions separately

Have someone outside development write and verify new questions against the source documents. Store them outside this repository, freeze the file before the run, and withhold it until a release candidate is ready. Use fresh questions once failures have been discussed. Never put private data in test files or logs.

```sh
node scripts/evaluate-assistant.ts --holdout ../unseen.json --date 2026-12-24 --json
```

The input is an array with unique IDs. This example illustrates the format and should be excluded from a blind score.

```json
[
  {
    "id": "example",
    "category": "Definitions",
    "question": "What is a barrel?",
    "expect": {
      "kind": "answer",
      "sources": ["pia-2021"],
      "contains": ["42 United States gallons"]
    }
  }
]
```

- Every case requires an expected kind of `answer`, `not_covered`, `clarify`, `help` or `denied`.
- An answer requires source IDs plus either `contains` or a `point` object with numeric `value` and string `unit`, `period` and `status`. A point requires exactly one statistic block.
- Add `measures`, `periods` or `entities` as ordered arrays for exact query checks. Use `intent` or `operation` for exact string checks.
- Each phrase in `contains` must occur and each in `excludes` must be absent. Matching ignores case and searches the headline and answer blocks, excluding the echoed question, citations and suggested follow-ups.

Report the two runs separately. Explicit monthly lookups measure consistency with the stored records. They do not establish natural-language accuracy, the correctness of the original imports, or live availability. Review the substance of free-text responses separately because a phrase check can miss a contradiction.

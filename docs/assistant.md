# Evidence assistant

## What changed on 23 December 2026

The original assistant answered a request for peak crude output with the most recent value. In the current public snapshot, November 2026 was 1,522.42 kb/d. The highest reported monthly rate was **1,555.22 kb/d in June 2026**. The new assistant identifies the measure, operation and period before calculating a result. It cites the [NUPRC production table](../data/sources/oil.json) and shows that the figures are provisional.

| Check                                      | Original revision f7f7b68 | Updated assistant |
| ------------------------------------------ | ------------------------: | ----------------: |
| Active questions passed                    |                102 of 545 |        545 of 545 |
| Pass rate                                  |                     18.7% |              100% |
| Silent wrong answers flagged by the grader |                       134 |                 0 |
| Pending questions excluded                 |                        45 |                45 |

All 18 categories passed. The same active cases passed again through the bundled Worker's public API. The original version needed an adapter that inferred the type of answer from text. The new version supplies the structured fields directly. The questions, data files, expected facts, grading rules and tolerances stayed the same. The release check now requires all active cases to pass with zero silent errors.

**What the score means.** These cases guided development. They measure specific expected facts and behaviours, including when to withhold a number. Of the 545 responses, 389 gave answers, 127 explained missing coverage, 7 asked for clarification, 9 offered help and 13 denied access. The grader does not independently certify every sentence or predict accuracy on unrestricted questions.

The 45 pending cases need historical records (14), other gas columns (6), glossary and guidance (9), rig data (4), more business routes (4), prices and fees (4), or map, trade, calendar and licence records (4). They remain visible in the report. No additional historical or restricted datasets have been loaded.

## How to try it

Open **Evidence assistant** and try any of these questions.

| Question                                                                     | What to check                                                                                                                                |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| What was peak crude oil output?                                              | The provisional June maximum appears with units and a publication link.                                                                      |
| Give me oil and gross gas for the latest month for which both are available. | August 2026 is the latest shared month in this snapshot. Asking for the latest of each separately gives November for oil and August for gas. |
| What was production in June 2026?                                            | Choose a measure. The follow-up keeps the month.                                                                                             |
| How much crude did Bayelsa contribute in April 2026?                         | A national total cannot answer this question.                                                                                                |
| How much capital do I need for LPG distribution?                             | The answer separates startup and working capital, labels planning estimates and links to the roadmap.                                        |
| Where is the Agbami oil field?                                               | There is no matching record in this atlas selection. No other field should be substituted.                                                   |

## How an answer is produced

1. The Worker validates the body, applies the reviewer check and supplies the date in Nigeria. The only restricted record is synthetic. The role stays disabled by default. See [permissions](../README.md#permissions-and-ai).
2. The server resolves access, conflicts, metadata and known gaps. Public handlers run in priority order. Business guidance and the atlas run before the national figures so that a business route or asset name does not silently become an output query.
3. The production handler resolves the measure, month, quarter, date range or relative period. A month without a year uses the reporting year. The answer shows the resulting dates. Each request stands alone. Clarification buttons submit a complete question.
4. The server reads the validated records behind the dashboard. It excludes missing inputs, retains reported zeroes, shows coverage and status, and traces source overrides for individual releases. Shares require compatible months and nonzero denominators.
5. The API returns the [structured result](../src/assistant/contract.ts). The same result supplies the readable lines, dated evidence, tables and chart links. Only a single directly chartable series opens a dashboard chart. A request for a briefing on a supported measure also offers a text download.

The assistant uses deterministic language rules and approved calculations. It makes no external model calls, stores no conversation and cannot execute user-supplied queries. A monthly mean gives equal weight to published months. A total oil volume weights each average daily rate by the calendar days in its month. Gas volumes can be summed directly. A comparison runs from the earlier period to the later period.

## Reproduce the checks

Run these commands from the repository root with Node 22.18 or newer.

```sh
npm ci
npx playwright install chromium
npm run check
GOLDEN_SHOW=all npm run test:golden
```

- [Regression suite](../tests/golden/README.md) checks expected values, requested scope, sources and refusals. The [public API tests](../tests/assistant-api.test.mjs) repeat the grading after bundling and JSON serialisation. Only the test clock is controlled.
- [Extra examples](../tests/unit/assistant/independent.test.ts) were fixed before their first run. The first run passed 28 of 34. After corrections all 34 passed. These are now regression tests. They exposed issues with false premises, omitted months, buyer matching, validation of demand and unknown facilities.
- The API checks also cover three phrasings for each of 48 monthly records, including 10 gaps, and all 34 adjacent published monthly comparisons. Synthetic arithmetic tests cover release changes, zeroes and leap years.
- [Browser tests](../tests/e2e/evidence.spec.ts) exercise peaks, clarification, unavailable evidence and founder navigation on desktop and phone. The local run used a separately supplied Chromium 153 executable.

## Before relying on a briefing

Review the interpreted question, coverage and original publication. Unfamiliar language, several nested comparisons or uncommon locations can still be misread. Source links and cost assumptions can age. Business guidance cannot establish eligibility or replace local quotations. Before a ministry trial, have analysts and founders submit a fresh, independently scored set, including ambiguous questions. Record errors by intent and add reproductions. Review dated tests when new publications arrive and keep sensitive content outside this public repository.

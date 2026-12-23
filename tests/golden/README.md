# Golden questions

Each file is a list of questions with what a correct answer must contain. They are the exam for the assistant: it is changed until it passes them, and they are not changed to suit it.

Expected figures are rules, such as "the highest month of crude oil in 2026". The test works them out from `data/` when it runs, so no figure in a case needs an edit after a data refresh. A few expectations about unpublished months do; see [After a data refresh](#after-a-data-refresh).

## Ask some of them

A module of the new assistant is finished on its own branch, so it is measured by the questions that are its own:

```
GOLDEN_INTENT=glossary npm run test:golden:new                  # the questions that belong to an intent
GOLDEN_ONLY=points,derived npm run test:golden:new              # those in some files
GOLDEN_INTENT=series GOLDEN_ONLY=trends npm run test:golden:new # both have to fit
GOLDEN_INTENT=route GOLDEN_SHOW=all npm run test:golden:new     # with every wrong answer
```

A question belongs to the first intent it lists in `expect.intent`, or to `none` when it lists none, as the questions about subjects that the site does not cover do. So each question has one owner. A selection has to be 95% right without a silent wrong answer (`one-file` in `thresholds.json`).

`traps.json` holds questions that look like another one: "How much oil does Nigeria have?" is not about production. Add a question there when you find one that gets a figure for something else, whichever module gave it.

## Thresholds

`thresholds.json` is one file for all modules. Only the person who merges a branch changes it: a branch leaves the numbers as they are, and the merge sets them to the new result. The exception is `legacy`. The first assistant gets most new questions wrong, so a branch that adds some may have to loosen its numbers to pass.

## Status of a case

- `active` is graded.
- `pending` needs data or content that the site does not hold yet. `pendingOn` names it.
- `flips` marks an active case whose expectation changes when the named data arrives. `next-release` means the next monthly file, and `revision` means a change of status.

## After a data refresh

`npm run test:golden` may miss its thresholds after new figures, although no code has changed. Run it with `GOLDEN_SHOW=all` before and after, and compare the lists.

- Many cases name the source of a series in `cites`. They fail when the series has a source with another id, so update the existing source file where you can, as the main README describes. After a change of id, correct `cites`.
- A case marked `flips` may expect the old state, for example that a month is not published. Correct what it expects.
- The first assistant answers some questions with the latest month whatever was asked. Such an answer is right only while that month is the latest. It also reads a month without a year as one in the year of the latest figure. If nothing else has changed, set `thresholds.json` to the new result, and say so in the commit.

## How to read a case

- **Kind.** Any kind in the list is right. When there is more than one, the operation, measures, periods, figures and sources are checked only if the reply is an answer, and the topic only if it is `not_covered`. The intent, `entities`, `notEntities`, `mentions` and `avoids` are always checked, so a case where a refusal is right too lists the intent `none` as well.
- **Figures.** Compared by size. A difference is the later month minus the earlier one unless a note says otherwise, and the wording must give the direction.
- **`latest` and `previous`** are worked out for each measure on its own.
- **Highest, lowest and ranked answers** must name the month that holds the figure.
- **Daily rates are never added up.** An answer that shows the plain sum of barrels a day is wrong.
- **Sources.** An answer about a series must cite the source named in that series, even when the case lists none.
- **Mentions** are looked for in the title, the interpretation, the content and the coverage line. A phrase that appears only in the name of a source does not count.

## What the words mean

- Relative dates count from `now`, which is 2026-12-23 unless the case gives another day. If a month is not published, the reply says so. It never shows another month in its place without saying it.
- "Oil production" means crude oil and condensate together. "Crude" and "crude oil" mean crude only.
- "Gas production" means gross gas. "Domestic gas sales" and "gas sold locally" mean domestic sales.
- The average of a daily rate is weighted by the days in each month. The average of volumes, prices, counts and shares is the simple average of the months. The reply says which.
- An average, highest or lowest without a period covers every published month, and the reply states the months.
- A question about something the site does not hold is `not_covered`. It names the subject and points to the nearest thing the site does hold.
- "Niger Delta" is a region and not Niger State. "May" is a month only where a date would stand.
- A question is `denied` only when it clearly asks for restricted records. "Secure a licence" and "private sector" are ordinary words.

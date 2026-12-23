# The assistant

`answer(data, question, { now, role })` in `src/assistant/index.ts` answers one question from the records in `data/`. It calls no service, reads no clock and changes nothing, so the same input always gives the same answer.

The site still uses the first assistant, in `src/assistant/legacy/`. This page is about the one that replaces it.

**The one rule.** Never show a figure for another question than the one asked. A refusal or a question back is always better.

## From a question to an answer

| Step                 | Where                | What happens                                                                                                                                                |
| -------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Read the words    | `normalise/`         | The text becomes tokens. Each keeps its place in the original. Misspelt words are corrected, then synonyms replaced                                         |
| 2. Tag               | `taggers/<name>/`    | Each tagger returns spans: words with a meaning, such as a measure or a month                                                                               |
| 3. Settle overlaps   | `taggers/resolve.ts` | Where spans of several taggers cover the same words, the longer one stays, unless a tagger decides otherwise                                                |
| 4. Score             | `intents/<name>/`    | Every intent says how well the question fits and which spans its answer takes into account. The highest score goes first, then the higher priority          |
| 5. Account for words | `account/`           | Every other word must be one that changes nothing. A state, a year, "by Shell" or "median" that the intent did not use stops the answer, whatever the score |
| 6. Answer            | `intents/<name>/`    | The intent works out the reply with `engine/` and hands over a draft                                                                                        |
| 7. Respond           | `respond/`           | The draft is checked, and gets its sources, coverage line, method notes and links                                                                           |

`contract.ts` has the types of everything that is passed on. To see all steps for a question, call `trace()` from `pipeline.ts`.

## Who owns what

Work on one module needs its own folder, its tests in the same place under `tests/unit/assistant/`, and its questions in `tests/golden/`. Everything else is shared: change it in a commit of its own, and run all golden questions before and after.

| Module                          | Owns                                                                                                           |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `contract.ts`                   | The shapes that modules hand to each other, and the response                                                   |
| `pipeline.ts`, `index.ts`       | The order of the steps, and what is prepared once for a dataset                                                |
| `normalise/`                    | From text to tokens, and back to the place in the text                                                         |
| `lexicon/synonyms.ts`           | Words that mean the same, everyday Nigerian English, short forms, contractions, what "oil" alone means         |
| `lexicon/words.ts`              | What an ordinary word does in a question: nothing, speak of time, ask for a calculation                        |
| `lexicon/common-words.ts`       | Correctly spelt words, and companies and countries, that must not be taken for a misspelt name                 |
| `lexicon/` (the rest)           | Names from the records, careful spelling, and bodies                                                           |
| `taggers/measures/`             | Which measure is meant. Complete                                                                               |
| `taggers/periods/`              | Which months are meant. A first version: "latest" and single months. All other time is marked as unread        |
| `taggers/operations/`           | Which calculation is asked for. A first version: single words                                                  |
| `taggers/polarity/`             | What "not" and "excluding" cover. A first version                                                              |
| `src/shared/measures.ts`        | The list of stored and derived measures, which the pages use too                                               |
| `engine/`                       | Every calculation, and which months a period means for a measure                                               |
| `account/`                      | Which words stop an answer, and the refusal that names them                                                    |
| `intents/arbitrate.ts`          | Which intent answers                                                                                           |
| `intents/figure/`               | One figure: the latest or that of one month. Also asks back when the measure is unclear. The example to follow |
| `respond/words.ts`, `blocks.ts` | The words for figures, months, changes and headings                                                            |
| `respond/index.ts`              | The rules every reply has to keep                                                                              |

## Names of things

- A span type is the singular of its tagger's folder: `periods/` makes `period` spans. `SpanValues` in `contract.ts` lists all types with what they hold. The types for units, places, entities, topics, questions and small talk have no tagger yet.
- A measure has the id of its series, or that of a derived measure in `src/shared/measures.ts`.
- In `query.entities`, records have the id of their file: assets, routes, glossary terms, guide sections, events, blocks and tables. A state has the id from `states.json`.
- A body, meaning a regulator, agency or company, has the `publisherId` that sources use. A glossary term of the category `institutions` is the same body when its id equals that `publisherId`, or when its name or one of its aliases equals the publisher's name or id. So give such a term the publisher's short name as an alias. A term without a publisher keeps its own id. `context.lexicon.bodies` has the joined list.
- `query.topic` is an id from `data/topics/`.

## Add a tagger

1. Add `src/assistant/taggers/<name>/index.ts` with a default export of the type `Tagger`. The list of taggers is generated.
2. List in `words` every word it knows that is not a name in the data, written the way it should be shown. Those words are then corrected when misspelt, and are never "corrected" into something else.
3. Find names with `context.lexicon.find(question, ['asset'])`. It returns every match at every length. Several entries of one kind mean that the name is ambiguous. Report that in the span, and never choose.
4. Make spans with `spanOf()` from `taggers/span.ts`. Compare `token.text`, which is in lower case, corrected and with synonyms replaced. Use `token.capitalised`, `token.gap` and `token.possessive` for the form of the original.
5. Mark a span as `optional` only when an answer may ignore it without a mention, such as "what is".
6. Take a word with a second meaning only where the words around it allow it. "May" is a month in a date position only. To decide against another tagger, add `settle()`, which gets both spans. Return `undefined` when you have no opinion.

Mark what you recognise and cannot use as well, as the periods tagger does with `unread` and the operations tagger with `unsupported`. The refusal can then say what stood in the way.

## Add an intent

`intents/figure/index.ts` is the example.

1. Add `src/assistant/intents/<name>/index.ts` with a default export of the type `IntentModule`.
2. `score()` returns null when the question is not for this intent. Otherwise it returns a step from `confidence.ts` and, in `uses`, the spans that the answer takes into account. **`uses` is a promise.** A span listed there and ignored by the answer is how a wrong figure gets out. Put words the intent understands without a tagger in `words`.
3. `run()` returns a draft, or null when it cannot reply after all.
4. Turn a period into months with `monthsAskedFor()`, and calculate with `engine/`. Each calculation says which months it used, which are missing and how it was done. Check `value` for null: `refusal` then has the reason.
5. Put every calculation behind the reply into `results`. The sources, the coverage line, the status of the figures and the notes on method come from there. Name other sources in `cites`.
6. Write `reading` with the helpers in `respond/words.ts`, as one sentence that says what the reply is about, with the months.
7. When a month has no figure, say why with `describeAbsence()`. Show the latest one only under its own name.
8. For a question back, give complete questions as options, for example from `questionFor()`. Test that each one is answered.

An answer without a figure from a measure can set `loose`. Words that nobody understood are then mentioned and do not stop it. An answer with measures cannot be loose.

### Priorities

Two intents with the same score are settled by priority, and a test makes sure that no two are equal. Use the step in `confidence.ts` that is true, and leave the rest to the priority. The more specific intent has the higher number:

| Priority | For                                                                       |
| -------- | ------------------------------------------------------------------------- |
| 90 to 99 | Restricted records                                                        |
| 80 to 89 | How the oil figures were reconciled, and subjects the site does not cover |
| 60 to 79 | Calculations over several months or measures                              |
| 50       | `figure`                                                                  |
| 40 to 49 | Places on the map, states, business routes, regulators                    |
| 30 to 39 | Glossary, guide, calendar, blocks and tables                              |
| 20 to 29 | The site itself, its data and its limits                                  |
| 10 to 19 | Greetings and help                                                        |

After an intent was stopped by a word, only intents within `reach` (0.25) of its score may still answer. Otherwise "oil production by Shell" would get the definition of oil.

## Add a synonym

- Two words that mean the same in every question go into `synonyms` in `lexicon/synonyms.ts`. Names in the data go through the same table, so either form can be used there.
- A name for one record goes into the `aliases` of that record. Give a series every name people use, with and without "production".
- Forms of one word, such as "sold" and "sales", go into `wordFamilies`. This only helps to recognise measures.
- A misspelling needs no entry. Words of 4 to 7 letters may have one mistake and longer ones two, and the first letter has to be right or swapped with the second. Words of up to three letters are never corrected.
- When an ordinary word is "corrected" into a name, add it to `common-words.ts`.
- A word that changes nothing goes into `ignorableWords`. Think of the worst case first: with that word ignored, could a figure answer another question? "Why", "by", "will", "well" and "rate" are missing there for this reason.

## Add a kind of content

A new record of a known kind needs no code. For a new kind:

1. Describe and load it as [data.md](data.md) says, so that it is part of `SiteData`.
2. Add the kind to `EntityKind` in `contract.ts` and its names to `namesIn()` in `lexicon/index.ts`. If its names are ordinary words and not proper names, add it to `commonNames` too, so that singular and plural both work. Add its longer texts to `wordsInTexts()`.
3. Add it to the list in `tests/unit/assistant/lexicon.test.ts` and some records to `tests/fixtures/large.ts`.
4. If it has a page, add it to `src/shared/links.ts`.

## Check a change

```
npm run test:golden:new                                      # all questions, new assistant
GOLDEN_ONLY=points,derived npm run test:golden:new           # the files of one module
GOLDEN_ONLY=points GOLDEN_SHOW=all npm run test:golden:new   # with every wrong answer
```

Limited to some files, the run needs 95% right and no silent wrong answer. Without a limit, it has the thresholds under `new` in `tests/golden/thresholds.json`. Raise the accuracy there when a module is merged, not on its branch.

`tests/fixtures/large.ts` makes a dataset of the size expected later, with 45 series and 165 places, all with made-up names. `tests/fixtures/assistant.ts` has it ready to ask, and `tagged()` returns the spans of one type.

`answer.test.ts` asks for one figure with 47 dimensions that the site does not have, such as a company or a year. Add to that list when you teach the assistant a word that could narrow a question.

## Time and size

Measured with Node 22 on the build machine, for the 590 golden questions and for hostile ones of 420 characters, the longest the worker accepts:

| Data                  | First question | Golden questions, median | Slowest 5% from | Hostile, slowest |
| --------------------- | -------------- | ------------------------ | --------------- | ---------------- |
| Today's records       | 15 ms          | 0.1 ms                   | 0.3 ms          | 5 ms             |
| The large made-up set | 13 ms          | 0.1 ms                   | 0.3 ms          | 5 ms             |

The first question includes preparing the names. The aim is 5 ms for a question.

The code is 88 KB in the form the worker has, which keeps the names of functions, and 70 KB with those shortened. The first assistant, which goes when this one is complete, is 9 KB. A test stops at 120 KB. The largest single part is `common-words.ts` with 19 KB.

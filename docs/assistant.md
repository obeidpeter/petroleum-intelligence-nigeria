# The assistant

`answer(data, question, { now, role, onError })` in `src/assistant/index.ts` answers one question from the records in `data/`. It calls no service, reads no clock and changes nothing, so the same input always gives the same answer. A mistake in the code is thrown, unless `onError` is given: then it is reported there and the visitor gets a refusal.

**The one rule.** Never show a figure for another question than the one asked. A refusal or a question back is always better. When the only words left over are ordinary ones that cannot change what is meant, the reply is given and says first which words were not understood, see [Word accounting](#word-accounting).

## Interpreting requests in the private Site

Both the form and the JSON endpoint call `src/worker/understanding/index.ts`. The normal calculator runs first, including its existing bigram request classifier. A local Transformer can then propose a more specific reading of an unresolved question. It can also recover an explicit chart, export or briefing when the first response supplied a figure for the same series, or add the issuing regulator to a service permit answer. No hosted model, API credentials, question logs, browser downloads or external inference calls are required.

The encoder is a specialist English language model for understanding questions. It has two self-attention blocks, four heads, width 48 and 67,228 inference parameters. Training predicts masked tokens and classifies requests into 27 tasks including abstention. The worker ships only the quantised encoder and classification head. The output is a task label. The model cannot compose text, estimate amounts, change permissions, browse documents or make new queries.

1. The exact answer path handles access control. Denials, restricted records, help, clarifications and existing explanations for missing observations stay with it.
2. Named records, supported dates and units are resolved from the snapshot. The encoder sees words and placeholders. Repeated records, nonunique aliases and unknown qualifiers disqualify a proposed rephrasing. At most 31 words plus a start marker reach the encoder.
3. The top label needs a score of at least 0.80 and a lead of 0.55 over the next label. These scores rank wording only. They cannot measure factual accuracy. The proposed operation must satisfy its own checks on vocabulary, dates, scope and units. It must also explain every word that the exact path could not use. The next section describes this check. A request that fails only this check is not answered. It is offered as a question to ask, see [The reading as a question to ask](#the-reading-as-a-question-to-ask).
4. A canonical question goes to the existing engine with the same day and role. A numerical result needs the exact requested measure and months. The router checks the operation, requested units or output format and citations. Definitions, infrastructure descriptions, map precision and permit issuers use the corresponding public record and the existing response validator. Missing observations retain their source notes.
5. An inference error in production leaves the original response available. Removing the worker wrapper and reverting the matching test subject restores the previous path. The calculator, data files, composer and access settings are separate.

### Source choice and conversational requests

A named annual report binds both the publication and the observation year. The reader in src/assistant/publication.ts checks the annual observation or a documented monthly reconciliation against the cited edition. It identifies converted units and separately labels any monthly calculation. A named but unavailable edition cannot be filled from a different publication.

The assistant distinguishes personal contact requests from public regulatory questions, asks for missing comparison inputs and offers business activities before selecting a permit. A full description of a process can identify a glossary entry. Who buys a service, how to test demand and how to win a first sale resolve to different sections of the named roadmap. The returned text must match the section in the current data. Most-recent figures must match the latest available observation for the selected measure, publisher and role.

The browser shows a complete question for a supported follow-up. Only the last cited, single-month, single-measure answer in the current page can provide context. An unqualified month uses that year. Relative months can cross years. A comparison, missing answer, restored history or ambiguous reply ends the reference. The worker receives the complete question for a fresh calculation. No history or access decision is sent in the request.

A measurement request can put units before or after the measure. The reader checks the complete request, including the publisher, against one measure and calendar. A daily rate, a monthly quantity and sales proceeds ask for different evidence. For a range, the answer must cover the intended months. A chart or CSV also needs both links to the same series and period. The clarification menu uses questions that were checked against the available records. A state alone cannot establish the operating status of a named asset.

### Reading monthly reports

The worker recognises complete gas flow expressions such as “gas sold on the domestic market” and “gas supplied to power stations”. The destination is part of the measure. NUPRC domestic sales are a monthly volume. NMDPRA deliveries to power, commercial users and gas-based industries are distinct daily rates. The catalogue supplies the measure, geography, sources and supported units.

When one of these expressions occurs in a reporting question, the parser in `reports.ts` matches the entire clause around the measure and dates. A request for the reported daily average of a single monthly rate is a point request. A request for an average across months needs the engine’s multi-month calculation. Only a complete recognised construction can be normalised to a taught expression. The model scores the normalised wording. A number still comes from the verified engine, under the same role and date, with checks on periods, units, the selected measure, citation and any named publisher. There is no fallback that turns an unmatched qualifier into a national total.

The worker leaves unsupported requests for field-use components or vented volumes unanswered and cites the coverage note where available. For a causal question it can reuse the engine’s cited explanation of why a numerical change cannot establish a cause.

When the exact reader defaults two unspecified months to a year, the answer states the assumption and asks which year the reader meant. An unspecified earlier comparison can prompt a choice of supported dates. Unspecified licence fees require a specific business activity. A request for non-public records is checked against the caller’s role. A request to redistribute a table can instead point to the source register and its terms. None of these paths accepts a role from the wording of a question.

The generated example file uses a word dictionary to keep the same phrases in the worker size budget. The generation test compares the decoded examples with the training data. The generated model also stores each intent’s permitted words as pairs of base-36 digits pointing into its vocabulary. Rebuilding the word lists preserves their order. The weights, confidence threshold and margin threshold are unchanged. For evaluation, record the first reply and the reply after a user confirms a proposed reading separately. Use a fresh set after changing the implementation in response to any of its results.

### Words that the exact path could not use

A question reaches the model because the exact path could not use some of its words. The model proposes a request that leaves those words out. A list of allowed words cannot tell whether that is right. After "what did we", "record" asks for a figure. After "a", it asks whether the figure was the highest ever. So `src/worker/understanding/usage.ts` asks the exact path which words it could not use, and the proposed request must explain each of them.

- Without its names and dates, the question must read like one example of the proposed request, or like one reviewed wording. The start of one example and the end of another make no example. "How many days could the stock last" does not teach "how many rigs could there be".
- A word may be added to the example when the exact path used it, or reads nothing in it. For a figure, the same holds for a word in which the exact path reads the proposed calculation, such as "average" for a mean. It holds for "no" in a question whether there was any, and for "recorded" and "listed".
- A question about a figure needs no example when every word may be added in this way and one of them says what is proposed: the calculation, or "no". A briefing, a file, a comparison and every question about a record always need an example.
- Words that `train.py` swaps count as one word, and so do "is", "was" and "are". "The" and "our" are ignored. "In", "for" and the like before a name may differ or be missing. An example may lose its opening "what is": "Purpose of the terminal?".
- The starts and ends that `train.py` puts around the examples may stand around the question. "On the platform" is the exception. It may mean a platform at sea, and no figure is by platform.

Some words have a second sense, and then they are no example.

- "Average" may stand where an example has "mean". "Mean" as a verb may not stand for "average": "what does gas flared mean" asks what it is.
- A word written as an owner, such as "Total's", is a name. No figure and no record is by company, so the question is refused.
- In a question about a record, "data", "figures", "report" and the like count as words: the data on a refinery is not the refinery. So does a second question, as in "what does the terminal handle and how much".
- Two examples of the training are left out, in `otherSense`. "Where did gas exports end up" asks for a destination. "What volume can the terminal hold" asks for storage, and the record has what passes through in a day.

Four more rules apply to a figure.

- Both readers must find the same months. To the exact path, "from March 2025" runs to the latest month, so March alone is no answer. "In March and in June" is two months to it, so the four months from March to June are no answer either. Only a comparison takes the two ends of a range. "On record" and "ever" are every month to the exact path. They name no date, and their words need an example like any others.
- A word in which the exact path read another figure than the proposed one is left over.
- Where the exact path is sure of another figure in the very words of the proposed name, there is no plan. In "when was crude oil highest", it reads the price.
- "How much was crude oil" asks the exact path for a price, so only the price series may answer it.

`scripts/generate.ts` writes the examples for the worker to `src/worker/understanding/examples.gen.ts`. It reads them from `corpus.txt` and from the lists `prefixes` and `suffixes` in `train.py`, so the worker and the training cannot drift apart. A fair wording that is refused can be added to `reviewed` in `usage.ts`, once someone has checked that it asks for the same as the examples of its request, whatever name is filled in. This needs no new weights. A test makes sure that the model proposes the request for every reviewed wording. `tests/unit/worker/usage.test.ts` also holds questions that must get no figure, and rewordings that must still be answered.

The check errs towards refusal. A new wording that is fair gets no figure, like one that is not, until it is reviewed. Some training forms are refused as well once real names are filled in. "How much was crude oil in March 2025?" is one: the exact path reads a price in it.

The check follows the exact path where it reads a question in its own way. "Was gas flared at its lowest in 2025?" gets the lowest month of 2025 from the exact path, and the same question with "as reported" at its end gets it through the model.

### The reading as a question to ask

A request that passes the scores and the list of allowed words, but leaves a word unexplained, is never answered. The words may still mean what the model reads in them, and a bare refusal would leave a fair question with nothing. So the reply is a question back with that reading:

> Did you mean: What was the lowest month for crude received by refineries from March to November 2026?

The reply is the refusal of the exact path. The kind stays `not_covered`, and the title, the reading, the words that stood in the way, the links and `query` are unchanged. One block is new. It stands first, it has the label "What you can ask", and it takes the place of the example that the exact path ends a refusal with. The page shows a question after a colon in a refusal as a button, see `questionsIn()` in `src/web/components/answer/read.ts`. Pressing it asks that question, and the exact path answers it on its own. The visitor decides whether the reading is right, and a wrong one costs a look and shows no figure. "June 2026 jet fuel stock, how many days?" is offered "What was aviation fuel stock in June 2026?", and that gives the days of stock.

- **The question is in the words of the site.** `questions` in `series.ts` has one wording for each request about a figure. It is filled with the name that a sentence has for the figure (`measureInText()`), its months, and the unit if one was asked for. The routes in `records.ts` have a wording for each fact of a plant, a business and a term, for the regulator of the service permits and for the fee for a truck.
- **It is asked before it is offered.** The worker asks the exact path this question and checks the reply as it checks the reply to a request that stands: the same figure, months and calculation with a source, or the same record with the fact that was asked for. Anything else, and nothing is offered. So there is no offer for a month without a figure, for the total of a count or for the average of a share. A test asks every wording for every figure.
- **The offer has no figure and no fact.** It is made of the names and the months, and the reply to it is thrown away. The refusal cites what the exact path cited before, which is nothing for a figure.
- **Another question is refused outright.** There is no offer when the two readers find different months, when the exact path reads a price ("how much was crude oil"), when it is sure of another figure in the words of the name ("when was crude oil highest"), or when a word that it could not use is written as an owner ("Total's"). There the visitor asked for something that the reading leaves out. An offer is for words that could not be confirmed.
- **A reply goes before an offer.** The routes are tried in turn, and the reply of a later one goes before the question of an earlier one. Only a refusal gets an offer. An answer of the exact path that the model may extend, with a chart, a file, a briefing or the regulator of a permit, stays as it is.
- **Without a plan there is no offer.** A word outside the list of allowed words, such as "roughly" or "quick", or a score below the bar still gets the refusal alone.

The reply is not of the kind `clarify`. A question back of that kind needs at least two complete questions to choose from, and the model has one reading, so the second would have to be made up. A refusal already ends with a question to ask, and the page shows it as a button. The offer takes that place, and every test and count still sees the refusal that it is. `tests/unit/worker/offer.test.ts` holds rewordings that must get their question, and what pressing it gives.

### Reproducing the language model

The Node build uses the checked-in weights. Retraining is optional. Use an isolated Python environment with CPU PyTorch 2.8.0 and NumPy 2.3.5. From the repository root, run the following commands.

```sh
python3 scripts/understanding/train.py
node --test tests/unit/worker/understanding.test.ts
npm run typecheck
npm run build
npm run test:golden
```

`scripts/understanding/corpus.txt` has 481 delexicalised forms augmented into 7,215 training rows with seed 7421. Exclude evaluation prompts and real question logs. The generator writes `src/worker/understanding/weights.ts` with a corpus checksum and the learned vocabulary for each task. When retraining, compare the printed PyTorch label and score samples to the TypeScript checks and investigate drift before accepting any new weights. The test subject uses the same wrapper as the live worker. The calculator tests exercise the underlying engine separately.

Measure generalisation by freezing the worker and training files, preparing new questions and source expectations before inspecting answers, and running identical inputs against both versions. Report unfamiliar questions separately from training examples and regression checks. Include colloquial requests, hard negatives, real missing rows, permission checks and requests for multiple entities. A cautious fallback on an answerable question counts as a miss. Exact wording can still defeat this model. Scores on development examples do not establish how it will perform on ministry traffic.

## Existing calculation and interpretation path

The public entry point runs the existing trace first. Denied requests are final. For the remaining requests a small local bigram language model in `language.ts` scores competing request types from curated phrase examples. This model uses only the remaining words after the parser identifies the measures and dates. It has no external service, user history, access to the source records or ability to generate figures. Its score margin is an abstention rule, not a probability of factual correctness.

`analysis-request.ts` validates operation cues, measure count, period, allowed wording, geography and polarity. It asks for clarification on an unspecified price or gas figure. For an accepted request, `engine/` calculates the numbers, and `respond/` adds methods, source ids and coverage. A dated single-series chart, CSV or briefing includes the underlying monthly rows. The chart leaves missing values blank. The export uses published units and includes provenance, status and revisions. Its public endpoint accepts only one known measure and two ordered month keys, with a limit of 360 months. Incomplete periods remain visible.

For other requests `facilities.ts`, `guidance.ts` and `quantities.ts` resolve supported record attributes and common paraphrases. Rephrasing is limited to one pass through the original parser under the same role. When scope cannot be resolved, the initial response stands. The visitor can still use the separate data pages.

See [evaluation](assistant-evaluation.md) for a rotated set of direct lookups and how to run external questions. Report these scores separately from regression results. The grader checks forbidden claims in generated text separately from publisher titles. Changing an attribution title alone should not change whether the assistant made a forbidden claim.

## From a question to an answer

| Step                 | Where                | What happens                                                                                                                                                                                                                                                            |
| -------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Read the words    | `normalise/`         | The text becomes tokens. Each keeps its place in the original. Misspelt words are corrected, then synonyms replaced, then [everyday sentences put into the words of the site](#everyday-sentences)                                                                      |
| 2. Tag               | `taggers/<name>/`    | Each tagger returns spans: words with a meaning, such as a measure or a month                                                                                                                                                                                           |
| 3. Settle overlaps   | `taggers/resolve.ts` | Where spans of several taggers cover the same words, the longer one stays. The top of the file has all seven rules                                                                                                                                                      |
| 4. Score             | `intents/<name>/`    | Every intent says how well the question fits and which spans its reply takes into account. The highest score goes first, then the higher priority                                                                                                                       |
| 5. Reply             | `intents/<name>/`    | The intent works out the reply with `engine/` and hands over a draft                                                                                                                                                                                                    |
| 6. Check the promise | `intents/promise.ts` | Every measure and month that the intent said it uses must be in the draft, and every figure must come from a calculation. Anything else is thrown as a mistake                                                                                                          |
| 7. Account for words | `account/`           | Every other word must belong to a phrase that changes nothing. A state, a year, "by Shell" or "median" that the intent did not use stops the reply                                                                                                                      |
| 8. Try the options   | `pipeline.ts`        | A question back offers only questions that get an answer or a refusal of their own when they are asked. With fewer than two of them, it becomes a refusal                                                                                                               |
| 9. The first of two  | `intents/parts.ts`   | "What was oil production in March, and can I export it?" When no reply takes in the whole message, the first question, the question behind a statement or the half with a figure gets its own answer, see [Two questions in one message](#two-questions-in-one-message) |
| 10. Respond          | `respond/`           | The draft is checked, and gets its sources, coverage line, notes on months, method and links                                                                                                                                                                            |

When a word stops a reply, the next intent is asked. It may answer only when it accounts for every word, and refuse only when its score is within `reach` (0.25) of the one that was stopped. Otherwise "oil production by Shell" would get the definition of oil. When nobody may reply, `account/refuse.ts` names the words that stood in the way once, in one sentence, gives a question that does have an answer, and links the records that the question names. A question about rules gets the [closest texts](#the-closest-texts) instead of such a question.

`contract.ts` has the types of everything that is passed on, and says what each field means. To see all steps for a question, call `trace()` from `pipeline.ts`.

## Who owns what

The parts below are finished and shared. Change one in a commit of its own, and run all golden questions before and after.

| Part                                                   | Owns                                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `contract.ts`                                          | The shapes that modules hand to each other, and the response                                            |
| `pipeline.ts`, `index.ts`                              | The order of the steps, and what is prepared once for a dataset                                         |
| `normalise/`                                           | From text to tokens, and back to the place in the text                                                  |
| `lexicon/synonyms.ts`                                  | Words that mean the same, everyday Nigerian English, contractions, signs, what "oil" alone means        |
| `lexicon/rewordings.ts`, `normalise/reword.ts`         | Everyday sentences for something the site has a name for, see [Everyday sentences](#everyday-sentences) |
| `lexicon/words.ts`                                     | What an ordinary word does in a question: speak of time, ask for a calculation, name a figure           |
| `lexicon/filler.ts`                                    | The phrases that a reply may leave out                                                                  |
| `lexicon/common-words.txt`, `common-words.ts`          | Correctly spelt words, first names and companies that must not be taken for a misspelt name             |
| `lexicon/places.ts`                                    | The Niger Delta, the north and the south, other countries, and places named like ordinary words         |
| `lexicon/towns.ts`                                     | The towns that the records speak of                                                                     |
| `lexicon/forms.ts`                                     | Other ways to write the name of a block or a body                                                       |
| `lexicon/senses.ts`                                    | Phrases in which a word is no name: "two months ago", "bus terminal"                                    |
| `lexicon/` (the rest)                                  | Names from the records, careful spelling, and bodies                                                    |
| `taggers/measures/`, `entities/`, `places/`, `topics/` | Which measure, record, place or subject is named                                                        |
| `taggers/questions/`                                   | The words that ask: "why", "how many", "what does X mean", "how much is"                                |
| `taggers/polarity/`                                    | What "not", "excluding" and "all but" cover                                                             |
| `taggers/periods/`                                     | Every form of time, see [Time](#time)                                                                   |
| `taggers/phrases.ts`, `sentence.ts`, `numbers.ts`      | Phrases written as data, and what a tagger can ask about the words around one                           |
| `src/shared/conversion.ts`                             | Which units can be converted exactly, and why the others cannot. Also the glossary's rounded factors    |
| `src/shared/measures.ts`, `src/shared/kinds.ts`        | The list of stored and derived measures, and the kinds of record with names. The pages use both         |
| `engine/`                                              | Every calculation, and which months a period means for a measure                                        |
| `account/`                                             | Which words stop a reply, and the refusal that names them                                               |
| `intents/arbitrate.ts`, `promise.ts`, `named.ts`       | Which intent replies, whether it kept its promise, and which record a name means                        |
| `intents/claims.ts`, `which.ts`                        | What every answer about figures reads in the same way, and the question back "which figure?"            |
| `intents/asked.ts`, `wanted.ts`, `figures.ts`          | What a question for several figures or another unit asks for, and the parts of its reply                |
| `intents/subject-words.ts`, `respond/quote.ts`         | Answers that repeat the text of a record, see [Answers in words](#answers-in-words)                     |
| `respond/`                                             | The rules every reply has to keep, and the words and blocks that make replies sound alike               |
| `intents/passages.ts`, `texts.ts`, `text-words.ts`     | The sentence of the glossary, the guides and the calendar that answers, see [Texts](#texts)             |
| `intents/reply.ts`, `dates.ts`                         | What an answer from a text takes in of a question, and the day or month that a deadline is asked for    |
| `src/shared/asset-words.ts`                            | How the status and the capacity of a map record are written                                             |
| `intents/own-days.ts`, `time-range.ts`                 | What a day of the visitor means for a deadline, and a stretch of days such as "next week"               |
| `intents/asides.ts`                                    | Remarks beside a question, such as "asking for a friend", see [Remarks](#remarks-beside-a-question)     |
| `intents/left-over.ts`                                 | For the tables and `worked/`: whether a word is left that would make it another question                |
| `intents/rows.ts`                                      | How a row of `known/` or `about/` finds its question and its sentence                                   |
| `intents/phrases.ts`                                   | Phrases that no tagger takes, such as "who runs" or "on land"                                           |
| `intents/business.ts`                                  | Which business route a question means, and what its other words have in common with the records         |

Each module below has one owner. It needs its own folders, its tests in the same place under `tests/unit/assistant/`, and the golden questions that belong to its intent.

| Module                                                              | Folders                                                       | Priority |
| ------------------------------------------------------------------- | ------------------------------------------------------------- | -------- |
| Restricted records                                                  | `intents/restricted/`                                         | 95       |
| Greetings, thanks and help                                          | `intents/help/`                                               | 92       |
| Official figures that differ                                        | `intents/reconciliation/`                                     | 90       |
| Several measures in one reply                                       | `intents/several/`                                            | 75       |
| Shares, derived measures and other units                            | `intents/share/`                                              | 70       |
| When a figure first or last did something                           | `intents/occasions/`                                          | 68       |
| Comparison of months, change and trend                              | `intents/change/`                                             | 67       |
| Several months of one measure: list, highest, ranks, average, total | `intents/calculation/`                                        | 65       |
| Fees worked out for the size or the sum in the question             | `intents/worked/`                                             | 61       |
| Questions in everyday words that one sentence of the site answers   | `intents/known/`                                              | 60       |
| One figure                                                          | `intents/figure/`                                             | 50       |
| Regulators, agencies and companies                                  | `intents/regulators/`                                         | 48       |
| The site itself, its data and its limits                            | `intents/site/`                                               | 46       |
| Records on the map, and states                                      | `intents/places/`                                             | 45       |
| Business routes: which to choose, a budget, two side by side        | `intents/choosing/`                                           | 44       |
| Business routes: penalties, conditions, "can I"                     | `intents/rules/`                                              | 43       |
| Business routes: how to start, permits, how long they last, steps   | `intents/routes/`                                             | 42       |
| Business routes: official fees, cost to start, quotes               | `intents/fees/`                                               | 41       |
| Questions about the site that one sentence of it answers            | `intents/about/`                                              | 40       |
| The calendar and the state of the licensing round                   | `intents/calendar/`                                           | 36       |
| Guide, blocks and tables, and events by the words of their text     | `intents/content/`                                            | 35       |
| Glossary                                                            | `intents/glossary/`                                           | 30       |
| Business routes: any other sentence that has the words              | `intents/wording/`                                            | 25       |
| Subjects the site does not cover, and why a figure changed          | `intents/uncovered/`                                          | 20       |
| Questions in everyday words, only when nobody else has an answer    | `intents/checks/`                                             | 1        |
| Every form of time: quarters, years, spans, "last three months"     | `taggers/periods/`                                            |          |
| Words that ask for a calculation, other units, greetings            | `taggers/operations/`, `taggers/units/`, `taggers/smalltalk/` |          |

What the taggers say about a question is under [What the taggers hand over](#what-the-taggers-hand-over).

### Who replies when several want to

The score decides, and it says how much an intent knows. The priority only settles equal scores: calculations before lookups, lookups before definitions. The numbers are fixed, and a test compares every intent with this table.

| Step       | Score | What an intent may claim with it                                                                                |
| ---------- | ----- | --------------------------------------------------------------------------------------------------------------- |
| `certain`  | 0.9   | It knows what the words mean: a measure with a month, a named record, a phrase that asks for one thing          |
| `likely`   | 0.7   | One thing is left open: no month was named, or a text without its name speaks of nearly the whole question      |
| `possible` | 0.5   | A text shares many words with the question, and names a telling one in its title or is far ahead of every other |
| `weak`     | 0.3   | It has only a sentence with the same words, or can say that a record does not have the answer                   |

Four rules settle the cases where two modules want the same question. A new intent keeps to them.

- **Words in common are a sign and no proof.** An intent that searches texts is `certain` only when the question names the record. So "what sources do you use" goes to the site and not to a guide that has the word "source".
- **A word that was only found in a record comes after one that was understood.** A list of the map with a condition such as "whose record names LPG" is `likely`. Without a kind of facility there is no list: "how many blocks are in Bayelsa" does not ask for a power station near some block.
- **"This site does not have that" comes last.** A subject is missing only when no intent has an answer for all of the question. "How much is a fuel tanker" has the words of a fuel price, and it is a cost of a business route. This is safe because an answer that leaves a word out is stopped, and the refusal comes next.
- **Common words name nothing.** "Oil", "gas" and "licence" stand in every text, so they do not tell which one is meant. `telling` in `intents/passages.ts` is the limit.

**One that waits.** `intents/checks/` has the same kind of table as `known/`, and `speaksLast`. `arbitrate()` asks it only when no other intent has an answer, so a new row there takes nothing away from the others. When it has nothing either, the refusal of the others stands.

### Agreed between modules

- **"What does X mean", "what is meant by X", "meaning of X", "what does X stand for"** is a question span `meaning`. It is never an average, although "mean" is in it.
- **"What is X"**, without a word such as "production" or "price", asks for the meaning too. The figure intent leaves it to the glossary.
- **"How much" and "how many"** ask for an amount. The glossary declines them, because a definition does not say how much: "How much is the flare penalty?" is a question for the content or for a refusal. The one exception is how many of one unit are in another, "how many litres are in a barrel": there the definition of the unit is the answer, and the intent uses the question span. A loose reply that does not use such a span is stopped.
- **"How much is petrol"** is a question span `how-much-is` and asks for a price. "How much gas is sold" asks for a figure.
- **A name that several kinds of record have** goes to one intent, see [Names of records](#names-of-records).

### Business routes

Four intents share the questions about business routes, permits and fees. `intentFrom()` in `intents/business.ts` reads the question once for all of them, and gives them the route, the regulators, the town and `rest()`, the words that nobody has explained yet. An intent claims the words it understands with a pattern, and may leave a word over only as "Not used".

- **Which route.** The name in the data comes first, then the everyday names in `everyday`, each with a weight. The work counts more than the place where it is done: "software for LPG distributors" is about software.
- **Words with the same meaning.** `meanings` lists the words that mean the same in these texts: "licence", "permit" and "approval". Add a word there when a visitor uses one that the texts do not have. It is not for synonyms that hold everywhere, which go into `lexicon/synonyms.ts`.
- **A licence that several businesses have**, such as the licence to construct, belongs to none of them alone. Without a business in the question the reply asks for it.
- **A text speaks for its own regulator.** A question that names NUPRC gets no sentence about NMDPRA, and a question about a permit gets a text that has one.
- **A licence is not the goods.** "How long does petrol last" and "how much is a truck of petrol" are about the goods. `isAboutGoods()` keeps them from the texts about the licence.
- **A day that the visitor names.** `intents/deadlines.ts` works out the day of a deadline from it, and whether another day is in time.
- **An amount that depends on a choice** is given for every option, unless the question names one. A size between two bands belongs to none of them.
- **Three kinds of money.** An official fee, a planning allowance and a cost that needs a quote never stand in one table, and a route with a quote in it has no total.
- **A penalty** is given only for the act that the question names. Otherwise all penalties of the route are listed with their acts.
- **A sentence of a route that names no document** gets a note that says so. `documents` in `intents/business.ts` lists the words that stand for a document.

`tests/fixtures/business.ts` has 285 questions with what each reply has to say, and 62 more that look alike and must get no reply about a route.

### What a question asks for

The operations tagger says what is to be worked out. It answers nothing, and the figures may turn out the other way: "why did it fall" has the direction `down`, also in a month when it rose. The fields are explained in `contract.ts`.

| Words                                                              | Operation                                                    |
| ------------------------------------------------------------------ | ------------------------------------------------------------ |
| which month had the highest, peak, oil high pass                   | `max`                                                        |
| the second highest month                                           | `rank`, `place` 2                                            |
| top three months, 3 lowest months                                  | `rank`, `count` 3                                            |
| rank the months, from highest to lowest                            | `rank` without a place and a count                           |
| did it fall, by how much, how big was the drop                     | `difference`, with the `direction` that the question assumes |
| by what percentage, growth rate, as a percentage                   | `difference`, `percent`                                      |
| month on month, yoy, the monthly change                            | `difference`, `against`                                      |
| July minus June                                                    | `difference`                                                 |
| the biggest drop, grew the most                                    | `largest-change`                                             |
| higher than, versus, which is higher                               | `compare`                                                    |
| twice, how many times higher, ratio of                             | `ratio`                                                      |
| how many months were above 1.7 million barrels, at least, ever hit | `threshold`, with `side` and `limit`                         |
| above average                                                      | `mean` and `compare`                                         |
| is it rising, how is it doing, over time                           | `trend`                                                      |
| the gap between the highest and the lowest                         | `range`                                                      |
| by month, monthly, per year, quarterly                             | `list`, `by`. "The monthly average" is one `mean`            |
| the best quarter                                                   | `list` by quarter and `max`                                  |
| median, forecast, average growth, at least 3 months                | `unsupported`                                                |

- **An amount is no unit.** "A 10 tonne plant" and "above 1.7 million barrels" have no unit span. A module that needs an amount reads it with `readAmount()` from `taggers/units/read.ts`.
- **A unit span has the name that `convert()` reads.** It is `unsupported` when no figure of the site can be shown in it. `whyNotConverted()` has the reason as a sentence: tonnes of crude oil need a density, which the records do not have.
- **"Per day"** has a span only in a sentence about a figure. A figure in kb/d already is per day. A monthly volume has to be divided by the days, so there the reply has to use the span.
- **Millions.** "Mb/d" is a million barrels a day, as in Nigeria. "Mscf", "Mbbl" and "Mboe" are thousands.
- **"Minus" and "less" before a date** are a difference, as in "July minus June". Only a month after a year is left out: "2026 less January". "Not in June and July" leaves both out, and "why does it not match" leaves out no month.
- **Small talk** counts only as a complete part of the message: "how far" greets, "how far below the average" does not. The worker processes each question independently. The browser can resolve “and in July?” from the last eligible answer before submitting the complete question. An unqualified “Why?” still needs the subject.

## What the taggers hand over

`spansOf(question, 'period')` gives the spans of one type in their order. `contract.ts` explains every field. `tests/fixtures/mixed.ts` has 200 questions with everything that each one says, so look there first when you wonder what you will get. `trace(question, context).question.spans` shows it for any other one.

### Measures

- **One id is a figure, several are a question back.** "Gas sales" fits domestic sales and exports, so the span has both ids. An answer about only one of them is dropped.
- **`partial` is a guess.** The words are only a part of names: "production", "petrol". It has every measure with that word, the most important first. Ask back, show all of them, or leave the question to another intent.
- **"Oil" and "gas" alone are their production.** They are measures in "oil company" and "natural gas reserves" too. An intent that replies without a figure may list such a span in `uses`, because the promise is only checked for replies with figures.
- **Figures share their words.** "Petrol and diesel imports" is two spans, "petrol" and "diesel imports". "Petrol supply compared to imports" is about imports of petrol. In "crude and gas exports", "crude" is left over, because nobody publishes that figure.
- **"Crude oil and condensate" is one figure or two.** It is the name of the combined figure. After "between", and with "separately" or "respectively", it is crude oil and condensate.
- **The word for a figure belongs to its product.** In "how much oil does Shell produce", the span is "oil" and "produce".
- **Words apart from the name can decide.** `apart.ts` reads them once the names are found. "According to CBN" makes it the figure of the Central Bank, "above $100" and "a barrel of oil" its price, "total fuel" every fuel and not only petrol. "Bonny Light in October 2026" is its price, because a grade of crude has no other figure here.
- **A share that is a measure is one span**: "gas flared as a share of gas production" is `gas-flared-share`, without an operation. The operation `share` is left when the part is no measure: "what share of oil production does NNPC own".

### Times, calculations and units

- **Each time is a span of its own.** "June and July" is two, "from June to July" one with `ends`. They stand in the order of the question. A difference is the later one minus the earlier one, whichever comes first.
- **A question can have several operations.** "Highest and lowest" is `max` and `min`, "above average" is `mean` and `compare`, "average by quarter" is `mean` and `list`. Use all of them, or the one that is left stops the reply.
- **`sum` of a daily rate is a volume**, for a year and for a single month: "total oil production in June". No name of a figure has the word "total" in it, so it always arrives as an operation.
- **A limit can be an average, a figure with a unit, or a bare number.** Its unit is one that `convert()` reads, `days` for "stock under 20 days" and `US$` for "oil price over $100". It has none for "more than 40 rigs".
- **What is left out has a `polarity` span and one of its own.** In "every month except June", June is a time and its token is in `negates`. Put both into `uses`, and leave June out of the months. The time alone would be read as the month asked for. "No figure for June" negates "figure": something is missing.
- **`unit` and `per` never stand together.** "In litres a day" is a unit, "per day" alone is `per`. A figure that cannot be shown in the unit needs a refusal with the sentence from `whyNotConverted()`.
- **"Is" and "was" at the start** are free when the reply uses a measure and a calculation: "was oil below 1.6 million barrels a day in May". Otherwise they stop it, because a figure alone does not say yes or no.

### Records, places and subjects

- **A name has a span for each kind it fits.** `namedRecords()` picks the one that is meant, see [Names of records](#names-of-records).
- **A town is no record.** "Is the Dangote refinery bigger than Port Harcourt" has the town, and only the refinery before it says that the one in Port Harcourt is meant.
- **A place or a company beside a measure** is left to the intent that covers it. The spans of "how much oil did Rivers State produce in June" are a measure, a time, a state and the topic `state-production`. An intent about figures does not use the state, so accounting stops it.
- **A topic stands beside everything else.** Its refusal comes after every intent that answers the whole question. It is gone when the question rules it out, "sold locally, not exported", or when figures have all its words: "petrol imports in June" is a figure, and "petrol imports by NNPC" a topic and a figure.
- **Several topics are possible**: "price of petrol and who owns OML 40". Each word belongs to one only.

### Words without a span

Whatever no tagger takes is still there as a token. An intent that understands such a word claims it in `Score.words`: "start" and "requirements" for a business route, "carrying" and "opened" for a map record. "By", "from" and "to" before a name belong to the name. A word that you cannot use stays unclaimed, and accounting decides.

### Helpers

| Helper                                                                                     | What it is for                                                                                |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `spansOf()` in `taggers/span.ts`                                                           | The spans of one type                                                                         |
| `hasWord()`, `tokensOf()`, `indexesOf()` in `taggers/span.ts`                              | Whether a word stands among tokens, the places of all spans, and the places of tokens         |
| `byId()`, `unique()` in `src/shared/`                                                      | A record by its id, and a list without repeats                                                |
| `namedRecords()` in `intents/named.ts`                                                     | The records that a question names, each with the kind that is meant                           |
| `monthsAskedFor()`, `describeAbsence()` in `engine/`                                       | From a time to months, and why a month has no figure                                          |
| `convert()`, `whyNotConverted()`, `digitsFor()` in `src/shared/conversion.ts`              | A figure in another unit, or the reason why not                                               |
| `inAskedUnit()`, `totalIn()` in `engine/`                                                  | A measure, or its total, in the unit that a question asks for                                 |
| `groupsBy()`, `groupOf()`, `overall()`, `overallFor()` in `engine/`                        | Quarters and years, and what several months of a measure come to when nobody says how         |
| `settledView()`, `ruledOut()`, `areListed()` in `intents/claims.ts`                        | The one measure that is named, what "except June" leaves out, times that fit together         |
| `unitWords()`, `monthWords()`, `countWords()` in `intents/claims.ts`                       | Words that say what a figure is anyway: "per day", "each month", "how many" rigs              |
| `offeredFor()`, `askWhichOf()` in `intents/which.ts`                                       | The question back "Which figure do you mean?"                                                 |
| `limitFor()` in `respond/limits.ts`                                                        | "Above 1.7 million barrels a day" in the unit of the figures, and how it was read             |
| `inDisplayUnit()`, `dailyLine()` in `respond/blocks.ts`                                    | A result in the unit that is usual for it, for one month and for several                      |
| `readAmount()`, `readUnitAt()`, `readPer()` in `taggers/units/read.ts`                     | "12.5 kg", "a 10 tonne plant", "$80 per barrel" at a token. No span has these                 |
| `numberIn()`, `placeIn()` in `taggers/numbers.ts`                                          | 3 for "three", 2 for "second"                                                                 |
| `sentencesOf()` in `taggers/sentence.ts`                                                   | Questions about the words around one: `isAboutFigures()`, `startsFigure()`, `isMonthSought()` |
| `readLimit()` in `taggers/units/limit.ts`                                                  | The figure and unit after "above", which `threshold` already holds                            |
| `phraseList()` in `taggers/phrases.ts`                                                     | Finds phrases that are written as data: `'how\|what do\|does it cost'`                        |
| `namesQuantity()`, `isActivity()`, `rootOf()` in `lexicon/roots.ts`                        | Whether a word says what is measured, and what "sold" and "sales" have in common              |
| `isPartOfWhole()` in `taggers/requests.ts`                                                 | Tells "a share of" from "please share"                                                        |
| `askedIn()`, `takenAway()` in `intents/asked.ts`                                           | What the question names, what it rules out, and what it takes away: "gas that is not flared"  |
| `phrasesIn()`, `linksBefore()`, `countsBefore()` in `intents/asked.ts`                     | The small words that an intent claims, such as "to" in "convert to litres"                    |
| `inWantedUnit()` in `intents/wanted.ts`                                                    | A measure in the unit of the question, as a daily rate and as a volume, or the reason why not |
| `partOf()`, `summaryOf()`, `alike()` in `intents/figures.ts`                               | A measure with its months, one figure for them, and several measures in one unit              |
| `viewIn()` in `engine/`                                                                    | A measure in another unit. Every calculation then works in that unit                          |
| `compositionsOf()`, `isPartOf()`, `wholeOf()` in `engine/`                                 | What a measure is made up of, and whether several may be added up                             |
| `context.lexicon.find()`, `.entries()`                                                     | Names of any kind in the question, and all names of a kind                                    |
| `townsOf()` in `lexicon/towns.ts`                                                          | The towns of the records with their states                                                    |
| `overall()`, `steps()` in `engine/`                                                        | Several months as one figure, and the change of every month on the one before it              |
| `spanName()`, `wholeSpans()` in `src/shared/periods.ts`                                    | "H1 2026" for six months, and the whole quarters or years that months lie in                  |
| `asksYesNo()`, `unitAskedFor()`, `wordBefore()`, `directionMeant()` in `intents/claims.ts` | What a question says beside its figure: "did it", "in Bscf", "than in", "worse"               |
| `allPhrases()` in `taggers/phrases.ts`                                                     | Every phrase of such a list in a question, with its place                                     |
| `saidIn()`, `fitting()`, `firstUnderstood()` in `intents/subject-words.ts`                 | For intents that know their subject by its words, see [Answers in words](#answers-in-words)   |
| `quote()`, `answerFrom()` in `respond/quote.ts`                                            | The text of a record with its sources and its page, by an address                             |

## Names of things

- A span type is the singular of its tagger's folder: `periods/` makes `period` spans.
- A measure has the id of its series, or that of a derived measure in `src/shared/measures.ts`.
- `query.entities` names records as `kind/id`: `asset/bonga`, `term/royalty`, `state/rivers`, `body/nuprc`. The kinds are in `src/shared/kinds.ts`. The id alone is not enough, because records of two kinds can have the same one.
- A body is a regulator, agency or company. It has the `publisherId` that sources use. A glossary term of the category `institutions` is the same body when its id equals that `publisherId`, or when its name or one of its aliases equals the publisher's name or id. So give such a term the publisher's short name as an alias. A term without a publisher keeps its own id. `context.lexicon.bodies` has the joined list.
- `query.topic` is an id from `data/topics/`.
- In code a tagged question is `q`, the context `ctx`, and what `intents/business.ts` reads from a question `biz`. The names of functions stay in the code of the worker, so a short one saves space.

### Names of records

"NUPRC" is a body and a glossary term, and "filling station" a business route and a term. The tagger returns a span for each kind. `namedRecords(question, context)` in `intents/named.ts` returns one span for each name, with the kind that fits what is asked: the term for "what does NUPRC stand for", the body for "what does NUPRC do", the map record for "where is". An intent about records replies only for the names that this gives to its kind.

### Names of ordinary words

Many names in the data are ordinary words: the glossary has "daily average", "reported figure" and "month on month". A span for such a name is `transparent`. It never removes a measure, a time or a calculation, and when the reply does not use it, each of its words is looked at for itself. It gives way to a longer name of a record, a place or a subject, and to nothing else. `isCommon` in `src/shared/kinds.ts` says which kinds have such names.

### Names in the words of a visitor

A record is found by its name, its aliases and the forms below. All of them follow from the data, so a new record needs no code.

| What people write                                 | How it is found                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "block 2A139", "PPL2A139", "Seplat Energy", "CAC" | `lexicon/forms.ts` adds these forms. The short form of a body never takes a name from a map record or another body: "Dangote" is the refinery                                                   |
| "Geregu 2", "Geregu two"                          | Numerals and number words up to eight are compared as numbers                                                                                                                                   |
| "Rainoil depot", "pipeline from Ajaokuta to Kano" | `taggers/entities/families.ts`: words from the names, towns and operators of map records beside a word for their kind. A company alone is not enough, because not every record says who runs it |
| "Warri and Kaduna refineries"                     | The same. Each name in the list gets the last word                                                                                                                                              |
| "refinery in Eleme"                               | A layer and a place of the kind `town`, with its state. The towns are the capitals and the places in the `geography` of map records                                                             |

- **A name that fits several records reports all of them.** "Rainoil depot" is three depots and "Omoku power plant" two power stations. The span has all the ids, and the intent asks which one is meant. Another word of the question can settle it, "which Rainoil depot is in Oghara", and is then a part of the span.
- **A name beside an unknown word is not reported.** "Bovas Ibafon depot" is not the depot in Ibafon that has a record. It stays a layer, a town and a word that nobody understood.
- **A record beats a place over the same words.** Soku is a town, and "Soku gas plant" is the record.
- **States, towns and countries with the name of something else need a sign.** "Delta", "Plateau", "Rivers", "Brass" and "PH" are places after "in" and with a capital inside a sentence. The three states are also places beside another state and before a word such as "depots". "Niger" and "Benin" are the neighbours beside another country or a word of trade, and the state and the city otherwise.
- **A word can be a name in one phrase and not in another.** Add the phrase to `lexicon/senses.ts`. It never makes the assistant ignore a word: a word that is no name any more is looked at like any other.

`tests/fixtures/names.ts` lists more than 450 questions with the records and places that each one names. Add a line when you change how names are read, and write it before the code.

### Subjects the site does not cover

`taggers/topics/` finds the subjects in `data/topics/`: "how much be fuel now", "which state produces the most oil". It looks for the names of a topic in the data, and for the ways to ask in `taggers/topics/subjects.ts`. The top of that file explains how a pattern is written.

- **It only says what a question is about.** A topic span is always `transparent`, so it removes no measure, record or time. Only a guess goes, such as "price" in "the price of petrol". The intent for these subjects decides whether to refuse.
- **It gives way to what the site has.** Measures or a table with the same words win. "Gas exports in June" is a topic until a series has that name. "Who buys our gas exports" says more than the name, and stays one. So nothing in the assistant changes when figures arrive, but the reason in `data/topics/` may need a correction.
- **What a word means is no topic.** "What is crude theft" belongs to the glossary, and "how much crude was stolen" is a topic. For a bare name, such as "oil theft", both spans stay and the intents decide.
- **An unknown subject has no topic.** "What is a bill of lading" has none, because no file in `data/topics/` is about it.

To add a subject, write its file in `data/topics/` with the names that people use. Often that is enough. When a name would catch questions that the site can answer, leave it out and write a pattern instead. First add questions to `tests/fixtures/subjects.ts`: those that are about the subject, and those that only sound like it.

## Time

The site has figures for months. Everything that `taggers/periods/` reads is one month, a run of months, or a time for which there is no figure. The list in `tests/unit/assistant/taggers/periods.phrases.ts` shows about 600 phrases with what each one means. Add a phrase there before you change a rule.

| Words                                                         | Meaning                                                                                                               |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| "June"                                                        | The most recent June that is over. Several months without a year lie in one year, if they can                         |
| "last month", "last quarter", "last year"                     | The one before the one that is running today, whether published or not                                                |
| "latest", "now"                                               | The latest published month                                                                                            |
| "the latest month for which both are available"               | The latest month in which every figure of the question is published                                                   |
| "the month before", "a year earlier"                          | Counted from the other time in the question, or from the latest month in "up from a year earlier". Otherwise `unread` |
| "the last three months", "the past year"                      | The last three or twelve published months                                                                             |
| "so far this year"                                            | January to the last month that is over                                                                                |
| "since June", "from June"                                     | June to the latest published month                                                                                    |
| "after June", "before June"                                   | June itself is left out                                                                                               |
| "from June to August", "between June and August"              | One time, with `ends`. "Difference between June and August" names two times                                           |
| "June 2026 and 2025"                                          | June of both years                                                                                                    |
| "5 June", "yesterday", "this week", "early June"              | `unread` with `finer`. The refusal says that the figures are monthly                                                  |
| "early 2026", "Jun 25", "2024/25", "August 2026 to June 2026" | `unread`, because it could mean two things or nothing                                                                 |

The folder reads in three steps. `line.ts` writes the question as a line of items, such as `last N3 month`. `rules.ts` has the patterns that turn items into times. `years.ts` finds the year of each month that has none. Months are numbers in there, and become `PeriodValue` at the end.

What no rule reads is left to the word accounting, which stops every figure at an unused word of time. So a phrase that is missing leads to a refusal and not to a wrong month. "By June" is left to it on purpose: it can mean until June or in June.

### Crude oil before 2024

NUPRC's own monthly figures begin in January 2024 here, and those of the Central Bank in January 2021. `taggers/older.ts` puts the older series in place of the newer one when a question about crude oil asks for a time before 2024, or for the lowest or highest month of all and that month is in the older series. The line on how the question was read says so. It is not done when the question names the publisher, asks for condensate as well, or counts months beyond a limit: the two series do not measure exactly the same.

`respond/earlier.ts` adds "Not counted" as the first block of an answer whose question starts before the figures do: "lowest gas production since 2015" is answered from 2021 on, and the reply says which months it knows nothing about.

## Word accounting

Every word of every sentence is treated alike. It is harmless only in one of these cases:

- The intent uses it: it is in a span in `Score.uses`, or its index is in `Score.words`.
- Its span is `optional`: "what", "how much", and "which" before a word for a figure.
- It belongs to a phrase in `lexicon/filler.ts`, in the place where that phrase may stand.

`filler.ts` can ask for a condition behind a phrase: `(used)` for a measure or a time that the reply uses, `(quantity)` for a question that also has a word such as "production". `account/filler.ts` has the list.

Every other word stops the reply. Few words are free anywhere, such as "the" and "please". "Have", "can", "need", "us" and "from" are not, because they change a question: "how much oil does Nigeria have" asks for the reserves. The top of `filler.ts` explains how phrases are written. Before you add one, think of the worst case: with these words left out, could a figure answer another question?

**Loose replies.** An intent whose reply holds no figure can set `loose`. Words that nobody understood, and names that it does not use, are then mentioned as "Not used" and do not stop it. Use it for a reply that stays right whatever the other words are, such as a definition. A time, a calculation, "how much" and question words such as "why" and "who" stop a loose reply too, unless the intent uses them. A word that only sometimes asks for a calculation, such as "minimum" in "the minimum distance", does not when the operations tagger left it alone. These are the `looseOperationWords` in `lexicon/words.ts`. `loose` has no effect

- on a reply with figures: a measure in the query, a result, a `stat` or `calc` block, or a table with a column of numbers,
- after another intent was stopped by a word.

**An ordinary word left over.** "Condensate alone, September 2026" is clear, although nobody knows what "alone" does there. `account/doubt.ts` lets a reply with the score `certain` through when only words marked `free` in `lexicon/common-words.txt` are left. The first block then says "Not understood", with these words. A time, a calculation, a name, a number, "not", "why", a word of the trade and a word that nobody knows go on stopping the reply. Before you mark a word as free, think of the question in which it changes the answer.

**Time words that are not about time.** "Start", "first" and "months" count as time only beside a date or a measure. In other places no tagger takes them, and an intent that is not about figures claims the ones it understands in `Score.words`: "start" in "how do I start an LPG business", "days" in "how many days does a permit take". Never claim a word that belongs to a date. For a reply about a measure, claiming an `unread` period is thrown as a mistake.

### What the site has about a name

A refusal can still help. When a question names one or two places, businesses, terms or dates of the calendar, `account/on-record.ts` puts what the site has about them below the refusal: "No exact answer was found, but the site has this about Kano". The kind stays `not_covered`, and `query` stays empty. A term is left out when the question is about a figure, because its definition would say nothing about it.

### Pages with the words of the question

`nearby()` in `account/nearby.ts` ends a refusal with up to three pages under "Pages here with words of your question". It compares the words of the question with the names and texts of the glossary, the guides, the calendar, the business routes, the map records and the tables. A rare word weighs more than a common one, and a name more than a word in the middle of a text. The best sentence stands beside the name of the page.

- **It is no answer**, and the heading says so. The kind stays `not_covered`, and `query` stays empty.
- **Beside a question for a figure, a sentence with a number is left out**, because the visitor would take that number for the answer. The name of the page and its link stay.
- **Nothing is shown for another country, for goods on sale, or when only a small part of the question is found.**
- The texts are prepared at the first refusal and not at the start of the worker.

`nearby.test.ts` has examples. Of 73 refused practice questions whose answer is on the site and that got such a list, 43 had the right page in it.

### The closest texts

"How many bidders may one technical partner back?" is refused, because nobody knows what "back" means here. Yet one section of a guide speaks of all the rest. `closestTexts()` in `account/closest.ts` finds up to two such texts for the refusal. They are no answer: the kind stays `not_covered`, the first line says "No direct answer", and `query` stays empty, so that no test and no page can take them for one.

- **Only for rules, licences, dates and businesses.** For a question that asks for a figure, the figure of a text would pass for the answer.
- **Never a line of a fee table, and never a reason not to start.** The fee of a new outlet would pass for that of a renewal, and "no fleet wants it" is a condition and no fact.
- **When an amount is asked for**, the title of the text has a word of the question. Where the question names a term and the text has an amount, it has two of them: a text about the hydrocarbon tax mentions prospecting licences, and its 30% is not their price.
- A text needs two words that say something. A month, a number and "not" are in many texts.

`closest.test.ts` has examples of each. Before a limit there is changed, look at what the refusals of all practice questions show.

## Add a tagger

1. Add `src/assistant/taggers/<name>/index.ts` with a default export of the type `Tagger`. The list of taggers is generated.
2. List in `words` every word it knows that is not a name in the data, written the way it should be shown. Those words are then corrected when misspelt, and are never "corrected" into something else.
3. Find names with `context.lexicon.find(question, ['asset'])`. It returns every match at every length. Several entries of one kind mean that the name is ambiguous. Report that in the span, and never choose.
4. Make spans with `spanOf()` from `taggers/span.ts`. Compare `token.text`, which is in lower case, corrected and with synonyms replaced. Use `token.capitalised`, `token.gap` and `token.possessive` for the form of the original.
5. Write phrases as data with `phraseList()` from `taggers/phrases.ts`: `'thank you very? much?'`, `'go|goes up'`. Longer ones are tried first. For the words around a phrase, go through `sentencesOf()` and ask the `Sentence`: `startsFigure()`, `isClosed()`, `isTime()`.
6. A span takes its own words only, wherever they stand, and not the words between them. In "which month had the highest crude oil production", the operation is "which", "month" and "highest", and the measure stays free for the measures tagger. Joining words such as "between" and "and" need no span; `lexicon/filler.ts` has them.
7. Mark a span as `optional` only when an answer may ignore it without a mention, such as "what is". Mark it as `transparent` when it is a name made of ordinary words.
8. Take a word with a second meaning only where the words around it allow it. "May" is a month in a date position only. To decide against another tagger, add `settle()`, which gets both spans. Return `undefined` when you have no opinion.

Mark what you recognise and cannot use as well, as the periods tagger does with `unread` and the operations tagger with `unsupported`. The refusal can then say what stood in the way.

## Add an intent

`intents/figure/index.ts` is the example.

1. Add `src/assistant/intents/<name>/index.ts` with a default export of the type `IntentModule`, and the priority from the table above.
2. `score()` returns null when the question is not for this intent. Otherwise it returns a step from `confidence.ts` and, in `uses`, the spans that the reply takes into account. **`uses` is a promise.** Put words the intent understands without a tagger in `words`.
3. `run()` returns a draft, or null when it cannot reply after all. An intent that has to search for long can give its score without the search, and put `uses` and `words` into the draft. `wording/` does, and runs only when no other intent has an answer.
4. Turn a period into months with `monthsAskedFor()`, and calculate with `engine/`. Each calculation says which months it used, which are missing and how it was done. A month without a figure is no mistake: `value` is then null and `refusal` has the reason. `sayResult()` gives the words for either.
5. Put every calculation behind the reply into `results`, also those without a value. Name all other sources in `cites`, in the form that records have: `{ source, locator }`.
6. Write `reading` with the helpers below, as one sentence that says what the reply is about, with the months.
7. When a month has no figure, reply with `not_covered` and show the latest one only under its own name.
8. For a question back, give complete questions as options, for example from `questionFor()`, or from `questionAbout()` in `respond/questions.ts` for a calculation. `trace().dropped` lists those that the assistant does not understand itself, and a test asks for none in all golden questions.
9. A refusal about a subject sets `query.topic`, or has a block that says why.

### Read words that no tagger takes

An intent about records has to read phrases such as "who runs", "on land" or "still under construction". `readerOf(question, { A: assets, P: places })` in `intents/phrases.ts` writes each name as one letter and looks for phrases in the rest: "does Chevron run Escravos terminal" becomes "does chevron run A". No word inside a name is then read for itself, and a phrase can say where the name has to be.

| Part           | What it does                                                               |
| -------------- | -------------------------------------------------------------------------- |
| `take(phrase)` | Whether the phrase stands in the question. Its words count as understood   |
| `has(phrase)`  | The same without that, for a phrase that only decides between two readings |
| `add(tokens)`  | Words that count as understood for another reason                          |
| `left()`       | What nobody has understood yet, by the rules of `account/`                 |
| `understood()` | `uses` and `words` for the score                                           |

In a phrase, `|` stands between two forms, `~` is any ending of a word, and brackets only group: `who|whom|(run|operat)~ by`.

### Map records, lists and states

`intents/places/` reads a question in one of two ways.

- **With the name of a record**, `request.ts` finds what is asked: place, status, operator, capacity or a date. Any other word has to stand in the record itself, and the sentence of the record with most of these words goes into the title. A word that stands nowhere gives a refusal with the title "what the record says", which names the word and shows the record. Every reply has the whole description of the record and all its sources.
- **Without one**, `selection.ts` makes conditions of the words: a kind of facility, places, a status, a company, land or sea, and words that stand in the records, such as "LPG" or "OML 67". A word that no record has gives no list at all. Neither does a "not" or "except" that belongs to anything but a place or a status, because the list would then show the opposite.

These rules keep a reply from saying more than the sources:

- A list says that the map is a selection. A list by status says for how many records no status is known.
- Nobody gets coordinates as an answer, because no position on the map is surveyed.
- A capacity has the source and the day in its note. The largest one is named only among facilities with the same unit, with their number, and capacities are never added up.
- The record names who runs a facility. Who owns it is said only in the words of the record.
- A facility at sea is in no state. It counts for the Niger Delta when its position says so.

`tests/fixtures/places.ts` has 350 questions with the answers worked out by hand. Add a line before you change how a question is read.

What `respond()` does, so that no intent has to:

| From         | It adds                                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `results`    | The sources with the months they cover, the coverage line for each measure with the reason for every gap, notes and revisions of the months used, the method, links to the series |
| `cites`      | One citation for each source, with all its places in `locators`                                                                                                                   |
| `links`      | The address for a site link such as `map/bonny`. The same for `to` of a list item                                                                                                 |
| The question | "Read "agust" as August." and "Not used: ..."                                                                                                                                     |

It throws a `DraftError` for a draft without a title, a reading that is no sentence, an answer without content, source or link, an answer about a measure without a calculation, fewer than two options for a question back, a table row with the wrong number of cells, a link that leads nowhere, and a measure, record, topic or source that does not exist.

The promise check throws when a measure in `uses` is not in `query.measures`, when a month in `uses` or in `query.periods` is in no calculation, and when a `stat` shows a figure that is in none. Spans that a used negation covers are left out of this, and the months that they name as well: "2026 without June" is not about June.

### Words and blocks

Use these from `respond/words.ts`, so that all replies sound alike. Names of measures are in small letters inside a sentence, and names of places, companies and terms stay as they are.

| Helper                                                                        | Example                                                             |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `headline(measure.name, periodText(...))`                                     | Crude oil only, November 2026, the latest published month           |
| `operationHeadline('mean', [crude], ...)`                                     | Average crude oil, January to June 2026                             |
| `operationHeadline('max', [gas], ...)`                                        | Highest gross gas, January to August 2026, every month on this site |
| `operationHeadline('compare', [crude, gas], ...)`                             | Comparison of crude oil and gross gas, August 2026                  |
| `periodText(period, months, view)`                                            | Q2 2026 (April to June 2026)                                        |
| `recordHeadline('Bonga', 'map record')`                                       | Bonga, map record                                                   |
| `recordHeadline('LPG distribution', 'business route', 'licence and permits')` | LPG distribution, business route: licence and permits               |
| `periodsText(periods, without, view)`                                         | 2025 (January to December 2025) without June 2025                   |
| `groupText(group, view)`                                                      | Q1 2026, or January and February 2026 when March is missing         |
| `nameInText(crude)`                                                           | crude oil                                                           |
| `measureInText(crude)`, where "crude oil fell" could be about its price       | crude oil production                                                |
| `stateText('Rivers')`                                                         | Rivers State                                                        |
| `fromTo('2026-06', '2026-07')`                                                | June to July 2026                                                   |
| `lowerFirst('Mining leases (PML and OML)')`                                   | mining leases (PML and OML), and "LPG refilling plant" stays        |
| `listOf(names, 'or')`                                                         | crude oil, gross gas or condensate                                  |
| `isOrAre('petrol imports')`                                                   | are                                                                 |
| `lowerFirst('Oil or gas field')`                                              | oil or gas field. `LNG plant` keeps its capitals                    |
| `textOf(point(...))`                                                          | 1,687.71 kb/d                                                       |
| `averageText(mean(gas, months), gas)`                                         | 225,501.15 MMSCF a month                                            |
| `monthText(crude.measure, june)`                                              | 1,555.22 kb/d in June 2026                                          |
| `placedText(crude, months)`                                                   | 43 rigs in June 2025 (also in July 2025)                            |
| `placeText(2, 'highest')`                                                     | second highest                                                      |
| `sayResult(compare(may, june), changeText)`                                   | up 24.87 kb/d (1.63%)                                               |
| The same for a month without a figure                                         | There is no published figure for the months asked for.              |
| `changeQuestionFor(crude, '2026-06')`                                         | How did crude oil change in June 2026?                              |
| `questionFor(crude, '2026-06')`                                               | What is the figure for crude oil in June 2026?                      |

`namedKinds[kind].noun` in `src/shared/kinds.ts` has the noun for `recordHeadline()`. `textOf()` and `changeText()` throw without a result, so call them through `sayResult()` wherever a month can be missing.

`respond/blocks.ts` has `prose()` for a paragraph, `covers()` for what a measure is about, `sentencesBlock('What to know', isPlanned && 'It is planned.')` for the sentences that there are, `latestMonth()` for a refusal, `statOf()` for one published figure, `statsOf()` for several, `statsNamed()` for several under names such as "The highest month", `calcOf()` for a result, `monthsTable()` for the figures behind one or more results by month, `viewTable()` for one measure in the unit that was asked for, `viewsTable()` for several measures, each in its unit, `placesTable()` for months in order of size, `dailyLine()`, `inDisplayUnit()`, `workingOf()` and `workingsOf()`. A table names the kind of each column: `number` with its unit and digits, `month` for `YYYY-MM`, or `text`. `respond/links.ts` has `linkToRecord()` for the link to any record, `linksToNamed()` for all records that a question names, and `nameOf()` for the name of one. A note on a month that a text or a list of the draft already has is not added a second time. `formatMoney(10500, 'USD')` in `src/shared/format.ts` writes US$10,500.

A reply about more than one figure ends with `replyOf()` from `intents/figures.ts`. It writes the query from the figures and adds what a reader has to know before setting them against each other: one is a part of the other, or they have different publishers. These rules hold for all of them:

- **Different units stand side by side.** They are never added, subtracted or called higher. A monthly volume and a daily rate of the same kind are put into one unit first, and the published figure stays in the reply.
- **A sum needs one whole.** `wholeOf()` finds it in `data/balances/` and in the formulas of derived measures. Without it, the reply has the separate figures and the reason.
- **A share needs its whole, and one publisher for both.** Over several months it is total divided by total, and not the average of the monthly shares.
- **Each figure keeps its own months.** For "latest crude and latest gas" the title has the month after each. A comparison without a time takes the latest month that both have.

`respond/changes.ts` has what goes with figures that are set against each other. None of it needs a question, so any intent can use it.

| Helper                          | What it gives                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `fromTo()`, `monthBeside()`     | "June to July 2026", and "June" beside a month of the same year                                |
| `differenceText()`              | "24.87 kb/d (1.63%) higher". `changeText()` says "up" and "down"                               |
| `judged()`                      | "yes" or "no" before an answer, and "not up" behind one, when the question has a direction     |
| `changeBlocks()`                | A change as a figure, with the percentage before it when that was asked for                    |
| `dailyChange()`, `lengthNote()` | The change per day where two volumes are of different length, and a sentence for more than two |
| `timesTable()`, `stepsTable()`  | A row for each time, with the change on the row before                                         |
| `overTime()`                    | The figures by month, and by year for more than 24 months                                      |
| `movement()`                    | The highest and the lowest month, how often it rose and fell, and the table                    |

### Change, comparison and trend

`intents/change/` answers for one measure. `read.ts` makes a plan from the question, `sides.ts` and `trend.ts` make the reply.

- **The direction in a question is only a claim.** "How much did it fall" and "did it fall" get what the figures did. "Why" is for another intent. A question for a yes or a no gets one, and any other question that is wrong about the direction gets "up 24.87 kb/d (1.63%), not down".
- **A year that is not over is set against the same months** of the other year, and the first line has the months. A total without every month is shown in a table and never called the lowest.
- **Volumes of whole years and quarters are added up** when both have equally many months. Everything else is an average.
- **A percentage changes by percentage points.**
- **A daily rate stays one.** "By how many barrels did it rise" gets barrels a day, because a longer month has more barrels at the same pace. Volumes of whole months get the change per day beside theirs.
- **A trend is told in figures**: first, last, highest and lowest month, and how often it rose. It says nothing about the reasons, and only the notes on a month pass on what the source gives as a reason.
- **Charts.** For a supported monthly series and period the final response includes a chart, a table, a dated Explore link and a CSV. Other replies can link to the measure page.

### Figures of two publishers

NUPRC and the Central Bank both publish crude oil production. The assistant takes that of NUPRC, unless the question names the bank. For a month before the first one of NUPRC, `intents/figure/` says that there is no figure, and under "From another publisher" that the bank has one and how to ask for it. A series is offered like that when it has `secondary` in its record. The two are never joined, because they count in different ways.

### Two questions in one message

`partsOf(question)` in `intents/parts.ts` splits a message where a new question starts. An intent that answers one part adds `...notAnswered(question, words)` to its blocks, with the words that its reply is about. The reply then names the other question and asks for it on its own.

When every intent was stopped, `pipeline.ts` asks the first question alone and puts the others under "Not answered here". It does so only when each part could stand on its own (`firstOf()`): "in Rivers, what was oil production" is one question. And it does not when another part is about figures too and gets no figure of its own. In "how much was crude, and how much was condensate by Shell", the last two words may be meant for both. A text never stands in for an amount: in "how much is the licence, and how long is it valid" the first question goes before a text that has the words of both.

A message can also begin with a statement that is no [remark](#remarks-beside-a-question): "Fuel is scarce here. How many days of petrol are in stock?" `afterStatement()` in `intents/parts.ts` finds the question behind it, and the reply says what it left aside. A statement has a verb, a greeting or an insult, and no word that limits the question. "Before tax. What was crude in June?" is stopped. After "I have a depot", a question without a figure is about the depot, so the statement is not left aside. `ofBusiness` in the same file lists the words of such a question, for example "licence" and "fee".

"Price of oil in October, price of petrol too" has one half that the site can answer. `halvesOf()` cuts at each "and" or comma, and the pipeline answers the half with a figure and names the other one. It does so only when

- the other half gets an answer or a refusal of its own, so that no limit is lost,
- no word relates the two, such as "than", "total" or "without",
- neither half begins with "in" or "by", or has a place or a body in the second half: these may be meant for both,
- the message has at most 24 words, because each half is read as a question of its own.

### Remarks beside a question

"How many rigs were active in March? Asking for a friend." Who asks, what the answer is for and how much of a hurry it is do not say what is asked. `withoutAsides()` in `intents/asides.ts` takes such remarks off, `pipeline.ts` reads the question alone, and the reply names what it left aside.

- **A remark has a sign**: somebody who needs, writes or argues about something, a thing such as a report or an exam, a hurry, a feeling. The lists are at the top of the file. A new word there needs an example in `asides.test.ts`.
- **Every word of it is ordinary.** A number, a name, a place, a time that has passed, a word that limits ("only", "without") or one of the trade ("offshore", "stolen", "fee") may say which figure or which rule is meant. The words then stay in the question and stop the reply as before. So does everything after "I mean" or "my question is about".
- **Within a sentence**, "for my report" is left aside only when the reply is about figures, a meaning, a place or the site. In "what do we pay for a late report" the report is the subject.
- "It" after a remark may mean what the remark speaks of, so "My boss has a report. Who wrote it?" is not cut.

A test puts remarks before and after questions of every kind and compares the reply with the one to the question alone.

### Several figures, each with its time

"Crude in June and latest gas" has a time for each name, and "crude and gas in June" one for both. `pairUp()` in `intents/several/read.ts` decides by what stands side by side. "Oil and latest gas, June 2026" does not say what June is for, so it gets no figure. A share and a subtraction need the same time for both figures.

`amountsIn(question)` in `taggers/units/read.ts` has every amount that was written, with its unit and its decimal places. Pass it the places of the periods, or a year counts as an amount.

### Answers in words

Many questions are answered by a sentence that a record has already: "who regulates filling stations", "can I use this data". `intents/site/topics.ts` and `intents/regulators/duties.ts` are the examples. Each entry of such a table has the first line of the answer, the addresses of the texts behind it, and the words that ask for it.

- **The text comes from the record.** `answerFrom()` in `respond/quote.ts` builds the whole draft from addresses, so every sentence arrives with its place in the source and with the page that shows it.

| Address                                     | What it is                                              |
| ------------------------------------------- | ------------------------------------------------------- |
| `pia-authority/1`                           | The second paragraph of a section of the guide          |
| `pia-authority/0-2`                         | The first three, as a list                              |
| `pia-authority`                             | Its summary, with the sources of the whole section      |
| `term/depot`                                | The definition of a term                                |
| `route/filling-station/licence-to-operate`  | A permit of a business route, with the page to apply on |
| `sources/neiti`                             | A document, with the year it covers                     |
| `fees/ndpc-registration-2024/0`             | The first line of a table of fees, with its amount      |
| `+route/filling-station/licence-to-operate` | The same page as a link, without the text               |

- **The first line is written by hand**, because no record has it. Write a test that finds every address in `data/`, and one that holds the line against the text. `regulators.test.ts` checks that each body in a line is named in the texts behind it.
- **Claim every word you know, and no other.** `saidIn()` compares words without their endings, `fitting()` finds the entries whose words are all there, and `firstUnderstood()` takes the first one that leaves nothing out. "Who regulates electricity" then stops at "electricity".
- **A word with a second meaning needs the order of the words.** `test` is a pattern for that: "who can get a depot licence" does not ask who gives it.
- **Say when the site does not say it.** An entry in `intents/site/topics.ts` with `isUnsaid` is a refusal: who pays for the site, what is kept of a question, whether there is an app. A text close by would sound like an answer.
- **Try an entry with yes and no.** "Is NEITI an agency" must not get the "No." of "is NEITI the regulator".

## Texts

`glossary/` and `content/` answer from written texts, and share the search for the sentence that answers. A question is seldom put in the words of a title, so `passagesFor()` in `intents/passages.ts` compares it with every sentence:

1. **How much of the question it speaks of.** Rare words count for more. A word that only the paragraph, the title or the rest of the record has counts for less. `text-words.ts` has the stems, the other words that the texts use ("cancel" for "revoke"), and the words that only ask.
2. **Whether it can be the answer.** "How long" needs a time, "how much" an amount, "who" somebody, "can I" a permission. The table `demands` has these, and `worth` what each one counts for. Without the number, the date or the permission that was asked for a sentence is `isOpen`, and nobody may answer with it.
3. **What has to stand with it.** A sentence such as "The Minister chairs it" is shown with the one before it. The rest of the paragraph always follows, so that no condition is lost. A sentence of a summary is followed by the paragraph behind it, which has the source.

`takenIn()` in `intents/reply.ts` then decides whether the sentence may answer at all. A company, a state, a year or a "not" that the text does not speak of stops it. So does a word that no record knows. `isForOthers()` tells questions about figures and the map apart before a search, because the first search has to read every text. `asksForFigure()` stops both intents when a measure is asked for with a month or year, or its amount: "how much gas is flared by NNPC". Texts are full of other percentages and volumes, and one of these would pass for the answer.

Blocks, tables and the list of dates have no such search. They answer only when they know every word of the question.

When an answer is wrong, look for the rule that is missing, not for the question: a new line in the word table or in `demands` has to help questions that nobody has asked yet. Try it with new questions before you keep it.

## Everyday sentences

Many people ask in words that no record has: "how much petrol do we burn every day", "the regulator is silent about my application". These are the places for them. Take the first one that fits.

| Place                     | For                                                                               | Example                                              |
| ------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `lexicon/synonyms.ts`     | Words that mean the same in every question                                        | "wetin" for "what"                                   |
| `lexicon/rewordings.ts`   | A sentence that asks for exactly the same as another one                          | "gas that left the country" becomes "gas exports"    |
| `intents/known/table.ts`  | A question that one sentence of the site answers, though it has none of its words | "Can I start to build while I wait for the licence?" |
| `intents/known/duties.ts` | The same for what the law asks of a company, a station or a community             | "Can my son, who is 16, help out at the forecourt?"  |
| `intents/checks/table.ts` | The same for what people check before they act. It is asked after all others      | "Is bunkering a crime?"                              |
| `intents/about/table.ts`  | The same for the site itself                                                      | "How should I reference your oil production table?"  |
| `intents/worked/rates.ts` | A fee that follows from a size, a sum or a number of years in the question        | "Renewal for a station with 100,000 litres"          |

- **A rewording changes what is asked for no one.** It may put words in another order or take away words that say nothing. "Is it true that production fell" stays a claim, so the reply says yes or no. The groups of a pattern keep their tokens, so a refusal still quotes the visitor.
- **A row of a table says what is asked, and never what the answer is.** `says` is a part of the sentence in `data/`, and a test fails when the record has it no more. Each row has the words that must be there in `ask`, and in `not` those that make it another question. What is left over is checked by `left-over.ts`: a place, a body or a figure that the sentence does not speak of stops the reply, and the next row that fits is tried. `also` has words that may be there too, such as "my father has". `patterns.ts` has the lists that several rows share.
- **A rate is read from the fee tables or from the sentence that states it.** No amount is written in the code. When a size is outside of the table, `work()` returns nothing. Above the highest step, the reply is the rule and no amount.
- **The sentence must be an answer to this kind of question.** `demandOf()` in `intents/passages.ts` says what "how long", "how often", "how many people" or "when" needs in a sentence: a time, a count, a day. Without it a text with the same words is no answer. `lastsLong()` in `intents/rules/` does the same for how long a licence is valid.
- **Try a new row with questions that only share its words**, and add these to `known.test.ts` or `everyday.test.ts` with what they must not say.

### Messages that ask nothing

`intents/help/remarks.ts` answers anger, praise, good wishes, bad news, a test, a number alone, a phone number and other languages with one friendly sentence. It takes a message only as a whole. As soon as one word is left over, the message is read as a question.

A message about danger goes before everything else. `data/topics/emergency.json` has the names, such as "leaking cylinder", and `taggers/topics/subjects.ts` what people write when something burns or somebody is hurt. `data/topics/local-supply.json` is about fuel that has run out in one place, which the site does not know.

## Deadlines

`intents/calendar/` works with the day of the question. `agenda.ts` lists what is due in a time, `event-days.ts` says when one deadline comes next and whether something is late, and `round.ts` how far the licensing round has come.

- **A day in the question is read for what it is.** "Issued on 5 August" is the start of a licence, "filed on 16 December" is when something was sent, and "the return for November" is about a month that is over. `own-days.ts` tells these apart.
- **The calendar decides, and not the text of a guide.** A guide was written before the days that it names.
- **A penalty for being late comes after the day**, and only when the record of the event has one.

## Add a synonym

- Two words that mean the same in every question go into `synonyms` in `lexicon/synonyms.ts`. Names in the data go through the same table, so either form can be used there.
- A name for one record goes into the `aliases` of that record. Give a series every name people use, with and without "production". For a layer, a guide section or an event, it is a few words that people use for the subject: "strategic stocks".
- Forms of one word, such as "sold" and "sales", go into `wordFamilies`. This only helps to recognise measures.
- A misspelling needs no entry. Words of 4 to 7 letters may have one mistake and longer ones two, and the first letter has to be right or swapped with the second. Words of up to three letters are never corrected. When several words are as close, the one that makes a name with the word beside it is taken: "wari refinery". A word is read as a misspelt month only where a date would stand.
- When an ordinary word is "corrected" into a name, add it to `common-words.txt`, and run `npm run generate`. A first name goes into `firstNames` in `common-words.ts`.
- When a name is found in a phrase that means something else, add the phrase to `senses.ts`.

## Add a kind of content

A new record of a known kind needs no code. [data.md](data.md#add-a-kind-of-record) has the steps for a new kind. The assistant finds its names and links its records from the entry in `src/shared/kinds.ts`. If people may mean another record by the same name, add the kind to the order in `intents/named.ts`. Then an intent has to use it: `intents/content/` for kinds that only have a text and a page.

## How well it does with new questions

On 24 December 2026 it got 120 questions that it had never seen. Their writers saw `data/` and nothing of the assistant. The rules were fixed before the first question was written, and two readers judged each answer.

| Questions                         | Number | Right | Partly right | Refused | Wrong but looks right |
| --------------------------------- | ------ | ----- | ------------ | ------- | --------------------- |
| The site has the answer           | 91     | 23    | 15           | 53      | 0                     |
| The site does not have the answer | 29     | 27    | 1            |         | 1                     |

So it seldom misleads, and it refuses more than half of what the site could answer. A refusal lists the pages with the words of the question. 7 of the 27 right refusals said only that no answer was found, and not that the site does not have it.

An earlier round with 130 other questions had 7 wrong answers and did not pass. Their causes were repaired before this one. The wrong answer of this round, and three replies about something else, were repaired after it. The other 116 replies have kept their titles, but the version in this repository has not been measured with new questions again. The questions of both rounds have been read since. They can help with repairs and cannot measure any more.

## Check a change

```
npm run test:golden                                        # all questions
GOLDEN_INTENT=glossary npm run test:golden                 # those that belong to one intent
GOLDEN_ONLY=points,derived npm run test:golden             # those in some files
GOLDEN_ONLY=points GOLDEN_SHOW=all npm run test:golden     # with every wrong answer
```

A module is finished when the questions that belong to its intent are 95% right, without a silent wrong answer. [tests/golden/README.md](../tests/golden/README.md) says which questions belong to which intent, and who changes the thresholds.

**No believable question may end in a mistake.** A broken promise is thrown, and the visitor then reads that something went wrong on this site. `no-mistake.test.ts` asks for every measure and every route in many ways and at many times. When you add an intent or a form of time, add its words there.

**A unit test of an intent asks that intent alone**: `trace(question, context, { intents: { glossary } })`. What the whole assistant replies goes into the golden questions. Otherwise a new module breaks the tests of another one by answering a question that nobody answered before.

- `tests/fixtures/large.ts` makes a dataset of the size expected later, with made-up names and figures. `tests/fixtures/assistant.ts` has it ready to ask as `largeContext`, next to `realContext` with the records of the site. `tagged()` returns the spans of one type.
- `answer.test.ts` asks for one figure with 140 words and phrases that the site cannot narrow it down to, such as a company or a year, in 12 places of a sentence each. Add to that list when you teach the assistant a word that could narrow a question.
- `tests/fixtures/mixed.ts` has 200 questions that mix parts, with every span they should give. Add a line when you change a tagger, and decide what it should say before you look.
- `tests/fixtures/texts.ts` has more than 300 questions about the glossary, the guides, the calendar, the blocks and the tables, with the words that must stand first, and more than 40 traps that these come near to. Figures in it are read from `data/`. When a law or a definition changes there, a test asks for the new words.
- `tests/fixtures/new-measures.ts` has 100 questions about fuel supply, prices, rigs, flaring, the years before 2024 and the tables, graded like the golden set. The figures in it are read from `data/`. Add questions there when a series arrives.
- `one-more-limit.test.ts` puts a limit that no figure has, such as "by Shell" or "per capita", before and behind every golden question that gets a figure. Not one of them may still get it.
- `tests/fixtures/whole.ts` asks the whole assistant and compares the reply with a line such as `crude in May 2026 => answer: {crude 2026-05}`. The figure in braces is worked out from `data/`. `~` stands before words anywhere in the reply, and `!` before words that must not be there. `known.test.ts`, `worked-fees.test.ts`, `calendar.test.ts`, `times.test.ts`, `wordings.test.ts`, `messages.test.ts` and `everyday.test.ts` use it.
- `tests/golden/traps.json` has questions that look like another one. Add to it when you find one that gets a figure for something else.

## Time and size

Measured with Node 22 on the build machine while other programs kept it busy, for the 894 golden questions and for 45 hostile texts of 420 characters, the longest the worker accepts. Preparing is the best and the median of 20 runs in one process, in processor time. For the questions, each time is the best of five.

| Data                  | Preparing   | Golden questions, median | Slowest 5% from | Slowest | Hostile, median | Hostile, slowest |
| --------------------- | ----------- | ------------------------ | --------------- | ------- | --------------- | ---------------- |
| Today's records       | 21 to 37 ms | 2.1 ms                   | 4.4 ms          | 14 ms   | 9 ms            | 13 ms            |
| The large made-up set | 9 to 20 ms  | 1.4 ms                   | 2.7 ms          | 12 ms   | 5 ms            | 41 ms            |

The aim is 5 ms for every question after the first. 25 of the 894 take longer. Some get a question back, and every option it offers is asked before it is shown. Others have two questions in one, and each is read on its own. The rest search the texts. At most six more questions and three ways to cut a message in two are tried, so that a long message cannot take long. Every intent gives its score for every question, so a new one costs a little everywhere.

In a new process, preparing today's records takes 28 to 40 ms on the clock, and the aim is 40 ms. It happens once, when the worker starts, so no page and no question waits for it. The first question then takes 70 to 80 ms, the next ones 5 to 20 ms. The first one has to compile the patterns of `topics/` and `periods/`, about 20 ms each, and to load the way numbers are written, 14 ms. So a pattern costs most when it runs for the first time. So `mayMatch()` in `lexicon/anchors.ts` looks first for the words that a pattern cannot do without, and only about half of the patterns are compiled for one question. Put a cheap test before a large pattern. The first question that needs a written text takes about 70 ms, because every text is read then. A question about a figure does not need one. The first refusal prepares the texts for [its list of pages](#pages-with-the-words-of-the-question) and takes about 60 ms, once.

The tests in `tests/limits/` stop at 50 ms for preparing the made-up set, at 100 ms for preparing today's records together with a first question, at 5 ms for four ordinary questions, and at 50 ms for a hostile one.

**The code is much larger than it was meant to be.** The aim was 300 KB. It has 675 KB in the form of the worker, and 274 KB when compressed. The 35 folders of the modules have 2 to 42 KB each, 420 KB together, and what they share has 255 KB. The whole worker may have 5 MiB, so this breaks nothing, and the times above include it.

The production worker and assistant size check both minify function names. Keep the private source map for debugging minified stack traces. Removing the runtime wrappers for names makes room for interpretation and export features within the original byte limit.

`size.test.ts` stops a little above what is reached: 680 KB for the whole, 21 KB for the folder of a module, and 43 KB for `intents/known/`, which has the tables of questions and grows by about 350 bytes with each row. So a new module needs a new limit, and that should be a decision. The test also stops at any import from outside `src/assistant/` and `src/shared/`. `lexicon/rewordings.ts` and `intents/known/table.ts` are the largest single files, with 26 and 23 KB. Two things cost space without being seen: the same step written out in several files, and an ordinary word in `common-words.txt` that comes close to no name in the data.

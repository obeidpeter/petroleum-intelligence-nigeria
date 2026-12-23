# Looking after the site

What a maintainer does, when, and how long it takes. The site is only right while somebody does this. [operations.md](operations.md) explains the commands, and [refresh.md](refresh.md) how to load a file.

The times are estimates for one person who has done it before. They have not been measured. Correct them here once you know better.

## Every week

| What                                                                                                                             | Command                | Time             |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------- |
| Read the issue with the label `weekly-look`. Check that the date at the top is from this week                                    | none, or `npm run due` | 2 minutes        |
| Do the first tasks on its list                                                                                                   | the text names it      | 10 to 30 minutes |
| Look at five or ten of the texts, fee tables, map records and sources that are on the list. That spreads the work of half a year | `npm run due`          | 15 to 30 minutes |

## Every month

| What                                                                                                            | Command                                                         | Time                    |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------- |
| Load the new files. Download those of NUPRC and NCDMB in a browser, because these sites ask scripts to stay out | `npm run ingest -- <extractor> ...`, as `npm run due` prints it | 20 to 40 minutes a file |
| Write an entry in `data/changes/`, and correct each topic in `data/topics/` that is now wrong                   | `npm run validate`                                              | 10 minutes              |
| Check everything, read the diff, publish                                                                        | `npm run check`                                                 | 20 minutes              |
| Check the published copy                                                                                        | `npm run smoke -- https://site.example`                         | 5 minutes               |
| Record the state of the links                                                                                   | `npm run check:links -- --write`                                | 15 minutes              |
| Look at the update of the packages and at the security notices of the project on GitHub                         | `npm outdated`, `npm audit`                                     | 15 minutes              |

## Twice a year

January and July suit well: the reports of the last half year are out then.

| What                                                                                                                                                                | Command                             | Time                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------- |
| Compare every route, guide section, event and fee table on the list with its sources. Fees change with a new schedule, so open the schedule itself                  | `npm run due -- --json`             | 5 minutes each      |
| Open every source on the list, the most used ones first. Compare its title, period, gaps and terms. Read the terms page again, because it decides what may be shown | `npm run due -- --json`             | 2 to 5 minutes each |
| Review the map records. Set `lastVerified` and `reviewBy`                                                                                                           | `npm run due`                       | 5 minutes each      |
| Open the links that no script may open: those of the sites that ask automated tools to stay out                                                                     | `npm run check:links`               | 1 minute each       |
| Read the robots.txt and the terms of the publishers whose files a script loads. Add a place to `keepOut` when a site has closed it                                  | see `scripts/check-links.config.ts` | 30 minutes          |
| Read this page and [operations.md](operations.md), and correct what is no longer true                                                                               | none                                | 20 minutes          |

When the records were all checked in the same week, they all come due in the same week. Starting early and taking a few each week avoids that.

## Before a legal deadline

People may plan by the calendar of the site, so a wrong day does harm. Look at it a month before a day on which many duties fall. At the time of writing these are the ends of February, March, May and December. During a licensing round, look every week.

| What                                                                                                                                                   | Command                                 | Time            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | --------------- |
| List what the calendar will need by then                                                                                                               | `npm run due -- --today 2027-03-31`     | 2 minutes       |
| Open the law or the notice that each event names in `cites`. Compare the day, who has to act, and whether the day itself is still in time (`deadline`) | none; the files are in `data/calendar/` | 10 minutes each |
| Look for a notice of the regulator that moves the day. Correct the record, or set `reviewedOn`                                                         | none                                    | 10 minutes each |
| Check the fees and the routes that go with it                                                                                                          | none; `data/fees/` and `data/routes/`   | 10 minutes each |
| Check and publish at least a week before the day                                                                                                       | `npm run check`                         | 20 minutes      |

Never change a day because somebody said so. It needs a source that a reader can open. When two sources differ, say so in the text and give both.

## When something is wrong

- **A wrong figure, fee or date is on the site.** Correct the record in `data/`, add an entry of the kind `correction` in `data/changes/`, run `npm run check` and publish. Do not wait for the weekly round.
- **A publisher asks for something to be taken down.** Do it first and discuss it afterwards. Take the figures out, and change the `terms` of the source. [data-terms.md](data-terms.md) lists what each publisher allows.
- **The published copy fails.** `npm run smoke -- https://site.example` shows what. Publish the last version that worked.

## Handing the site over

Allow half a day together, and a first month in which the former maintainer can be asked.

1. **Give access.** The new maintainer needs the right to write to the project on GitHub, the right to change its settings, and access to the account at the hosting platform and to the domain, if there is one. The project itself holds no passwords and needs none.
2. **Load one file together,** from the download to the published copy: `npm run due`, `npm run ingest`, `npm run check`, publish, `npm run smoke`. Nothing explains the work better.
3. **Read together:** the [README](../README.md), this page, [refresh.md](refresh.md) and [data-terms.md](data-terms.md). The rules on what may be loaded and shown matter more than the code.
4. **Move the notices.** GitHub sends the notice of a failed scheduled run to the person who last changed the schedule. So the new maintainer changes the minute in the `cron` line of `.github/workflows/weekly.yml`, for example from 23 to 27, and commits it. The new maintainer also watches the project on GitHub, to get a message when an issue is opened.
5. **Write down what only one person knows:** agreements with publishers, letters about reuse, questions that wait for an answer, and people who were promised something. Private matters do not belong in this public project.
6. **Check that it works.** The new maintainer starts the weekly look by hand (Actions, Weekly look, Run workflow) and finds the issue.
7. **Take the former access away,** at GitHub and at the hosting platform, and withdraw access tokens that are still valid.

**When nobody takes over,** say on the site from which day it is no longer looked after, publish that, and switch the weekly look off (Actions, Weekly look, Disable workflow). Figures with a date stay useful. A calendar of deadlines that nobody checks does not, so take it out.

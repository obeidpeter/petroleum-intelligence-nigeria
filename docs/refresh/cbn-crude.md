# Central Bank: Bonny Light price and crude oil production

Read [Refresh the figures](../refresh.md) first. This page has what is special about the Central Bank of Nigeria (CBN).

|              |                                                                                        |
| ------------ | -------------------------------------------------------------------------------------- |
| Fills        | `price-crude` from January 2006 and `crude-cbn` from January 2021                      |
| Page         | <https://www.cbn.gov.ng/rates/crudeoil.html>                                           |
| Monthly file | <https://www.cbn.gov.ng/api/GetAllCrudeOilPrices>, which the page reads its table from |
| Daily prices | <https://www.cbn.gov.ng/api/GetAllDailyCrude>, for a comparison only                   |
| When         | Once a month. On 23 December 2026 the newest month was October. The page gives no day  |
| Terms        | Copying is allowed with the name of the CBN. Changing or distorting the content is not |

Open both addresses in a browser and save them as JSON files. The monthly file always holds every month, so one file is enough. Load NUPRC's oil file first, because `data/series/crude.json` tests the production.

```sh
npm run ingest -- cbn-crude ~/Downloads/monthly.json ~/Downloads/daily.json data/series/crude.json --url https://www.cbn.gov.ng/api/GetAllCrudeOilPrices --retrieved 2027-01-25
```

Give `--url` once. The daily file and the series get no release record, because no figure comes from them. The command works without either of them, but then nothing tests the new price or the new production, and the list of checks is shorter.

Load [the comparison with JODI](jodi-oil.md) afterwards.

## What to know about the figures

- **Each price needs 15 daily prices to be tested.** The command stops when the daily file has fewer for a month, such as when it was saved before the newest month was complete. Seven older months have too few in the file of the bank, and the extractor lists them in `fewDailyPrices`. If the bank leaves out more days, add the month there and to the `method` of `price-crude`.
- **A doubtful price is never corrected.** The terms do not allow it. When the monthly price is more than US$2 from the average of the daily prices, the check fails and names the month. Look at the daily prices. If one of them is wrong, add the month to `disagreements` in the extractor with that reason. If the monthly price is wrong, add it as `doubtful`, and the command writes the note with the average. In both cases correct the number of doubtful months in `data/series/price-crude.json`, in the source and in `data/guide/methods-crude-price.json`.
- **Exports are not loaded.** The column is production less 0.45 million barrels a day in every month, so it measures nothing. The extractor uses it for a check and leaves it out. If the check fails, the CBN has changed how it makes the column. Find out how before you change the check.
- **Production is not an independent figure.** It repeats the crude oil figure of NUPRC, rounded to two decimals. The check allows what rounding explains, and it needs a figure of NUPRC for the newest month. Before January 2021 it counts more than crude oil, and the file does not say so, so those months are left out.
- **The file names no units.** They are on the page: US dollars a barrel, and million barrels a day. The extractor stops at a figure that cannot be in these units, and at a zero.
- The `method` of both series names the months that were compared. Bring it up to date when you compare again.

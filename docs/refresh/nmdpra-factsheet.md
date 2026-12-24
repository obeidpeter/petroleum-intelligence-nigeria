# NMDPRA fact sheet

The Nigerian Midstream and Downstream Petroleum Regulatory Authority publishes one fact sheet a month, as a PDF. It has the national supply, stock and consumption of petrol, diesel, aviation fuel and cooking gas, the gas supply, and the crude oil that refineries receive. The page dates the issues of October 2025 to November 2026 up to 24 days after the end of their month. The day on which each was uploaded is later: 9 to 32 days after the end of the month, once 42 and once 73, and within 24 days for each of the last eight. The series have `lagDays` 24.

The general steps are in [refresh.md](../refresh.md). This page has what is special about this source.

## Load the next issue

1. Open <https://www.nmdpra.gov.ng/OilGasData> in a browser, find the fact sheet and download it. Copy the address of the PDF.
2. Load it together with the issue of the month before:

   ```sh
   npm run ingest -- nmdpra-factsheet ~/Downloads/november.pdf ~/Downloads/december.pdf \
     --url https://address.example/december.pdf --retrieved 2027-01-15
   ```

   The order of the files does not matter. The older issue is known by its content and needs no `--url`. It is needed because the gas use by sector is printed for the month of the issue only. Without it, the new gas use is compared with nothing, the figures of the month before stay provisional, and a unit test fails.

3. When several issues are new, load them one after the other, the oldest first. A run with two new issues would hide what changed between them.
4. A changed figure needs `--reason`. Look for the reason in the notes of the issue, under the charts and in "Methodology notes" near the end. Most changes come without one. Then write that, for example `--reason "The December 2026 issue changed it and gives no reason."`
5. Add the day on which the page lists the fact sheet to the release record as `publisherDate`. The PDF does not print it.

The output lists many months that are "no longer in the file". That is expected for this source. A chart has 13 months, and small parts of a bar have no figure. Stock and consumption of most fuels are printed for two months only, and the gas use by sector for one.

## What the extractor reads

- **The highlights**, for the month of the issue and the one before. September 2026 has them as cards, and later issues as a table with 20 rows.
- **The bar charts**, for the earlier months of receipts, petrol stock and petrol consumption, and for the gas supply since January. The figures are texts on the bars. The place of a text tells its month, and its height on the axis tells whether it is the total, the domestic part or the imports.
- **The gas use by sector**, for the month of the issue.
- **The pages of receipts, stock and consumption**, to compare them with the highlights. The stock of aviation fuel and cooking gas in the issue of September 2026 comes from there, too.

## What it compares

| Figures                                                       | Compared with                                                                      | Allowed                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| Receipts of petrol, diesel and cooking gas                    | The sum of domestic supply and imports                                             | 0.1                                      |
| Petrol, diesel and aviation fuel, and stock in the highlights | The charts and the other pages                                                     | 0.1                                      |
| Supply and consumption of cooking gas                         | The chart and the other pages                                                      | Nothing                                  |
| Gas supply                                                    | The chart, and the sum of its parts                                                | Nothing, and 0.011 for the rounded parts |
| Crude oil received by refineries                              | The chart of the whole month, divided by the days of the month                     | 0.001                                    |
| Gas to power, to commercial users and to industry             | The printed change in percent, worked out again with the issue of the month before | 0.7 percentage points                    |

The gas use by sector has nothing else to compare with. When the issue of the month before is not among the files, the output says "not compared", and these three figures have to be checked by eye. In September 2026 that was the case, because the issue before it is made of pictures. An error in the gas use that is smaller than the rounding of the percentage, about 0.004, is not found either.

The figures for cooking gas and gas supply were the same in all places in the three issues so far. If an issue prints two figures for one of them, find out which one it repeats before you change what is allowed.

The extractor stops when a heading, a unit, a row, a month or the axis of a chart is not as expected.

## Traps

- **Definitions.** In the issues for December 2025 to February 2026, "domestic supply" is the total, with imports included.
- **Stock.** The days of petrol stock for December 2025 and January 2026 leave out what one refinery held.
- **Aviation fuel.** The issue of September 2026 changed the definition of supply. It changed several months between November 2025 and May 2026, and its chart starts in September 2025, so the series starts there too. Never join older months to it.
- **Rounding.** Since November 2026 the parts of a bar are rounded so that they add up to the total. Some differ by 0.1 from the issue before.
- **Figures that change and change back.** Two months of cooking gas supply (October and November 2025) and one of petrol stock (February 2026) differ by 0.1 in the issue of September 2026 only. They are not marked as revised.
- **Print.** Some issues print each total twice in the same place, and the letters "fi" of a word as a separate text.

## What is left out

- Everything about a single refinery, gas plant or company, and the gas supplied to the plant that exports LNG. The terms allow national figures only.
- Prices and exchange rates, which NMDPRA takes from others.
- The consumption of cooking gas, because some issues count propane and others do not.

## The issues before September 2026

The eleven issues for October 2025 to August 2026 show most figures in pictures. They were read by eye and loaded once with `npm run import`, each figure with the release of the first issue that prints the figure in `data/`. Four times the highlights and a chart of the same issue differ, and later issues repeat the figure of the chart. That one is in `data/`, and its `revisionNote` gives both.

For the issues since September 2026 the command decides. The figure of a new month is provisional until the next issue confirms it, and then links to that one.

The extractor refuses the older files. The release records name each file, so a figure can be checked against it.

# Gas flaring seen by satellite (World Bank)

`world-bank-flaring` adds up the Nigerian flares in the yearly workbooks of the World Bank and fills the table `flaring-satellite`. [refresh.md](../refresh.md) explains the command.

## Which files

- **Use** the files of the [Global Gas Flaring Database](https://datacatalog.worldbank.org/search/dataset/0037743/global-gas-flaring-database) in the data catalogue. Its licence is CC BY 4.0. The years 2020 and 2021 are loaded.
- **Do not use** the newer files on the [flaring page](https://www.worldbank.org/en/programs/gasflaringreduction/global-flaring-data) of the World Bank, which go up to 2025. The terms found there do not allow derived works. The flare tracker of NOSDRA is linked only, too.

## Load it

Give all the years together, because the table is replaced as a whole. A file that was loaded before needs no address.

```sh
npm run ingest -- world-bank-flaring 2020.xlsx 2021.xlsx --url <address of the new file> --retrieved 2027-01-15
```

Each row of the table names the release of its own file, and each file gets a release record.

The files for 2017 to 2019 have not been opened. The extractor knows the sheets and headings of 2020 and 2021, and stops at others. Look at an older file first, and then add its layout to `layouts` with a test.

## What it checks

- The name and the code of the country give the same volume.
- The flares of 2020 add up to the volume and the number that the file prints for Nigeria. The file for 2021 prints no totals.
- The files for 2020 and 2021 give the volume and the number of flares that were added up by hand (`reviewed` in the extractor). If the World Bank replaces one of them, find out what changed and correct the numbers there.
- A file for another year that prints no totals is compared with the year before: the volume and the number of flares may differ by 25%. Add its figures to `reviewed` once a second person or script has confirmed them.
- Every flare has a known type, a volume and a place in Nigeria or its waters, and none is listed twice.
- There is no gap between the years.

## The comparison with NUPRC

The notes of the table compare 2021 with the regulator's figure: 252,579 MMSCF, the sum of the twelve months of the series `gas-flared`. One million standard cubic feet is 28,316.85 cubic metres. A test fails when the sum of the series is no longer the figure in the note.

// What words of time mean. The list was written before the tagger. Each line is a question and what it says
// about time, for a visitor on 23 December 2026:
//
//   oil in [June 2026] = 2026-06             the words in brackets are one span
//   [June] oil production [+2025] = 2025-06  "+" goes on with the span before it
//   oil in [2025] and [2026] = 2025, 2026    one meaning for each span, in order
//   may I see oil =                          nothing here is about time
//
// The meanings:
//
//   2026-06             one month
//   2026-04..2026-06    every month of a span; first..2026-06 and 2026-06..latest are open
//   2026                the same as 2026-01..2026-12
//   latest              the latest published month
//   latest-1            the month before that one; latest-12 is a year before it
//   last 3              the last three published months
//   all                 every published month
//   unread              time that cannot be read, or that could mean two things
//   part, part 2026-06  a day, a week or another part of a month. The site has months only
export const phrases = {
  'One month, in every usual spelling': `
    oil in [November 2026] = 2026-11
    oil in [November 2026], barrels a day = 2026-11
    2026 barrels a day in [November] = 2026-11
    oil in [november 2026] = 2026-11
    oil in [NOV 2026] = 2026-11
    oil in [Nov. 2026] = 2026-11
    oil in [Nov, 2026] = 2026-11
    oil in [Nov-2026] = 2026-11
    oil in [Nov/2026] = 2026-11
    oil in [Nov-26] = 2026-11
    oil in [Nov '26] = 2026-11
    oil in [Nov'26] = 2026-11
    oil [nov2026] = 2026-11
    oil in [Sept 2025] = 2025-09
    oil in [Sept. 2025] = 2025-09
    oil in [11/2026] = 2026-11
    oil in [11-2026] = 2026-11
    oil in [04/2026] = 2026-04
    oil in [4/2026] = 2026-04
    oil in [2026-04] = 2026-04
    oil in [2026/04] = 2026-04
    oil in [2026 November] = 2026-11
    oil in [2026, November] = 2026-11
    oil in [November of 2026] = 2026-11
    oil in [November in the year 2026] = 2026-11
    oil in the [month of November 2026] = 2026-11
    oil in the [month of November, 2026] = 2026-11
    oil for [November month 2026] = 2026-11
    [novmber 2026] oil = 2026-11
    oil in [Agust 2026] = 2026-08
    oil in [Marhc 2026] = 2026-03
    oil in [June 2019] = 2019-06
    oil in [March 2027] = 2027-03
    what of [May 2026]? = 2026-05
    oil [04/2026] and [05/2026] = 2026-04, 2026-05
  `,

  'A month without a year is the last one that is over': `
    oil in [November] = 2026-11
    oil in [January] = 2026-01
    oil in [December] = 2025-12
    [June] oil = 2026-06
    oil [june] = 2026-06
    oil in the [month of June] = 2026-06
    oil for [June month] = 2026-06
    [June's] oil production = 2026-06
    the [August] gas figure = 2026-08
    and in [June]? = 2026-06
    oil in [last November] = 2026-11
    oil in [last December] = 2025-12
    oil in [this November] = 2026-11
    oil in [this December] = 2026-12
    oil in [next January] = 2027-01
    oil in [next December] = 2027-12
    oil [this June] and [last June] = 2026-06, 2025-06
    oil in [June 2026] and [last June] = 2026-06, 2025-06
  `,

  'Asked whether it is published, the running month counts as well': `
    is the [December] oil figure still unpublished? = 2026-12
    is the oil figure for [December] out yet? = 2026-12
    has the [November] oil figure been published yet? = 2026-11
    is the oil figure for [January] out yet? = 2026-01
  `,

  'The year stands somewhere else': `
    oil in [June last year] = 2025-06
    oil in [June, last year] = 2025-06
    oil in [last year June] = 2025-06
    oil in [June of last year] = 2025-06
    oil in [June this year] = 2026-06
    oil in [this year June] = 2026-06
    oil in [June two years ago] = 2024-06
    oil in [November the year before last] = 2024-11
    [June] oil production [+2025] = 2025-06
    [June] oil production in [+2025] = 2025-06
    In [2025], what was oil production in [+June]? = 2025-06
    [2025] oil production for [+June] = 2025-06
    [last year] what was oil production in [+June]? = 2025-06
    oil production in [June] for the [+year 2025] = 2025-06
    In [2025], what was gas production in [+June] and [July]? = 2025-06, 2025-07
    oil in [June] and [July 2025] = 2025-06, 2025-07
    oil in [June], [July] and [August 2025] = 2025-06, 2025-07, 2025-08
    oil in [June] and [July last year] = 2025-06, 2025-07
    was oil in [2025] higher in [+June] than in [July]? = 2025-06, 2025-07
    crude oil in [May] and gas production in [July 2025] = 2025-05, 2025-07
    was gas in [May] higher than in [February 2025]? = 2025-05, 2025-02
    gas in [August 2025] compared to [January] = 2025-08, 2025-01
    oil for [jan] [feb] [mar] [apr 2025] = 2025-01, 2025-02, 2025-03, 2025-04
    oil in [June 2025]. And in [July]? = 2025-06, 2025-07
    crude oil in [May 2025] and gas production in [July 2026] = 2025-05, 2026-07
  `,

  'A year that belongs to nothing else, or to several': `
    oil in [June 2025] and [2026] = 2025-06, 2026-06
    oil in [June 2024], [2025] and [2026] = 2024-06, 2025-06, 2026-06
    oil in [June 2026] versus [2025] = 2026-06, 2025-06
    oil in [June 2026] compared with [last year] = 2026-06, 2025-06
    was oil in [June] higher than [last year]? = 2026-06, 2025-06
    oil in [June this year] and [last year] = 2026-06, 2025-06
    oil in [Q1 2025] and [2026] = 2025-01..2025-03, 2026-01..2026-03
    oil in the [first half of 2025] versus [2026] = 2025-01..2025-06, 2026-01..2026-06
    oil [from January to March 2025] and [2026] = 2025-01..2025-03, 2026-01..2026-03
    compare [June 2026] with the average of [2025] for oil = 2026-06, 2025
    compare [June 2026] with the [whole of 2025] = 2026-06, 2025
    compare oil in [2025] with [June 2026] = 2025, 2026-06
    how does [2025] compare with [June] for oil = 2025, 2026-06
    [June] oil production in [+2025] and [2026] = 2025-06, 2026-06
    compare [2025] and [2026] for oil in [+June] = unread, 2026-06
    how did [June] oil in [+2025] compare with [June 2026]? = 2025-06, 2026-06
    [2025] and [June 2026] oil = 2025, 2026-06
    what was oil in [2025]? And gas in [June]? = 2025, 2026-06
    oil in [June 2026] and in [2025] = 2026-06, 2025
    oil in [June 2025] and [July 2025] and [2026] = 2025-06, 2025-07, unread
  `,

  'Months without a year belong together': `
    oil in [January], [June] and [November] = 2026-01, 2026-06, 2026-11
    was oil in [June] higher than in [May]? = 2026-06, 2026-05
    [march] oil production up or down versus [feb]? = 2026-03, 2026-02
    oil in [November], [December] and [January] = 2025-11, 2025-12, 2026-01
    oil in [December] and [January] = 2025-12, 2026-01
    oil in [January] compared with [December] = 2026-01, 2025-12
    oil in [January] and [December] = 2025-01, 2025-12
    oil in [June] and [December] = 2025-06, 2025-12
    oil in [October], [November] and [December] = 2025-10, 2025-11, 2025-12
    oil in [December] and [January 2026] = 2025-12, 2026-01
    oil in [November], [December] and [January 2026] = 2025-11, 2025-12, 2026-01
    oil in [December 2025] and [January] = 2025-12, 2026-01
    oil in [November] and [October 2026] = 2026-11, 2026-10
    oil in the [first] and [third quarter] = 2026-01..2026-03, 2026-07..2026-09
    oil in [Q4] and [Q1] = 2025-10..2025-12, 2026-01..2026-03
    oil in [H1] and [H2] = 2025-01..2025-06, 2025-07..2025-12
  `,

  'Counted from today': `
    oil [last month] = 2026-11
    [last month's] oil production = 2026-11
    oil in the [last month] = 2026-11
    oil in the [past month] = 2026-11
    oil in the [previous month] = 2026-11
    oil [this month] = 2026-12
    oil in the [current month] = 2026-12
    oil [next month] = 2027-01
    oil in the [month before last] = 2026-10
    oil [last last month] = 2026-10
    oil [two months ago] = 2026-10
    oil [2 months ago] = 2026-10
    oil production [two months ago] = 2026-10
    crude oil production [3 months ago] = 2026-09
    oil production some months [ago] = unread
    oil production months [ago] = unread
    oil [2 mths ago] = 2026-10
    oil [a month ago] = 2026-11
    oil [one month ago] = 2026-11
    oil [six months ago] = 2026-06
    oil [twelve months ago] = 2025-12
    oil [two months back] = 2026-10
    oil [a year ago] = 2025-12
    oil [this time last year] = 2025-12
    oil [last month, November] = 2026-11
    oil [last month (November 2026]) = 2026-11
    oil for [last month] wey pass = 2026-11
  `,

  'The latest month': `
    [latest] oil = latest
    [current] oil = latest
    [currently], how much oil = latest
    oil [now] = latest
    oil [right now] = latest
    [most recent] oil figure = latest
    the [newest] oil figure = latest
    oil in the [latest month] = latest
    the [latest available] oil figure = latest
    oil for the [latest available month] = latest
    oil for the [most recent month] = latest
    the [last published] oil figure = latest
    oil in the [last reported month] = latest
    the [last figure] for oil = latest
    oil [at present] = latest
    oil [at the moment] = latest
    oil as of [now] = latest
    oil as at [now] = latest
    oil as of [today] = part
    oil [nowadays] = latest
    the [most up to date] oil figure = latest
    the [up-to-date] oil figure = latest
    [recent] oil production = latest
    how much oil does Nigeria [presently] produce = latest
  `,

  Quarters: `
    oil in [Q2 2026] = 2026-04..2026-06 "Q2 2026"
    oil [2026 Q2] = 2026-04..2026-06 "Q2 2026"
    oil [2026Q2] = 2026-04..2026-06 "Q2 2026"
    oil [2026-Q2] = 2026-04..2026-06 "Q2 2026"
    oil [Q2-2026] = 2026-04..2026-06 "Q2 2026"
    oil [Q2/2026] = 2026-04..2026-06 "Q2 2026"
    oil [Q2'26] = 2026-04..2026-06 "Q2 2026"
    oil [2Q26] = 2026-04..2026-06 "Q2 2026"
    oil [2Q 2026] = 2026-04..2026-06 "Q2 2026"
    oil [Q 2 2026] = 2026-04..2026-06 "Q2 2026"
    oil [Q2 of 2026] = 2026-04..2026-06 "Q2 2026"
    oil in the [second quarter of 2026] = 2026-04..2026-06 "Q2 2026"
    oil in the [2nd quarter 2026] = 2026-04..2026-06 "Q2 2026"
    oil in the [2nd qtr of 2026] = 2026-04..2026-06 "Q2 2026"
    oil in [2026's second quarter] = 2026-04..2026-06 "Q2 2026"
    oil in [quarter 2 2026] = 2026-04..2026-06 "Q2 2026"
    oil in [quarter two of 2026] = 2026-04..2026-06 "Q2 2026"
    oil in the [last quarter of 2025] = 2025-10..2025-12 "Q4 2025"
    oil in the [final quarter of 2025] = 2025-10..2025-12 "Q4 2025"
    oil in the [third quarter] = 2026-07..2026-09 "Q3 2026"
    oil in [Q3] = 2026-07..2026-09 "Q3 2026"
    oil in [Q4] = 2025-10..2025-12 "Q4 2025"
    oil in [Q4 2026] = 2026-10..2026-12 "Q4 2026"
    oil in [Q3 last year] = 2025-07..2025-09 "Q3 2025"
    oil in the [third quarter of last year] = 2025-07..2025-09 "Q3 2025"
    oil in [last year's third quarter] = 2025-07..2025-09 "Q3 2025"
    oil in [Q3 of the year 2025] = 2025-07..2025-09 "Q3 2025"
    oil [last quarter] = 2026-07..2026-09 "Q3 2026"
    oil in the [previous quarter] = 2026-07..2026-09 "Q3 2026"
    oil [this quarter] = 2026-10..2026-12 "Q4 2026"
    oil in the [current quarter] = 2026-10..2026-12 "Q4 2026"
    oil [next quarter] = 2027-01..2027-03 "Q1 2027"
    oil in the [quarter before last] = 2026-04..2026-06 "Q2 2026"
    oil [two quarters ago] = 2026-04..2026-06 "Q2 2026"
    oil in the [last two quarters] = 2026-04..2026-09
    oil in the [first two quarters of 2026] = 2026-01..2026-06
    which of [Q1], [Q2] and [Q3 2026] had the most oil = 2026-01..2026-03, 2026-04..2026-06, 2026-07..2026-09
    oil in the [first] and [second quarters of 2025] = 2025-01..2025-03, 2025-04..2025-06
  `,

  'Halves, and the first or last months of a year': `
    oil in the [first half of 2026] = 2026-01..2026-06 "H1 2026"
    oil in the [1st half of 2026] = 2026-01..2026-06 "H1 2026"
    oil in [H1 2026] = 2026-01..2026-06 "H1 2026"
    oil in [1H26] = 2026-01..2026-06 "H1 2026"
    oil in [2026 H1] = 2026-01..2026-06 "H1 2026"
    oil in [2026 first half] = 2026-01..2026-06 "H1 2026"
    oil in the [first half year 2026] = 2026-01..2026-06 "H1 2026"
    oil in the [second half of 2026] = 2026-07..2026-12 "H2 2026"
    oil in the [second half of last year] = 2025-07..2025-12 "H2 2025"
    oil in the [last half of 2025] = 2025-07..2025-12 "H2 2025"
    oil in the [first half] = 2026-01..2026-06 "H1 2026"
    oil in the [second half] = 2025-07..2025-12 "H2 2025"
    oil in the [first half of the year] = 2026-01..2026-06 "H1 2026"
    oil in the [first three months of 2026] = 2026-01..2026-03
    oil in the [first 5 months of this year] = 2026-01..2026-05
    oil in the [first six months] = 2026-01..2026-06
    oil in the [last three months of 2025] = 2025-10..2025-12
    oil in the [last 2 months of last year] = 2025-11..2025-12
    oil in the [first month of 2026] = 2026-01
    oil in the [last month of 2025] = 2025-12
    oil in the [third month of 2026] = 2026-03
  `,

  Years: `
    oil in [2025] = 2025
    [2025] oil = 2025
    [2025's] oil production = 2025
    oil in the [year 2025] = 2025
    oil in the [whole of 2025] = 2025
    oil for the [whole year 2025] = 2025
    oil for the [full year 2025] = 2025
    oil for [all of 2025] = 2025
    oil in [calendar year 2025] = 2025
    oil in [FY2025] = 2025
    oil in [FY 2025] = 2025
    oil [throughout 2025] = 2025
    oil [all through 2025] = 2025
    oil [right through 2025] = 2025
    oil [through the whole of 2025] = 2025
    oil [through Q3 2025] = 2025-07..2025-09
    oil [2024 through 2025] = 2024-01..2025-12
    oil [through June 2026] = first..2026-06
    oil in [2025], the [+second half of the year] = 2025-07..2025-12
    oil in [2025] for the [+first three months of that year] = 2025-01..2025-03
    oil in [2024] and imports in the [first half of the same year] = 2024, 2024-01..2024-06
    oil in the [first quarter of the year] = 2026-01..2026-03
    oil in the [second quarter of that year] = unread
    oil in the [12 months to June 2026] = 2025-07..2026-06
    oil in the [year ended March 2026] = 2025-04..2026-03
    oil for the [six months ending December] = 2025-07..2025-12
    oil [during 2025] = 2025
    oil in '[25] = 2025
    oil [this year] = 2026
    oil in the [current year] = 2026
    oil for the [year] = 2026
    oil [this year 2026] = 2026
    oil [last year] = 2025
    [last year's] oil production = 2025
    oil in the [previous year] = 2025
    oil [next year] = 2027
    oil in the [year before last] = 2024
    oil [last last year] = 2024
    oil in [2025] and [2026] = 2025, 2026
    compare oil [this year] with [last year] = 2026, 2025
    oil in [1998] = 1998
    oil in [June 1998] = 1998-06
    oil in [1949] = unread
    oil in [January 2000] = 2000-01
    oil in the [1990s] = unread
    oil in the [last decade] = unread
  `,

  'So far': `
    oil [so far this year] = 2026-01..2026-11 "2026 so far"
    oil [this year so far] = 2026-01..2026-11 "2026 so far"
    oil [this year] and gas [+this year] = 2026
    oil in [2026 so far] = 2026-01..2026-11 "2026 so far"
    oil [so far in 2026] = 2026-01..2026-11 "2026 so far"
    [So far], how much oil [+this year]? = 2026-01..2026-11 "2026 so far"
    oil [year to date] = 2026-01..2026-11 "2026 so far"
    oil [year-to-date] = 2026-01..2026-11 "2026 so far"
    oil [YTD] = 2026-01..2026-11 "2026 so far"
    oil [YTD 2026] = 2026-01..2026-11 "2026 so far"
    oil [2026 YTD] = 2026-01..2026-11 "2026 so far"
    oil [2026 to date] = 2026-01..2026-11 "2026 so far"
    oil [2026 till date] = 2026-01..2026-11 "2026 so far"
    oil [this year till now] = 2026-01..2026-11 "2026 so far"
    oil [2025 to date] = 2025-01..latest
    average oil [from 2024 till now] = 2024-01..latest
    oil [since 2025 to date] = 2025-01..latest
    the highest oil [so far] = all
    oil [to date] = all
    oil [till date] = all
    oil [up till now] = all
  `,

  Ever: `
    the highest oil [ever] = all
    the highest oil [on record] = all
    [all-time] oil production = all
    the most oil of [all time] = all
    the lowest oil [in history] = all
    the lowest oil in Nigeria's [history] = all
    [historical] oil production = all
    oil production [history] = all
    oil [over time] = all
    oil [over the years] = all
    oil [since records began] = all
    oil for the [whole period] = all
    oil for the [entire period] = all
  `,

  'The last few months': `
    oil in the [last three months] = last 3
    oil production [last three months] = last 3
    oil in the [last 3 months] = last 3
    oil in the [last 3months] = last 3
    oil in the [past 3 months] = last 3
    oil in the [previous three months] = last 3
    oil in the [latest three months] = last 3
    oil in the [most recent three months] = last 3
    the [last three months]' oil = last 3
    oil in the [last couple of months] = last 2
    oil in the [last twelve months] = last 12
    oil in the [past year] = last 12
    oil [over the last year] = last 12
    oil in the [last two years] = last 24
    oil in the [past 5 years] = last 60
    oil in the [last few months] = unread
    oil in [recent months] = unread
    oil in the [last half] year = unread
    oil in the [next three months] = 2027-01..2027-03
    oil in the [three months to August 2026] = 2026-06..2026-08
    oil in the [last three months to August 2026] = 2026-06..2026-08
    oil in the [three months ending August 2026] = 2026-06..2026-08
    oil in the [year ended December 2025] = 2025
    oil in the [quarter ended June 2026] = unread
  `,

  'From one month to another': `
    oil [from January to March 2026] = 2026-01..2026-03
    oil [January to March 2026] = 2026-01..2026-03
    oil [Jan-Mar 2026] = 2026-01..2026-03
    oil [Jan - Mar 2026] = 2026-01..2026-03
    oil [Jan – Mar 2026] = 2026-01..2026-03
    oil [Jan.-Mar. 2026] = 2026-01..2026-03
    oil [January through March 2026] = 2026-01..2026-03
    oil [from January till March 2026] = 2026-01..2026-03
    oil [from January until March] = 2026-01..2026-03
    oil [from January up to March] = 2026-01..2026-03
    oil [from January reach March] = 2026-01..2026-03
    oil [between January and March 2026] = 2026-01..2026-03
    oil [btw Jan and Mar 2026] = 2026-01..2026-03
    oil [between the months of January and March] = 2026-01..2026-03
    oil [between march and may 2026] = 2026-03..2026-05
    oil [between march and may] = 2026-03..2026-05
    oil [from the month of January to the month of March] = 2026-01..2026-03
    oil for the period [January to March 2026] = 2026-01..2026-03
    oil [01/2026 - 03/2026] = 2026-01..2026-03
    oil [2026-01 to 2026-03] = 2026-01..2026-03
    oil [from Agust to October] = 2026-08..2026-10
    oil [April - May] = 2026-04..2026-05
    oil [May to July] = 2026-05..2026-07
    oil [from March to May] = 2026-03..2026-05
    oil [from October 2025 to February 2026] = 2025-10..2026-02
    oil [from October to February 2026] = 2025-10..2026-02
    oil [from October 2025 to February] = 2025-10..2026-02
    oil [from October to February] = 2025-10..2026-02
    oil [from October to December] = 2025-10..2025-12
    oil [from March 2025 to June] = 2025-03..2025-06
    oil [from January to last month] = 2026-01..2026-11
    [From January to June], what was the oil production in [+2025]? = 2025-01..2025-06
    In [2025], what was the average oil production [+from January to June]? = 2025-01..2025-06
    oil [from June 2026 to January 2026] = unread
    oil [from June to 15 July] = part 2026-07
  `,

  'From one longer time to another': `
    oil [from 2024 to 2026] = 2024-01..2026-12
    oil [2024-2026] = 2024-01..2026-12
    oil [2024/2025] = unread
    oil [between 2024 and 2025] = 2024-01..2025-12
    oil [from last year to this year] = 2025-01..2026-12
    oil [Q1 to Q3 2026] = 2026-01..2026-09
    oil [Q1-Q3 2026] = 2026-01..2026-09
    oil [between the first and second quarter of 2026] = 2026-01..2026-06
    oil [from Q4 to Q1 2026] = 2025-10..2026-03
    oil [from 2024 to March 2026] = 2024-01..2026-03
    oil [2024-25] = unread
    oil [2024/25] = unread
    oil [from 1998 to 2005] = 1998-01..2005-12
  `,

  'Open at one end': `
    oil [since June] = 2026-06..latest
    oil [since June 2025] = 2025-06..latest
    oil [since December] = 2025-12..latest
    oil [since 2021] = 2021-01..latest
    oil [since last year] = 2025-01..latest
    oil [since the beginning of 2026] = 2026-01..latest
    oil [since the start of the year] = 2026-01..latest
    oil [since Q3 2025] = 2025-07..latest
    oil [since June till now] = 2026-06..latest
    oil [from June 2026 until now] = 2026-06..latest
    oil [from June till date] = 2026-06..latest
    oil [from June to the latest month] = 2026-06..latest
    oil [June 2026 to date] = 2026-06..latest
    oil [from June 2026 onwards] = 2026-06..latest
    oil [from June 2026] = 2026-06..latest
    oil [starting from June 2026] = 2026-06..latest
    oil [between June and now] = 2026-06..latest
    the oil figures from [June 2026] = 2026-06
    oil [after June 2026] = 2026-07..latest
    oil [after 2024] = 2025-01..latest
    oil [until June 2026] = first..2026-06
    oil [up to June 2026] = first..2026-06
    oil [up until June 2026] = first..2026-06
    oil [till the end of June 2026] = first..2026-06
    oil [until the end of 2025] = first..2025-12
    oil [before June 2026] = first..2026-05
    oil [prior to June 2026] = first..2026-05
    oil [before 2025] = first..2024-12
    oil in [2026] [+after June] = unread
    oil in [2026] [+before June] = unread
    oil in [2025] [+since June] = unread
    oil by the [end of 2026] = unread
    oil [since then] = unread
    oil [since] the war = unread
  `,

  'Counted from another month in the question': `
    oil in [June 2026] and the [same month last year] = 2026-06, 2025-06
    oil in [June 2025] and the [same month last year] = 2025-06, 2024-06
    oil in [June 2026] and the [same month in 2024] = 2026-06, 2024-06
    oil in [June 2026] and the [same month of the previous year] = 2026-06, 2025-06
    oil in [June 2026] versus [same period last year] = 2026-06, 2025-06
    oil in [June 2026] against the [corresponding month of 2025] = 2026-06, 2025-06
    oil in [Q1 2026] and the [same period last year] = 2026-01..2026-03, 2025-01..2025-03
    oil in the [first half of 2026] compared with the [same period of 2025] = 2026-01..2026-06, 2025-01..2025-06
    oil [from January to May] versus the [same period last year] = 2026-01..2026-05, 2025-01..2025-05
    [latest] oil against the [same month last year] = latest, latest-12
    compare [June] oil against [May] = 2026-06, 2026-05
    compare oil in [June 2026] with [May 2025] = 2026-06, 2025-05
    oil in [June 2026] and the [month before] = 2026-06, 2026-05
    oil in [June 2026] and the [previous month] = 2026-06, 2026-05
    oil in [June 2026] and the [month after] = 2026-06, 2026-07
    oil in [June 2026] and the [following month] = 2026-06, 2026-07
    oil in [June 2026] and [a month earlier] = 2026-06, 2026-05
    oil in [June 2026] and [two months later] = 2026-06, 2026-08
    oil in [June 2026] and [a year earlier] = 2026-06, 2025-06
    oil in [June 2026] compared with [a year ago] = 2026-06, 2025-06
    oil in [June 2026] and the [year before] = 2026-06, 2025-06
    oil in [2025] and the [year before] = 2025, 2024
    oil in [2025] and the [previous year] = 2025, 2024
    oil in [Q2 2026] and the [previous quarter] = 2026-04..2026-06, 2026-01..2026-03
    oil in [June 2026] and the [previous three months] = 2026-06, 2026-03..2026-05
    [latest] oil versus the [previous month] = latest, latest-1
    [latest] oil and the [month before] = latest, latest-1
    is oil up from the [month before]? = latest-1
    compare [June] with the [month before] for crude oil = 2026-06, 2026-05
    how does [last month] compare with [a year earlier] in gas production = 2026-11, 2025-11
    oil production [month before June 2026] = unread
    is oil higher than [a year ago]? = latest-12
    is oil higher than in the [same month last year]? = latest-12
    oil in the [month before June 2026] = unread
    oil in the [month after June 2026] = unread
    oil [two months before June 2026] = unread
    oil in the [three months before June 2026] = unread
    oil in the [two months after June 2026] = unread
    oil in the [same month last year] = unread
    oil in the [month before] = unread
    oil in [June 2026] and the [previous quarter] = 2026-06, unread
    the [last three months] of oil versus the [same period last year] = last 3, unread
  `,

  'Words that go back to a time already named': `
    oil for [Q1 2026] and [Q2 2026], and the change [+between the two quarters] = 2026-01..2026-03, 2026-04..2026-06
    oil [from September to October 2026], and gas [+over the same two months] = 2026-09..2026-10
    oil in [June 2026] and gas in the [+same month] = 2026-06
    oil in [2025] and gas in the [+same period] = 2025
    lowest oil month [from May to July 2026] and the average for [+those months] = 2026-05..2026-07
    oil in [June] and [July]: which of [+these two months] was higher = 2026-06, 2026-07
    oil in [June] and [July] [over the same three months] = 2026-06, 2026-07, unread
    oil [over the same period] = unread
    how long is it for those months =
  `,

  'Compared, or a span': `
    compare oil in [June] and [August] = 2026-06, 2026-08
    compare oil [June 2026] to [August 2026] = 2026-06, 2026-08
    compare [June] to [August] for oil = 2026-06, 2026-08
    compare oil [from June to August 2026] = 2026-06..2026-08
    oil in [June] compared to [August] = 2026-06, 2026-08
    oil [June] vs [November] which is higher? = 2026-06, 2026-11
    how did oil change [between January and November]? = 2026-01..2026-11
    difference in oil [between June] and [August] = 2026-06, 2026-08
    difference in oil [between November 2026] and [November 2025] = 2026-11, 2025-11
    difference in oil [between November] and [June] = 2026-11, 2026-06
    how did oil change [between November and June]? = 2025-11..2026-06
    difference in oil [between this year] and [last year] = 2026, 2025
    difference in oil [between June 2026] and the [same month last year] = 2026-06, 2025-06
    how did oil change [from June to July 2026]? = 2026-06..2026-07
    compare average oil in the [first half of 2026] with the average for [July to November 2026] = 2026-01..2026-06, 2026-07..2026-11
    oil in [Q1 2026] vs [Q2 2026] = 2026-01..2026-03, 2026-04..2026-06
    oil in [June]/[July 2026] = 2026-06, 2026-07
    oil in [June] & [July 2026] = 2026-06, 2026-07
  `,

  'Left out': `
    oil not in [November], in [June] = 2026-11, 2026-06
    oil in [2025] excluding [December] = 2025, 2025-12
    oil in [2025] except [June] and [July] = 2025, 2025-06, 2025-07
    oil in [2025] apart from [December] = 2025, 2025-12
    oil in [2025], aside from [may] = 2025, 2025-05
    oil in [2025], except [June] = 2025, 2025-06
    oil in [2025], leaving out [June] = 2025, 2025-06
    oil in [2025], with the exception of [June] = 2025, 2025-06
    oil in [2025] other than [June] = 2025, 2025-06
    [march] and [may 2026] oil = 2026-03, 2026-05
    [all months] of oil but [June] = all, 2026-06
    oil in [all months] but [March] = all, 2026-03
    did any month except [May] have more oil than [June] = 2026-05, 2026-06
    total oil for [2026] less [January] = 2026, 2026-01
    oil in [all months of 2025] but [June] = 2025, 2025-06
    oil in all but [June 2026] = 2026-06
  `,

  'Days, weeks and parts of a month': `
    oil on [1 June 2026] = part 2026-06
    oil on [June 1, 2026] = part 2026-06
    oil on the [5th of November] = part 2026-11
    oil on [November 5th] = part 2026-11
    oil [5 November] = part 2026-11
    oil [1st June] = part 2026-06
    oil on the [first of June 2026] = part 2026-06
    oil on the [last day of June 2026] = part 2026-06
    oil on [Monday 5 June 2023] = part 2023-06
    oil [2026-06-05] = part 2026-06
    oil [5/6/2026] = part
    oil [5-6-2026] = part
    oil [yesterday] = part
    oil [today] = part
    oil [tomorrow] = part
    oil [tommorow] = part
    oil [this week] = part
    oil [last week] = part
    oil in the [last two weeks] = part
    oil in the [last 30 days] = part
    oil [three days ago] = part
    oil [every Monday] = part
    [weekly] oil production = part
    oil in the [first week of June 2026] = part 2026-06
    oil in [early June 2026] = part 2026-06
    oil in [mid-June] = part 2026-06
    oil in [late June] = part 2026-06
    oil at the [end of June] = part 2026-06
    oil in the [first half of June 2026] = part 2026-06
    oil [since 5 June 2026] = part 2026-06
  `,

  'Time that is too vague': `
    oil in [early 2026] = unread
    oil in [late 2025] = unread
    oil in [mid-2026] = unread
    oil at the [end of 2025] = unread
    oil at the [start of the year] = unread
    oil in the [rest of the year] = unread
    oil in [Jun 25] = unread
    oil in the [13/2026] = unread
    oil [recently] = unread
    oil in [recent years] = unread
    oil in the [coming years] = unread
    oil in the dry [season] = unread
    [previously], oil production = unread
    the oil [future] = unread
    oil over [6 months] = unread
    was oil up for more than [three months] = unread
  `,

  '"May", "march" and other ordinary words': `
    oil in [may] = 2026-05
    [May] oil production = 2026-05
    what was [May] oil production = 2026-05
    oil production [may] = 2026-05
    [may 2026] oil = 2026-05
    crude oil, [May] = 2026-05
    oil in [april], [may] and [june] = 2026-04, 2026-05, 2026-06
    [April]/[May] oil = 2026-04, 2026-05
    may I see oil =
    what may it be =
    it may have been oil =
    you may ask about oil =
    how may barrels of oil =
    oil production may rise =
    which month may have had the highest oil production =
    may we see oil for [June 2026]? = 2026-06
    may oil production be higher than in [May]? = 2026-05
    oil in [march] = 2026-03
    [march] oil production = 2026-03
    oil production [march] = 2026-03
    the [March] oil figure = 2026-03
    oil workers march in Lagos =
    the march to cleaner oil =
    protest march over oil =
    Hello June, what is oil production? =
    My name is April, what is oil production? =
    Thanks May, what is oil production? =
    how long will the oil last =
    a second question about oil =
    the second highest month for oil =
    oil per day =
    daily oil =
    oil a day =
  `,

  'Numbers that are no years': `
    2000 barrels of oil =
    oil above 2000 kb/d =
    how many months was oil above [2000] = unread
    was oil in [2026] above [2025]? = 2026, 2025
    2,026 barrels of oil =
    ₦2025 for oil =
    the Petroleum Industry Act 2021 and oil in [June] = 2026-06
    PIA 2021 and oil in [June] = 2026-06
    the [2026] licensing round and oil in [+June] = 2026-06
    OML 2025 =
  `,

  'How often, which other parts of the assistant read': `
    monthly oil production =
    oil by month =
    oil per month =
    oil for each month =
    oil month by month =
    oil by month for [2026] = 2026
    oil each month [from July to November 2026] = 2026-07..2026-11
    annual oil production =
    annual oil production in [2025] = 2025
    oil per year =
    quarterly average oil =
    month-on-month change in oil =
    year-on-year change in oil for [August 2026] = 2026-08
    which month had the most oil =
    in which month of [2026] was oil highest = 2026
    in which year was oil highest =
    the lowest oil month [this year] = 2026
    top three months for oil in [2026] = 2026
    which two months had the lowest oil in [2026] = 2026
    how many months was oil below average =
  `,

  'Questions that are not about figures': `
    How do I start a business? =
    how do I find my first customer =
    months of working capital =
    what happens before a permit =
    how many days does a permit take =
    how long does a licence last =
    how long before I get a permit =
    when is the next royalty return due =
    can I send it on [1 February] = part 2026-02
    what is the next step after registration =
    is it ever safe =
    after how long do I renew my licence =
    first aid training =
    the end user certificate =
    wetin be AGO =
    AGO price in [June 2026] = 2026-06
    which date [this month] do I file = 2026-12
    my licence go end [this December] = 2026-12
    when does the round start in [June 2026] = 2026-06
  `,

  'In another order, in a hurry, and in Nigerian English': `
    how much oil naija produce for [november] = 2026-11
    abeg wetin be oil production for [last month] = 2026-11
    wetin be the oil wey dem produce [from January reach June] = 2026-01..2026-06
    [since January till now], how much gas we don produce = 2026-01..latest
    [Last year June], how much oil = 2025-06
    oil as at [June 2026] = 2026-06
    oil as at [last month] = 2026-11
    for [this year], oil = 2026
    [2026]: oil = 2026
    [June 2026]: oil = 2026-06
    oil ([June 2026]) = 2026-06
    [June], [July], oil = 2026-06, 2026-07
    OIL PRODUCTION [JUNE 2026]!!! = 2026-06
    [Q3] oil pls = 2026-07..2026-09
    oil [frm jan - mar] = 2026-01..2026-03
    oil [lastest] = latest
    oil in the [first quater of 2026] = 2026-01..2026-03
    oil [betwen june and agust] = 2026-06..2026-08
    oil [last yr] = 2025
    oil [octobr] in barrels a day = 2026-10
    oil [june] versus [agust] = 2026-06, 2026-08
    oil in [June], [Agust] and [October] = 2026-06, 2026-08, 2026-10
    oil [since january til now] = 2026-01..latest
    oil [nxt mth] = 2027-01
    oil [prev mth] = 2026-11
    oil [last 6mths] = last 6
  `,
};

/**
 * Here the tagger marks less than was said, and the count of the words has to stop the figure: the
 * word that nobody used is never one that may be left out.
 */
export const leftToTheCount = `
  crude oil production in Juny
  crude oil production in Juny 2026
  crude oil production in 11.2026
  crude oil production in 2026.04
  crude oil production on 05.06.2026
  crude oil production by June 2026
  crude oil production by June
  crude oil production figures from June
  crude oil production before the war
  crude oil production before independence
  crude oil production after the election
  crude oil production since then
  crude oil production at Christmas
  crude oil production this Easter
  crude oil production in this century
  crude oil production these days
  crude oil production in the dry season
  crude oil production in the month that just ended
  crude oil production at the start
  crude oil production first oil
  crude oil production early on
  crude oil production late last night
  crude oil production in 1949
  crude oil production in the 1990s
  crude oil production on the fifth of June
  crude oil production following June
  crude oil production 7 June
  crude oil production June 7
`;

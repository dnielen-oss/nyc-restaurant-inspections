# Prompts

This project was built in one conversation with Claude Code. I gave it the assignment, chose the
dataset (NYC restaurant inspections) and where the project lives, then worked through it one step at
a time. These are the five prompts that mattered most, in order.

## 1. The data and the automatic download

> I want a public GitHub repository that keeps a copy of the DOHMH New York City Restaurant Inspection
> Results (https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j)
> as a Parquet file. CSV download URL:
> https://data.cityofnewyork.us/api/views/43nn-pn8j/rows.csv?accessType=DOWNLOAD. The data dictionary is
> in data_dictionary.md. Use it to give every column the right type: codes and IDs stay as text, dates
> become dates, numbers become numbers. Use lower_snake_case column names. Write a DuckDB SQL script that
> reads the CSV straight from the URL and writes data/nyc_restaurant_inspections.parquet with zstd
> compression, and a GitHub Actions workflow that runs it on the 1st and 15th of every month and can be
> run by hand. Commit only if the file changed, and fail if it has 0 rows.

## 2. Deterministic output, and check the types

> Sort the rows so that unchanged data gives an identical file (so there's no commit). Run the script
> once here, and show me the row count and the column types. Check the types against the data
> dictionary and tell me about anything odd you find.

## 3. The Malloy model

> Build a Malloy semantic model on the Parquet file, read from its raw.githubusercontent.com URL. Use
> data_dictionary.md for descriptions. I want readable dimensions (codes turned into names with pick,
> dates as month, year and day of week), the measures someone would ask about (counts, averages, rates),
> a #" description on every dimension and measure, raw code columns internal, and an index.malloy that
> exports only the sources people should use. After every change, run malloyyo lint, and run a few test
> queries to check that the numbers make sense.

## 4. The dashboard and its filters

> Build a dashboard with KPI tiles, inspections and average score by month, letter grades, score by
> borough, the cuisines with the worst scores, and recent closures. Add filters as givens: a Borough
> dropdown, a Cuisines multi-select, an Inspection program dropdown, an inspection date range and a score
> slider. Every chart should use every filter, and each dropdown should only offer values that exist under
> the other filters. Then add a second page about which violations inspectors find.

## 5. Fix what looks wrong, then publish

> The violation names are cut off in the bar chart and the critical-share chart is flat. Fix those. Then
> run malloyyo lint, bundle the site into docs/, create the public repository, publish it on GitHub Pages,
> and run the workflow once.

## What the AI got wrong, and how it was caught

The worst mistake was a number that looked fine. The data has **one row per violation**, and each
inspection's score is repeated on every violation row. Averaging the `score` column directly gives
**25.6**. The correct average, one vote per inspection, is **17.8**: the naive number is 44% too high,
because dirty inspections with many violations get counted many times. It was caught by checking
whether score is constant within an inspection, then comparing the model's `avg_score` with both
averages computed in plain SQL. The model now builds a separate one-row-per-inspection source for
scores, grades and rates. A related trap: while summarizing the data, the AI labeled violation code
`04N` as "Evidence of roaches", because its query took the alphabetically first description for each
code. When the pest chart showed far fewer roach violations than expected, it looked again: `04N`
means *flies* in 11,542 of its 11,543 rows. DOHMH reuses codes with new meanings, so the model now
groups by the description, never by the code. malloyyo caught the smaller errors before anything
reached the page. The AI first wrote the access modifiers in front of each field name
(`public restaurant_name is …`) instead of on the block (`public dimension:`). It also tried to build
the inspections source from an `internal` view, which the compiler refused, because an internal field
can't be used from outside its source.

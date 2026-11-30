# NYC Restaurant Inspections — a live data dashboard

**Dashboard:** <https://dnielen-oss.github.io/nyc-restaurant-inspections/>
- [Inspection Overview](https://dnielen-oss.github.io/nyc-restaurant-inspections/overview.html): inspections, scores, grades and pests, by month, borough and cuisine
- [Restaurant Closures](https://dnielen-oss.github.io/nyc-restaurant-inspections/closures_map.html): where, when and why restaurants are closed, and repeat closures
- [Violations & Pests](https://dnielen-oss.github.io/nyc-restaurant-inspections/violations.html): the most common violations, how many are critical, and which pests are found

An interactive dashboard of New York City restaurant health inspections that keeps itself up to date.
It runs entirely in your browser (Malloy + DuckDB-WASM), reading a Parquet file from this repository.

## The dataset

- **Name:** DOHMH New York City Restaurant Inspection Results
- **Source:** NYC Open Data, published by the Department of Health and Mental Hygiene (DOHMH):
  <https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j>
- **Portal update frequency:** daily
- **Data dictionary:** [data_dictionary.md](data_dictionary.md), copied from the portal

**What one row means:** one violation cited at one inspection of one restaurant. An inspection with
five violations is five rows (its score and grade repeated on each); an inspection with no violations
is one row. It covers inspections from roughly the last three years for restaurants that are open
today, plus restaurants that have a permit but have not been inspected yet.

About 296,000 rows, 93,000 inspections and 27,000 inspected restaurants (November 2026).

## How it stays up to date

| Piece | File | What it does |
|---|---|---|
| Download + convert | [scripts/build_data.sql](scripts/build_data.sql) | Streams the CSV from the portal, types every column per the data dictionary, adds one derived column, `starts_closure` (see below), and writes `data/nyc_restaurant_inspections.parquet` (zstd, ~4 MB). Sorted on every column, so unchanged data gives a byte-identical file. Fails if there are 0 rows. |
| Schedule | [.github/workflows/refresh-data.yml](.github/workflows/refresh-data.yml) | Runs the script **at 09:00 UTC on the 1st and 15th of every month** (and on demand with *Run workflow*), and commits the Parquet only if it changed. |
| Dashboard | [docs/](docs/) | Static pages built by `malloyyo dashboard bundle`. They read the Parquet from `raw.githubusercontent.com` each time they open, so new data shows up without rebuilding. |

Run the refresh by hand: **Actions → Refresh data → Run workflow**, or `gh workflow run refresh-data.yml`.

## The Malloy model

In [datasets/nyc_restaurants/](datasets/nyc_restaurants/):

- `storage.malloy`: where the Parquet lives
- `restaurants.malloy`: the model. Raw code columns (`action`, `grade`, `inspection_type`,
  `violation_code`, ...) are `internal`; readable dimensions (`result`, `grade_name`, `program`,
  `violation`, `pest_type`, ...) replace them. Every public field has a `#"` description.
  - **`inspections`**: one row per inspection. Use it for scores, grades and rates.
  - **`violations`**: one row per violation. Use it for what was cited.
- `givens.malloy`: the dashboard filters, and the queries that fill the dropdowns
- `index.malloy`: exports only `inspections`, `violations` and the filters
- `dashboards/overview.malloy` + `overview.jsx`: the Overview page, drawn with Vega-Lite charts so letter grades (A green, B amber, C red) and boroughs keep fixed colors
- `dashboards/violations.malloy` + `violations.jsx`: the Violations & Pests page, drawn with Vega-Lite charts so severity (critical red, not critical green) and pest types keep fixed colors
- `dashboards/closures_map.malloy` + `closures_map.jsx`: the Restaurant Closures page: a heatmap of clickable squares with a details box, closures over time, why restaurants get closed, ZIP codes with closure rates, and repeat closures

**Filters:** Borough (dropdown), Cuisines (multi-select), Inspection program (dropdown),
Letter grade (multi-select), Inspection date (date range), Inspection score (range slider). Each dropdown only offers values that
exist under the other filters: pick a borough and the cuisine list narrows to that borough.

### Things to know when reading the numbers

- **Lower scores are better.** Points are added per violation: 0–13 is an A, 14–27 a B, 28+ a C.
- **Each closure counts once.** A closure lasts from "Establishment Closed" until "re-opened". While
  it lasts, every failed reopening inspection is recorded again, usually as "re-closed" but sometimes
  as "Closed", and one visit can appear twice (a cycle and an administrative inspection on the same
  day). Counting those rows gives 1,902 "closures"; counting only inspections that closed a restaurant
  that was open (`starts_closure`) gives 1,376. Example: Gyro Express (CAMIS 50098804) has 7 closure
  rows but 2 closures, in January 2024 and April 2026. Every closure number on the site (the KPIs,
  trend line, map, ZIP table, repeat closures and the reasons chart) uses `starts_closure`.
- **"Not critical" isn't the same as harmless.** "Establishment is not free of harborage or conditions
  conducive to rodents, insects or other pests" is classed as not critical, yet it was cited at about
  80% of closures, more than any other single violation.
- **Rates, not counts.** Where boroughs, days or months are compared, the Violations & Pests page
  shows violations per inspection or the share of inspections, because counts mostly reflect how many
  restaurants a borough has, which days inspectors work, and how many inspections there were.
- **Violation groups.** "Why Restaurants Get Closed" groups violations into seven kinds (pests, food
  temperature, staff hygiene, cleaning, food handling, plumbing and facilities, signs and paperwork)
  by keywords in their descriptions; under 1% fall into "Other".
- Average score is averaged **per inspection**, not per row. Averaging rows would weight
  inspections with many violations more heavily (25.6 instead of the correct 17.8).
- Only some inspections get a letter grade; "Graded A" is the share of A among A/B/C grades.
- DOHMH reuses violation codes with new meanings (e.g. `04N` was roaches in 2007, flies now), so the
  model groups by the violation's description, never by its code.
- Restaurants that have closed for good are removed from the source, so older months are
  undercounted. With no Inspection Date picked, trend charts show the last 24 complete months;
  with a date range picked, they show every month in it (the current month is left out until it ends).

## Working on it

```bash
malloyyo lint                                       # check the model and dashboards
malloyyo dashboard dev -C datasets/nyc_restaurants  # preview at http://localhost:4173
malloyyo sql -f scripts/build_data.sql              # rebuild the Parquet locally
malloyyo dashboard bundle -C datasets/nyc_restaurants --out ../../docs --title "NYC Restaurant Inspections" --no-serve
node scripts/add_tabs.mjs docs                      # swap the page dropdown for tabs (run after every bundle)
```

The local preview (`dashboard dev`) still shows malloyyo's dropdown; the tabs are added to the
built site in `docs/` by [scripts/add_tabs.mjs](scripts/add_tabs.mjs).

Each committed refresh adds a ~4 MB file to git history. If that ever gets large, history can be
flattened to one commit (see malloyyo's `site/auto-update` guide); only do that on a repo you alone own.

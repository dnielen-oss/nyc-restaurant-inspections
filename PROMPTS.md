# Prompts

I built this project in one conversation with Claude Code. My first prompt was the whole assignment,
pasted in, so most of the step-by-step instructions came from the assignment's prompt templates. My
part was choosing the data, deciding where the project lives, checking what the AI built, and deciding
when it was ready to publish. These are my five most important prompts, in order.

## 1. The assignment itself

I pasted the full assignment as my first message. It includes the prompt templates for each step: the
DuckDB download script and GitHub Action (Step 4), the Malloy model (Step 5), and the dashboard filters
as givens (Step 8). Claude started by checking that my tools were installed (git, the GitHub CLI,
Node, malloyyo), then asked me to choose a dataset and a folder.

## 2. Choosing the dataset

> NYC restaurant inspections

Claude offered a few datasets that fit the requirements, and I picked the DOHMH New York City
Restaurant Inspection Results from NYC Open Data
(<https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j>).
Before building anything, it checked the portal: updated daily, 295,706 rows, a mix of categories
(cuisine, grade, borough), places (ZIP code, latitude/longitude) and amounts (score).

## 3. A chart I wanted

> Add a chart showing which ZIP codes have the most closures.

After reviewing the dashboard, I wanted to see where the Health Department closes restaurants, not
just how often. Claude first queried closures by ZIP code to check the data, then added a bar chart of
the 15 ZIP codes with the most closures to the Overview page, each labeled with its borough
(11220 Brooklyn is first, with 49). Like every chart, it follows the filters: pick Queens and it shows
only Queens ZIP codes.

## 4. A filter I wanted

> Add a filter for letter grade.

Claude added a Letter grade multi-select to the dashboard pages, listing A, B, C, Grade pending,
Not yet graded and No grade, in that order. Like the other dropdowns, its options narrow to the grades
that exist under the other filters, and the other dropdowns narrow by grade. Picking C shows 2,177
inspections with an average score of 36.4, and pests at 66% of them, against 29% overall.

## 5. Turning the ZIP chart into a map

> for zip codes with the most closures, can we make that into a heatmap?

A map with real ZIP code borders wasn't possible: custom charts run without network access, so they
can't load the border shapes. Claude offered two kinds of heatmap, and I chose a city map. It is now its
own page, "Where Restaurants Get Closed": restaurant locations grouped into squares about 1 km across,
gray where there were inspections but no closures and darker red for more closures, with the top ten
ZIP codes listed beside it. The outline of the city appears from the data itself, and the hot spots are
lower Manhattan and Flushing, Queens. It follows the same filters as the other pages.

When I tried it, I wanted more out of the map, so I followed up with:

> Can you make it so that when you interact with the map, you get the location and the number of
> closures in that square on the map?

The first version only had the chart library's slow, plain browser tooltip. Claude redrew the map as
clickable squares with a details box beside it. Hovering a square shows its borough, its number of
closures, the ZIP codes in it, its coordinates, and its inspections, restaurants and closure rate.
Clicking a square pins it so you can read it. The busiest square, in lower Manhattan (ZIP codes 10002,
10007, 10013 and 10038), had 65 closures out of 2,046 inspections.

## What the AI got wrong, and how it was caught

The worst mistake was one that looked fine. The data has one row per violation, not per inspection, and
each inspection's score is repeated on every violation row. If you average the `score` column directly,
you get 25.6. The correct average, counting each inspection once, is 17.8. The naive number is 44% too
high, because inspections with many violations get counted many times. Claude caught this itself: it
checked that the score never changes within an inspection, then compared the model's average with both
versions computed in plain SQL. The model now has a separate one-row-per-inspection source for scores,
grades and rates.

A second mistake: while exploring the data, Claude labeled violation code `04N` as "evidence of
roaches", because its summary query took the alphabetically first description for each code. Later,
the pest chart showed far fewer roach violations than that code suggested. It looked again and found
that `04N` means flies in 11,542 of its 11,543 rows. The Health Department reuses violation codes with
new meanings, so the model now groups violations by their description, never by their code.

malloyyo caught the smaller mistakes before anything reached the dashboard. Claude first put the access
modifiers in front of each field (`public restaurant_name is …`) instead of on the block
(`public dimension:`), and it tried to build the inspections source from an `internal` view. The
compiler refused both, and Claude fixed them. One mistake got past `malloyyo lint`: for the heatmap,
Claude first used a `Panel` component that this version of malloyyo doesn't allow on a custom page, and
the page came up blank even though lint passed. Opening the page's frame directly showed the build
error, and the map moved to its own page.

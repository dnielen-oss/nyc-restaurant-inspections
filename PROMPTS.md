# Prompts

I built this project in one long conversation with Claude Code. My first prompt was the whole
assignment, pasted in, so the first version came from the assignment's prompt templates. After that I
steered it: I chose the data, looked at every page, asked for the charts and changes I wanted, passed
on review notes, and decided what was good enough. These are my five most important prompts, in order,
quoted as I sent them.

## 1. The assignment, and choosing the data

I pasted the full assignment as my first message. It includes prompt templates for each step: the
DuckDB download script and GitHub Action, the Malloy model, and the dashboard filters. Claude checked
my tools, then asked me to pick a dataset and a folder. I answered:

> NYC restaurant inspections

That's the DOHMH New York City Restaurant Inspection Results from NYC Open Data, updated daily, with
about 296,000 rows mixing categories (cuisine, grade, borough), places (ZIP code, latitude/longitude)
and amounts (score). Claude checked the portal before building anything.

## 2. A map of where restaurants get closed

> for zip codes with the most closures, can we make that into a heatmap?

I had asked for a ZIP code bar chart earlier and wanted to see the pattern on a map instead. Claude
told me a real map wasn't possible because custom charts have no network access to load map shapes or
tiles (that turned out to be wrong; see below). It offered two kinds of heatmap and I chose a city
heatmap: restaurant locations grouped into squares about 1 km across, drawn without a basemap. Then I
followed up:

> Can you make it so that when you interact with the map, you get the location and the number of
> closures in that square on the map?

Now hovering a square shows its borough, ZIP codes, closures, inspections and closure rate, and
clicking pins it. This grew into its own page, Restaurant Closures.

## 3. Colors that mean something

> On the NYC Restaurant Inspections page, please color-code the letter inspections as well as the
> Boroughs

This looked like a small request but changed how the site is built. malloyyo's built-in charts give
the first color to the tallest bar, so a borough came out blue in one chart and orange in the next.
Claude explained the trade-off and I chose to rebuild the pages as custom components, so every grade,
borough, severity and pest keeps one color everywhere. Later I adjusted the palette twice, to muted
colors and then to the jewel tones the site uses now.

## 4. Checking how closures are counted

I pasted in a list of review notes about the Restaurant Closures page. The first one was:

> 1. Check how re-closures are counted. This is the important one.

The note explained that a "re-closed" action probably means a restaurant failed its follow-up
inspection and stayed closed, so it's one closure that lasted longer, not a new one. It turned out to
be right, and it changed the numbers on every page (see below). The same notes led to grouping the
closure reasons into kinds of violation, a closure-rate view of the ZIP table, and a caveat on the
trend chart.

## 5. A real street map under the squares

> Check how the LA Crime Map repository loads its basemap tiles in crime_map.jsx, and
> which malloyyo version it uses. Would updating my malloyyo let my closures map show the same kind of
> street basemap under my existing squares, without a Mapbox token? Don't change anything yet. Tell me
> what it would take.

I asked for an investigation first, before any changes. Claude found the LA map uses Plotly's map
traces with free CARTO street tiles, and that updating malloyyo wasn't needed. Then I told it to go
ahead: commit first, keep `node_modules` out of git, rebuild the site, serve it locally so I could
check it in my browser, and confirm the squares showed the same totals as before. They did: 623
squares and 1,361 mapped closures.

**Other prompts along the way:** a letter grade filter; page tabs instead of a dropdown menu; more
accurate page names and a new page order; title-case chart titles; one-sentence subtitles on every
chart; review notes that switched the Violations & Pests charts from counts to rates (Manhattan looked
worst only because it has the most restaurants); and several rounds of lining up chart axes.

## What the AI got wrong, and how it was caught

The biggest mistake was in counting closures. Claude's first version counted every inspection
recorded as "Closed" or "re-closed", which gave 1,902 closures and made Gyro Express look like the
worst repeat offender with 7. The review notes I passed on questioned this, and I asked Claude to
check. It went through Gyro Express's inspection history by hand: 7 closure rows, but only 2 closures,
in January 2024 and April 2026, each followed by failed reopening inspections and finally a
reopening. Checking the whole dataset then showed two more traps: 137 failed reopenings were recorded
as "Closed" rather than "re-closed", and 52 closures appeared twice on the same day. So simply ignoring
"re-closed" wouldn't have fixed it. Claude now works out from each restaurant's history whether an
inspection *started* a closure. That gives 1,376 closures, and only 75 restaurants closed more than
once instead of 416.

Claude was also wrong when it told me the heatmap couldn't be a real map. It said custom charts have
no network access, so they can't load map tiles. That's only true of malloyyo's local preview, which
runs pages in a sandbox. The published site loads its pages directly and can fetch tiles, just as it
already fetched DuckDB from the web. I caught it when I asked how the LA Crime Map shows a street
basemap: the answer was free CARTO tiles through Plotly, with no Mapbox token and no malloyyo update,
and the Restaurant Closures map now sits on a real street map.

Other things the AI got wrong were caught in different ways. Claude caught some itself by checking
its work: averaging the score column directly gives 25.6 instead of the correct 17.8, because each
inspection's score repeats on every violation row, and when it tested the street map in a built site,
the squares disappeared under the map once its tiles loaded. I caught others by looking at the pages:
chart labels were cut off on my wide screen, which I sent as a screenshot, and the axes of
side-by-side charts didn't line up. And malloyyo's compiler caught Malloy syntax mistakes before
anything reached the page.

-- Download NYC restaurant inspection results (NYC Open Data, dataset 43nn-pn8j)
-- straight from the portal and save it as typed, zstd-compressed Parquet.
-- Nothing is written to disk except the Parquet file.
--
-- Run from the repository root:   malloyyo sql -f scripts/build_data.sql
--
-- Types follow data_dictionary.md:
--   Text               -> VARCHAR (IDs, ZIPs, codes keep their leading zeros)
--   Floating Timestamp -> DATE    (the portal's times are always 12:00:00 AM)
--   Number             -> INTEGER (score) / DOUBLE (latitude, longitude)
-- Dropped: RECORD DATE (the date of the data pull: the same on every row and
-- different every day, so keeping it would make every refresh a new file),
-- Location (a copy of latitude/longitude), and the portal's computed region columns.

SET VARIABLE src = 'https://data.cityofnewyork.us/api/views/43nn-pn8j/rows.csv?accessType=DOWNLOAD';

COPY (
  WITH raw AS (
    -- Read every column as text, so DuckDB's guesses can't drop leading zeros.
    SELECT * FROM read_csv(getvariable('src'), header = true, all_varchar = true)
  ),
  typed AS (
    SELECT
      trim("CAMIS")                                          AS camis,
      -- Names and streets sometimes have doubled spaces ("EAST  149 STREET").
      nullif(regexp_replace(trim("DBA"), '\s+', ' ', 'g'), '')    AS dba,
      -- The CSV has borough NAMES (Manhattan, Bronx, ...), not the 1-5 codes the
      -- dictionary describes; '0' means missing.
      nullif(nullif(trim("BORO"), ''), '0')                  AS boro,
      nullif(trim("BUILDING"), '')                           AS building,
      nullif(regexp_replace(trim("STREET"), '\s+', ' ', 'g'), '') AS street,
      nullif(trim("ZIPCODE"), '')                            AS zipcode,
      nullif(trim("PHONE"), '')                              AS phone,
      nullif(trim("CUISINE DESCRIPTION"), '')                AS cuisine_description,
      -- 01/01/1900 means "not yet inspected" (data dictionary): store as NULL.
      nullif(strptime(nullif("INSPECTION DATE", ''), '%m/%d/%Y')::DATE, DATE '1900-01-01')
                                                             AS inspection_date,
      nullif(trim("ACTION"), '')                             AS action,
      nullif(trim("VIOLATION CODE"), '')                     AS violation_code,
      nullif(trim("VIOLATION DESCRIPTION"), '')              AS violation_description,
      nullif(trim("CRITICAL FLAG"), '')                      AS critical_flag,
      TRY_CAST(nullif("SCORE", '') AS INTEGER)               AS score,
      nullif(trim("GRADE"), '')                              AS grade,
      strptime(nullif("GRADE DATE", ''), '%m/%d/%Y')::DATE   AS grade_date,
      nullif(trim("INSPECTION TYPE"), '')                    AS inspection_type,
      -- 0 means "no location recorded", not a point in the Atlantic.
      nullif(TRY_CAST(nullif("Latitude", '') AS DOUBLE), 0)  AS latitude,
      nullif(TRY_CAST(nullif("Longitude", '') AS DOUBLE), 0) AS longitude,
      nullif(trim("Community Board"), '')                    AS community_board,
      nullif(trim("Council District"), '')                   AS council_district,
      nullif(trim("Census Tract"), '')                       AS census_tract,
      nullif(trim("BIN"), '')                                AS bin,
      nullif(trim("BBL"), '')                                AS bbl,
      nullif(trim("NTA"), '')                                AS nta
    FROM raw
  ),
  -- ── starts_closure: does this inspection START a closure? ──────────────────
  -- A closure lasts from "Establishment Closed" until "re-opened". While it lasts,
  -- each failed reopening inspection is recorded again as "re-closed" (or sometimes
  -- as "Closed" again), and one visit can appear twice (a cycle inspection plus an
  -- administrative one, both "Closed"). Counting those rows would count one closure
  -- several times. So an inspection starts a closure only if it closes the restaurant
  -- AND the restaurant's previous closed/re-closed/re-opened event was a re-opening
  -- (or there was none). Checked by hand on Gyro Express (CAMIS 50098804): 7 closure
  -- rows, 2 real closures (Jan 2024 and Apr 2026).
  inspections AS (
    SELECT camis, inspection_date, inspection_type, count(*) AS n_rows,
      CASE WHEN any_value(action) LIKE 'Establishment Closed%'   THEN 'closed'
           WHEN any_value(action) LIKE 'Establishment re-closed%' THEN 'closed'
           WHEN any_value(action) LIKE 'Establishment re-opened%' THEN 'reopened'
      END AS event
    FROM typed
    WHERE inspection_date IS NOT NULL
    GROUP BY camis, inspection_date, inspection_type
  ),
  events AS (
    SELECT *, lag(event) OVER (
        PARTITION BY camis
        -- same day: closures before re-openings; the inspection with the most
        -- violation rows (the real visit, not the paperwork record) comes first
        ORDER BY inspection_date, event = 'reopened', n_rows DESC, inspection_type
      ) AS previous_event
    FROM inspections
    WHERE event IS NOT NULL
  ),
  starts AS (
    SELECT camis, inspection_date, inspection_type
    FROM events
    WHERE event = 'closed' AND (previous_event IS NULL OR previous_event = 'reopened')
  )
  SELECT typed.*,
    (starts.camis IS NOT NULL) AS starts_closure
  FROM typed
  LEFT JOIN starts
    ON  starts.camis = typed.camis
    AND starts.inspection_date = typed.inspection_date
    AND starts.inspection_type IS NOT DISTINCT FROM typed.inspection_type
  -- Sort on every column so the same data always produces a byte-identical file.
  ORDER BY ALL
) TO 'data/nyc_restaurant_inspections.parquet'
  (FORMAT parquet, COMPRESSION zstd, ROW_GROUP_SIZE 100000);

-- Fail the build if the download came back empty.
SELECT CASE
  WHEN count(*) = 0 THEN error('nyc_restaurant_inspections.parquet has 0 rows')
  ELSE count(*)
END AS row_count
FROM 'data/nyc_restaurant_inspections.parquet';

import React, { useEffect, useMemo, useRef, useState } from "react";
import Plotly from "plotly.js-dist-min";
import { Controls, VegaChart, useQuery } from "@malloyyo/dashboard";

// Line charts: draw the line WITHOUT hover values and the points WITH them. A line is
// one shape, so hovering it would always show the first month; points show their own.
function pointTips(spec) {
  const { mark, encoding, ...rest } = spec;
  const { tooltip, ...shared } = encoding;
  const color = mark.color ? { color: mark.color } : {};
  return {
    ...rest,
    encoding: shared,
    layer: [
      { mark: { type: "line", ...color } },
      { mark: { type: "point", filled: true, size: 70, opacity: 1, ...color }, encoding: { tooltip } },
    ],
  };
}

// ── Instant hover values ───────────────────────────────────────────────────────
// <VegaChart> shows a chart's tooltip only as the browser's native `title` tooltip,
// which appears after a delay (if at all) as small plain text. HoverChart wraps a
// chart, catches that title text the moment Vega sets it, removes it (so the slow
// native tooltip never appears), and shows the same values right away in a box
// beside the mouse.
function HoverChart(props) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null); // array of "Label: value" lines, or null
  const [pos, setPos] = useState({ x: 0, y: 0, w: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const value = m.target.getAttribute("title");
        if (value === null) continue; // our own removal below
        setTip(value === "" ? null : value.split("\n"));
        m.target.removeAttribute("title");
      }
    });
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["title"] });
    return () => observer.disconnect();
  }, []);

  // Keep the chart element stable, so moving the mouse doesn't re-render (or re-query) it.
  const chart = useMemo(
    () => <VegaChart spec={props.spec} query={props.query} givens={props.givens} />,
    [props.spec, props.query, props.givens],
  );

  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
  };
  // Flip to the left of the mouse near the right edge, so the box stays inside the card.
  const flip = pos.x > pos.w - 230;

  return (
    <div ref={ref} style={{ position: "relative" }} onMouseMove={onMove} onMouseLeave={() => setTip(null)}>
      {chart}
      {tip ? (
        <div style={{
          position: "absolute",
          top: pos.y + 14,
          left: flip ? undefined : pos.x + 14,
          right: flip ? pos.w - pos.x + 14 : undefined,
          maxWidth: 320,
          padding: "8px 10px",
          background: "rgba(17, 24, 39, 0.94)",
          color: "#fff",
          borderRadius: 6,
          fontSize: 12,
          lineHeight: 1.45,
          boxShadow: "0 6px 18px rgba(0,0,0,.25)",
          pointerEvents: "none",
          zIndex: 10,
        }}>
          {tip.map((line, i) => {
            const k = line.indexOf(": ");
            return k < 0 ? <div key={i}>{line}</div> : (
              <div key={i}>
                <span style={{ color: "#cbd5e1" }}>{line.slice(0, k)}:</span>{" "}
                <strong>{line.slice(k + 2)}</strong>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// Layout for closures_map.malloy: the filters, headline numbers, the closures
// heatmap with a details box, and the top ZIP codes. All queries read the same
// filtered source, so everything follows every filter.
//
// The map draws each ~1 km square as a polygon on a street basemap, with Plotly's
// "choroplethmap" (MapLibre-based, no Mapbox token) and CARTO's free "carto-positron"
// tiles, the same approach as the LA Crime Map. Hovering a square shows its location
// and closures in the details box; clicking a square keeps it shown. The street tiles
// load from CARTO's servers, so they show in the built site (docs/) but not in
// `malloyyo dashboard dev`, whose sandboxed preview has no network.

const CELL_LAT = 0.01;   // must match closures_map.malloy
const CELL_LON = 0.0125;
const MAP_VIEW = { center: { lat: 40.705, lon: -73.975 }, zoom: 9.4 }; // all five boroughs
const MAP_HEIGHT = 600;

// Color: light gray for 0 closures, then orange to dark red. Square-root scale, so a
// few very busy squares don't wash out all the others.
const STOPS = [[229, 231, 235], [253, 174, 97], [215, 48, 31], [103, 0, 13]];
function colorFor(closures, max) {
  const t = max > 0 ? Math.sqrt(closures) / Math.sqrt(max) : 0;
  const pos = t * (STOPS.length - 1);
  const i = Math.min(Math.floor(pos), STOPS.length - 2);
  const f = pos - i;
  const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ── The two charts below the map ───────────────────────────────────────────────
const CLOSURE_COLOR = "#9b1b30"; // ruby, the same red as "critical" on the other pages
const chartBase = {
  width: "container",
  height: 260,
  // resize: true makes Vega re-measure the axis labels when data arrives (<VegaChart>
  // builds each chart before its query returns).
  autosize: { type: "fit", contains: "padding", resize: true },
  config: {
    view: { stroke: null },
    axis: { labelColor: "#4b5563", titleColor: "#4b5563", gridColor: "#e5e7eb", domainColor: "#d1d5db", tickColor: "#d1d5db" },
  },
};

const closuresOverTime = pointTips({
  ...chartBase,
  // month_start arrives as "2025-01-01 00:00:00"; read the date part as a UTC date.
  transform: [{ calculate: "toDate(slice(datum.month_start, 0, 10))", as: "month" }],
  mark: { type: "line", point: { filled: true, color: CLOSURE_COLOR }, color: CLOSURE_COLOR, tooltip: true },
  encoding: {
    x: {
      field: "month", type: "temporal", title: null,
      scale: { type: "utc" }, axis: { format: "%b %Y", labelAngle: 0, tickCount: 6, labelOverlap: true },
    },
    y: { field: "closures", type: "quantitative", title: "Closures" },
    tooltip: [
      { field: "month", type: "temporal", title: "Month", format: "%B %Y", scale: { type: "utc" } },
      { field: "closures", title: "Closures" },
      { field: "closure_rate", title: "Share of inspections", format: ".2%" },
    ],
  },
});

// Kinds of violation (violation_group in the model) cited at closures. The most
// common kind is drawn in ruby, the rest in a lighter tone, so the finding stands out.
const closureReasons = {
  ...chartBase,
  // same height (chartBase) as Closures over Time beside it, so their x-axes line up
  transform: [
    { joinaggregate: [{ op: "max", field: "share_of_closures", as: "top_share" }] },
    { calculate: "datum.share_of_closures === datum.top_share", as: "is_top" },
  ],
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    y: { field: "violation_group", type: "nominal", title: null, sort: "-x", axis: { labelLimit: 220 } },
    x: {
      field: "share_of_closures", type: "quantitative", title: null, // the subtitle explains the shares
      axis: { format: ".0%" }, scale: { domain: [0, 1] },
    },
    color: {
      field: "is_top", type: "nominal", legend: null,
      scale: { domain: [true, false], range: [CLOSURE_COLOR, "#d9a9b2"] },
    },
    tooltip: [
      { field: "violation_group", title: "Kind of violation" },
      { field: "closures_citing", title: "Closures citing it", format: "," },
      { field: "share_of_closures", title: "Share of closures", format: ".0%" },
    ],
  },
};

// The subtitle states the chart's finding from the data, so it stays true under any filter.
function ClosureReasonsNote({ givens }) {
  const { rows } = useQuery({ query: "closure_reasons", givens });
  const top = rows && rows[0];
  const base = "Kinds of violation cited at the inspection that closed the restaurant. Most closures cite several kinds, so the shares add up to more than 100%.";
  if (!top) return <p style={{ ...muted, margin: "0 0 8px" }}>{base}</p>;
  return (
    <p style={{ ...muted, margin: "0 0 8px" }}>
      <strong style={{ color: CLOSURE_COLOR }}>
        {top.violation_group} come{top.violation_group === "Pests" ? "" : "s"} up most: cited at {Math.round(Number(top.share_of_closures) * 100)}% of closures.
      </strong>{" "}
      {base}
    </p>
  );
}

const card = {
  background: "var(--dash-panel-bg)",
  border: "1px solid var(--dash-border)",
  borderRadius: "var(--dash-radius)",
  padding: 16,
};
const muted = { color: "var(--dash-muted)", fontSize: 13 };
const fmt = (n) => (n == null ? "–" : Number(n).toLocaleString("en-US"));
const pct = (n) => (n == null ? "–" : (Number(n) * 100).toFixed(2) + "%");

function Stat({ label, value }) {
  return (
    <div style={{ ...card, flex: 1, textAlign: "center" }}>
      <div style={{ ...muted, textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 600, marginTop: 4 }}>{value}</div>
    </div>
  );
}

function Summary({ givens }) {
  const { rows } = useQuery({ query: "closures_summary", givens });
  const r = rows && rows[0];
  return (
    <div style={{ display: "flex", gap: 16 }}>
      <Stat label="Closures" value={r ? fmt(r.closures) : "…"} />
      <Stat label="Share of inspections" value={r ? pct(r.closure_rate) : "…"} />
    </div>
  );
}

function UnmappedNote({ givens }) {
  const { rows } = useQuery({ query: "closures_summary", givens });
  const n = rows && rows[0] ? Number(rows[0].unmapped) : 0;
  if (!n) return null;
  return (
    <p style={{ ...muted, margin: "8px 0 0" }}>
      {n} {n === 1 ? "closure has" : "closures have"} no recorded location and {n === 1 ? "is" : "are"} not on the map.
    </p>
  );
}

// "10013, 10002, 10007" -> sorted, at most 5 shown, plus "+N more".
function zipList(s) {
  const zips = (s || "").split(", ").filter(Boolean).sort();
  if (zips.length <= 5) return zips.join(", ") || "–";
  return `${zips.slice(0, 5).join(", ")} +${zips.length - 5} more`;
}

// Where the square is, as a readable range: "40.710–40.720° N, 74.000–73.988° W".
function coords(r) {
  const lat0 = Number(r.lat_cell), lon0 = Number(r.lon_cell);
  const lat = `${lat0.toFixed(3)}–${(lat0 + CELL_LAT).toFixed(3)}° N`;
  const lon = `${Math.abs(lon0).toFixed(3)}–${Math.abs(lon0 + CELL_LON).toFixed(3)}° W`;
  return `${lat}, ${lon}`;
}

function Details({ cell, pinned, onUnpin }) {
  if (!cell) {
    return (
      <div style={card}>
        <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>Square Details</h2>
        <p style={{ ...muted, margin: 0 }}>
          Hover over a square to see where it is and how many closures it had. Click a square to keep it shown.
        </p>
      </div>
    );
  }
  const rate = Number(cell.inspections) > 0 ? Number(cell.closures) / Number(cell.inspections) : null;
  const row = (label, value) => (
    <tr style={{ borderTop: "1px solid var(--dash-border)" }}>
      <td style={{ ...muted, padding: "6px 8px 6px 0", verticalAlign: "top" }}>{label}</td>
      <td style={{ padding: "6px 0", fontSize: 14 }}>{value}</td>
    </tr>
  );
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h2 style={{ margin: 0, fontSize: 15 }}>{cell.boroughs || "Unknown borough"}</h2>
        {pinned ? (
          <button onClick={onUnpin} style={{
            border: "none", background: "none", color: "var(--dash-accent)", cursor: "pointer", fontSize: 13, padding: 0,
          }}>Unpin ✕</button>
        ) : null}
      </div>
      <div style={{ fontSize: 34, fontWeight: 600, margin: "8px 0 0" }}>{fmt(cell.closures)}</div>
      <div style={{ ...muted, marginBottom: 8 }}>{Number(cell.closures) === 1 ? "closure" : "closures"} in this square</div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <tbody>
          {row("ZIP codes", zipList(cell.zip_codes))}
          {row("Location", coords(cell))}
          {row("Inspections", fmt(cell.inspections))}
          {row("Restaurants", fmt(cell.restaurants))}
          {row("Closure rate", pct(rate))}
        </tbody>
      </table>
    </div>
  );
}

function Legend({ max }) {
  const steps = 24;
  const ticks = [0, Math.round(max / 4), Math.round(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ ...muted, marginBottom: 4 }}>Closures per square</div>
      <div style={{ display: "flex", height: 10, width: 240, borderRadius: 2, overflow: "hidden" }}>
        {Array.from({ length: steps }, (_, i) => (
          <div key={i} style={{ flex: 1, background: colorFor(Math.pow(i / (steps - 1), 2) * max, max) }} />
        ))}
      </div>
      <div style={{ position: "relative", width: 240, height: 16, ...muted, fontSize: 11 }}>
        {ticks.map((v) => (
          <span key={v} style={{
            position: "absolute", left: `${(max ? Math.sqrt(v / max) : 0) * 100}%`, transform: "translateX(-50%)",
          }}>{v}</span>
        ))}
      </div>
    </div>
  );
}

const cellKey = (r) => `${r.lat_cell}|${r.lon_cell}`;

// One GeoJSON square per grid cell, in real map coordinates.
function cellPolygon(r) {
  const lat0 = Number(r.lat_cell), lon0 = Number(r.lon_cell);
  const lat1 = lat0 + CELL_LAT, lon1 = lon0 + CELL_LON;
  return {
    type: "Feature",
    id: cellKey(r),
    properties: {},
    geometry: { type: "Polygon", coordinates: [[[lon0, lat0], [lon1, lat0], [lon1, lat1], [lon0, lat1], [lon0, lat0]]] },
  };
}

// Plotly's color scale, built from colorFor() so the squares use exactly the same
// colors (square-root scale, gray at 0) as the legend under the map.
function plotlyColorscale(max) {
  const steps = 24;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const v = i / steps;
    return [v, colorFor(v * max, max)];
  });
}

function StreetMap({ cells, max, shown, onHover, onUnhover, onClick }) {
  const ref = useRef(null);
  const geojson = useMemo(() => ({ type: "FeatureCollection", features: cells.map(cellPolygon) }), [cells]);
  // Handlers change every render; Plotly's listeners are attached once and read these refs.
  const handlers = useRef({});
  handlers.current = { onHover, onUnhover, onClick };
  const attached = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const squares = {
      type: "choroplethmap",
      geojson,
      featureidkey: "id",
      locations: cells.map(cellKey),
      z: cells.map((r) => Number(r.closures)),
      zmin: 0,
      zmax: Math.max(1, max),
      colorscale: plotlyColorscale(Math.max(1, max)),
      showscale: false,
      marker: { opacity: 0.72, line: { width: 0.4, color: "#ffffff" } },
      hoverinfo: "none", // the details box shows the numbers; "none" still fires hover events
      // Draw above every basemap layer. Plotly's default puts polygons just above the
      // water layer, where CARTO's filled land layers cover them once the tiles load.
      below: "",
    };
    // The hovered or pinned square, drawn on top with a dark outline.
    const outline = shown ? [{
      type: "choroplethmap",
      geojson: { type: "FeatureCollection", features: [cellPolygon(shown)] },
      featureidkey: "id",
      locations: [cellKey(shown)],
      z: [0],
      colorscale: [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0)"]],
      showscale: false,
      marker: { line: { width: 2.5, color: "#111827" } },
      hoverinfo: "skip",
      below: "",
    }] : [];
    // Only add the squares once there is data. A squares trace first drawn with no rows
    // gets a hidden map layer that Plotly doesn't unhide when the rows arrive (seen as
    // a basemap with no squares, depending on load timing); adding the trace fresh
    // always creates a visible layer.
    const traces = cells.length ? [squares, ...outline] : [];
    Plotly.react(el, traces, {
      height: MAP_HEIGHT,
      margin: { l: 0, r: 0, t: 0, b: 0 },
      paper_bgcolor: "rgba(0,0,0,0)",
      map: { style: "carto-positron", ...MAP_VIEW },
      uirevision: "keep-view", // filter changes and hovering don't reset the user's pan/zoom
    }, {
      responsive: true,
      displaylogo: false,
      scrollZoom: false, // the page scrolls normally; zoom with the map's +/- buttons
    }).then(() => {
      // Attach Plotly's event listeners once, after the first draw creates them.
      if (attached.current) return;
      attached.current = true;
      const keyOf = (e) => e && e.points && e.points[0] && e.points[0].location;
      el.on("plotly_hover", (e) => handlers.current.onHover(keyOf(e)));
      el.on("plotly_unhover", () => handlers.current.onUnhover());
      el.on("plotly_click", (e) => handlers.current.onClick(keyOf(e)));
    });
  }, [geojson, cells, max, shown]);

  // Plotly's "responsive" option only follows window resizes; the card also changes
  // width as the layout settles, so resize the map whenever its own box changes.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (el._fullLayout) Plotly.Plots.resize(el);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => ref.current && Plotly.purge(ref.current), []);

  return (
    <div
      ref={ref}
      style={{ width: "100%", height: MAP_HEIGHT, borderRadius: 6, overflow: "hidden" }}
      role="img"
      aria-label="Map of restaurant closures across New York City, in squares about 1 km across"
    />
  );
}

function ClosuresMap({ givens }) {
  const { rows, loading, error } = useQuery({ query: "closures_map", givens });
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);
  const cells = rows || [];
  const max = cells.reduce((m, r) => Math.max(m, Number(r.closures)), 0);
  const byKey = useMemo(() => new Map(cells.map((r) => [cellKey(r), r])), [cells]);
  // A pinned square stays shown until you unpin it or click it again.
  const pinnedCell = pinned ? byKey.get(pinned) || null : null;
  const shown = pinnedCell || hovered;

  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ ...card, flex: "999 1 560px", minWidth: 0 }}>
        <h2 style={{ margin: "0 0 4px", fontSize: 15 }}>Closures Across the City</h2>
        <p style={{ ...muted, margin: "0 0 12px" }}>
          Each square is about 1 km across. Gray squares had inspections but no closures; darker red means more closures. Use the +/− buttons or drag to zoom and pan.
        </p>
        {error ? <p style={{ color: "var(--dash-danger)" }}>{String(error.message || error)}</p> : null}
        {loading && !rows ? <p style={muted}>Loading…</p> : null}
        <StreetMap
          cells={cells}
          max={max}
          shown={shown}
          onHover={(k) => setHovered(byKey.get(k) || null)}
          onUnhover={() => setHovered(null)}
          onClick={(k) => k && setPinned((p) => (p === k ? null : k))}
        />
        <Legend max={max} />
        <UnmappedNote givens={givens} />
      </div>
      {/* One narrow column beside the map: the details box with the ZIP table under it,
          so the map card gets the rest of the width. On narrow screens the column drops
          below the map. */}
      <div style={{
        flex: "1 1 340px", maxWidth: 440, minWidth: 0,
        display: "flex", flexDirection: "column", gap: 16,
      }}>
        <Details cell={shown} pinned={!!pinnedCell} onUnpin={() => setPinned(null)} />
        <TopZips givens={givens} />
      </div>
    </div>
  );
}

// The same borough colors as the Overview page.
const BOROUGH_COLORS = {
  Bronx: "#1f4fa3",
  Brooklyn: "#00796b",
  Manhattan: "#6a1b9a",
  Queens: "#c45a00",
  "Staten Island": "#a01f5a",
};

function RepeatClosures({ givens }) {
  const { rows, loading } = useQuery({ query: "repeat_closures", givens });
  const count = useQuery({ query: "repeat_closures_count", givens });
  const total = count.rows && count.rows[0] ? Number(count.rows[0].restaurants) : null;
  const shown = rows ? rows.length : 0;
  const th = { textAlign: "left", padding: "8px 6px", fontWeight: 600, borderBottom: "1px solid var(--dash-border)", whiteSpace: "nowrap", position: "sticky", top: 0, background: "var(--dash-panel-bg)" };
  const td = { padding: "7px 6px", borderBottom: "1px solid var(--dash-border)" };
  return (
    <section style={card}>
      <h2 style={{ margin: "0 0 4px", fontSize: 15 }}>Repeat Closures</h2>
      <p style={{ ...muted, margin: "0 0 8px" }}>
        {total == null ? "Restaurants closed more than once." : total === 0
          ? "No restaurant was closed more than once with these filters."
          : `${fmt(total)} ${total === 1 ? "restaurant was" : "restaurants were"} closed more than once${
              total > shown ? `; showing the ${shown} with the most closures` : ""}. Each closure counts once, from the day the restaurant was closed until it reopened; failed reopening inspections during a closure ("re-closed") don't count as new closures.`}
      </p>
      {loading && !rows ? <p style={muted}>Loading…</p> : null}
      {shown > 0 ? (
        <div style={{ maxHeight: 420, overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                <th style={th}>Restaurant</th><th style={th}>Borough</th><th style={th}>Cuisine</th>
                <th style={{ ...th, textAlign: "right" }}>Closures</th><th style={th}>Most recent closure</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.camis}>
                  <td style={td}>{r.restaurant}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      {BOROUGH_COLORS[r.restaurant_borough] ? (
                        <span style={{ width: 9, height: 9, borderRadius: "50%", background: BOROUGH_COLORS[r.restaurant_borough], display: "inline-block" }} />
                      ) : null}
                      {r.restaurant_borough}
                    </span>
                  </td>
                  <td style={td}>{r.restaurant_cuisine}</td>
                  <td style={{ ...td, textAlign: "right", fontWeight: 600 }}>{r.closures}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{r.last_closed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function TopZips({ givens }) {
  // Sort by number of closures, or by closure rate (ZIP codes with 200+ inspections).
  const [byRate, setByRate] = useState(false);
  const { rows, loading } = useQuery({ query: byRate ? "closures_by_zip_rate" : "closures_by_zip", givens });
  const toggle = (on) => ({
    border: "1px solid var(--dash-border)", padding: "3px 10px", fontSize: 12, cursor: "pointer",
    background: on ? "var(--dash-accent)" : "transparent", color: on ? "var(--dash-accent-fg, #fff)" : "inherit",
  });
  return (
    <div style={{ ...card, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "0 0 8px" }}>
        <h2 style={{ margin: 0, fontSize: 15 }}>
          {byRate ? "ZIP Codes with the Highest Closure Rate" : "ZIP Codes with the Most Closures"}
        </h2>
        <div role="group" aria-label="Sort ZIP codes by" style={{ display: "inline-flex" }}>
          <button type="button" onClick={() => setByRate(false)} aria-pressed={!byRate}
            style={{ ...toggle(!byRate), borderRadius: "6px 0 0 6px" }}>Most closures</button>
          <button type="button" onClick={() => setByRate(true)} aria-pressed={byRate}
            style={{ ...toggle(byRate), borderRadius: "0 6px 6px 0", borderLeft: "none" }}>Highest rate</button>
        </div>
      </div>
      {loading && !rows ? <p style={muted}>Loading…</p> : null}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ ...muted, fontSize: 12 }}>
            <th style={{ textAlign: "left", padding: "4px", fontWeight: 600 }}>ZIP</th>
            <th style={{ textAlign: "left", padding: "4px", fontWeight: 600 }}>Borough</th>
            <th style={{ textAlign: "right", padding: "4px", fontWeight: 600 }}>Closures</th>
            <th style={{ textAlign: "right", padding: "4px", fontWeight: 600 }} title="Closures as a share of all inspections in the ZIP code">Rate</th>
          </tr>
        </thead>
        <tbody>
          {(rows || []).map((r) => (
            <tr key={r.zip_code + r.borough} style={{ borderTop: "1px solid var(--dash-border)" }}>
              <td style={{ padding: "6px 4px" }}>{r.zip_code}</td>
              <td style={{ padding: "6px 4px", color: "var(--dash-muted)" }}>{r.borough}</td>
              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 600 }}>{r.closures}</td>
              <td
                style={{ padding: "6px 4px", textAlign: "right" }}
                title={`${fmt(r.closures)} of ${fmt(r.inspections)} inspections`}
              >{r.closure_rate == null ? "–" : (Number(r.closure_rate) * 100).toFixed(1) + "%"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ ...muted, fontSize: 12, margin: "8px 0 0" }}>
        Rate = closures as a share of all inspections in that ZIP code.
        {byRate ? " Only ZIP codes with 200 or more inspections, so a few inspections can't make a rate look extreme." : ""}
      </p>
    </div>
  );
}

export default function Dashboard({ dashboard, givens }) {
  // The closures-over-time chart follows the Inspection Date filter: with no date
  // picked it shows the last 24 complete months; with a range picked, every month in it.
  const inPeriod = !!(givens && givens.PERIOD);
  return (
    <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22 }}>{dashboard.title}</h1>
        <p style={{ margin: "4px 0 0", color: "var(--dash-muted)" }}>
          Where, when and why the Health Department closes restaurants, and which ones are closed again and again.
        </p>
      </div>
      <Controls />
      <Summary givens={givens} />
      <ClosuresMap givens={givens} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 16 }}>
        <section style={{ ...card, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <h2 style={{ margin: "0 0 2px", fontSize: 15 }}>Closures over Time</h2>
          <p style={{ ...muted, margin: "0 0 8px" }}>
            {inPeriod
              ? "Each month in the selected Inspection Date range. The current month is left out until it ends."
              : "Last 24 complete months. Pick an Inspection Date range to see other months."}
            {" "}Restaurants that have since gone out of business drop out of the data, so older months look lower than they really were.
          </p>
          <div style={{ marginTop: "auto" }}>{/* chart at the card bottom, so the x-axes line up */}
            <HoverChart spec={closuresOverTime} query={inPeriod ? "closures_by_month_in_period" : "closures_by_month"} givens={givens} />
          </div>
        </section>
        <section style={{ ...card, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 15 }}>Why Restaurants Get Closed</h2>
          <ClosureReasonsNote givens={givens} />
          <div style={{ marginTop: "auto" }}>
            <HoverChart spec={closureReasons} query="closure_reasons" givens={givens} />
          </div>
        </section>
      </div>
      <RepeatClosures givens={givens} />
    </div>
  );
}

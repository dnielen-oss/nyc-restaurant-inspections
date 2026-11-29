import React from "react";
import { Controls, VegaChart, useQuery } from "@malloyyo/dashboard";

// Layout for overview.malloy. Drawn here (not with the built-in chart tags) so that
// letter grades and boroughs have FIXED colors: the built-in charts give the first
// palette color to the tallest bar, so a borough's color changed from chart to chart.

// ── Colors ─────────────────────────────────────────────────────────────────────
// Grades: green = good, amber = middling, red = bad.
// Jewel tones: emerald, topaz, ruby.
const GRADE_COLORS = { A: "#0b6e4f", B: "#c48a00", C: "#9b1b30" };
// Boroughs: one color each, the same in every chart (chosen to stay clear of the
// grade colors).
const BOROUGH_COLORS = {
  // jewel tones: sapphire, jade, amethyst, citrine, garnet
  Bronx: "#1f4fa3",
  Brooklyn: "#00796b",
  Manhattan: "#6a1b9a",
  Queens: "#c45a00",
  "Staten Island": "#a01f5a",
};
const NEUTRAL = "#2e4a8b"; // deep sapphire // charts with no category (months, cuisines)

const colorScale = (map) => ({ domain: Object.keys(map), range: Object.values(map) });

// ── Shared chart settings ──────────────────────────────────────────────────────
const base = {
  width: "container",
  height: 240,
  // resize: true makes Vega re-measure the axis labels when data arrives. <VegaChart>
  // builds each chart before its query returns, so without it the label space stays
  // sized for an empty chart and long labels (cuisines, boroughs, months) get cut off.
  autosize: { type: "fit", contains: "padding", resize: true },
  config: {
    view: { stroke: null },
    axis: { labelColor: "#4b5563", titleColor: "#4b5563", gridColor: "#e5e7eb", domainColor: "#d1d5db", tickColor: "#d1d5db" },
    legend: { disable: true },
  },
};
// month_start arrives as "2025-01-01 00:00:00"; read the date part as a UTC date.
const monthTransform = [{ calculate: "toDate(slice(datum.month_start, 0, 10))", as: "month" }];
const monthX = {
  field: "month", type: "temporal", title: null,
  scale: { type: "utc" }, axis: { format: "%b %Y", labelAngle: -40, tickCount: 8 },
};

const inspectionsByMonth = {
  ...base,
  transform: monthTransform,
  mark: { type: "line", point: true, color: NEUTRAL, tooltip: true },
  encoding: {
    x: monthX,
    y: { field: "inspection_count", type: "quantitative", title: "Inspections", scale: { zero: false } },
    tooltip: [
      { field: "month", type: "temporal", title: "Month", format: "%B %Y", scale: { type: "utc" } },
      { field: "inspection_count", title: "Inspections", format: "," },
    ],
  },
};

const scoreByMonth = {
  ...base,
  transform: monthTransform,
  mark: { type: "line", point: true, color: NEUTRAL, tooltip: true },
  encoding: {
    x: monthX,
    y: { field: "avg_score", type: "quantitative", title: "Average score", scale: { zero: false } },
    tooltip: [
      { field: "month", type: "temporal", title: "Month", format: "%B %Y", scale: { type: "utc" } },
      { field: "avg_score", title: "Average score", format: ".1f" },
    ],
  },
};

const gradesChart = {
  ...base,
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: { field: "grade", type: "nominal", title: "Grade", sort: ["A", "B", "C"], axis: { labelAngle: 0 } },
    y: { field: "inspection_count", type: "quantitative", title: "Inspections" },
    color: { field: "grade", type: "nominal", scale: colorScale(GRADE_COLORS) },
    tooltip: [
      { field: "grade", title: "Grade" },
      { field: "inspection_count", title: "Inspections", format: "," },
    ],
  },
};

// A bar per borough, colored by borough, sorted highest first.
function boroughChart(field, title, format, axisFormat) {
  return {
    ...base,
    mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
    encoding: {
      x: { field: "borough", type: "nominal", title: null, sort: "-y", axis: { labelAngle: 0 } },
      y: { field, type: "quantitative", title, axis: axisFormat ? { format: axisFormat } : {} },
      color: { field: "borough", type: "nominal", scale: colorScale(BOROUGH_COLORS) },
      tooltip: [
        { field: "borough", title: "Borough" },
        { field, title, format },
        { field: "inspection_count", title: "Inspections", format: "," },
      ],
    },
  };
}
const scoreByBorough = boroughChart("avg_score", "Average score", ".1f");
const pestsByBorough = boroughChart("pest_rate", "Pests found", ".1%", ".0%");

const worstCuisines = {
  ...base,
  height: 320,
  mark: { type: "bar", color: NEUTRAL, tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    y: { field: "cuisine", type: "nominal", title: null, sort: "-x" },
    x: { field: "avg_score", type: "quantitative", title: "Average score" },
    tooltip: [
      { field: "cuisine", title: "Cuisine" },
      { field: "avg_score", title: "Average score", format: ".1f" },
      { field: "inspection_count", title: "Inspections", format: "," },
    ],
  },
};

// ── Page pieces ────────────────────────────────────────────────────────────────
const card = {
  background: "var(--dash-panel-bg)",
  border: "1px solid var(--dash-border)",
  borderRadius: "var(--dash-radius)",
  padding: 16,
  minWidth: 0,
};
const muted = { color: "var(--dash-muted)", fontSize: 13 };
const fmt = (n) => (n == null ? "–" : Number(n).toLocaleString("en-US"));
const pct = (n) => (n == null ? "–" : (Number(n) * 100).toFixed(2) + "%");
const one = (n) => (n == null ? "–" : Number(n).toFixed(1));

function Kpis({ givens }) {
  const { rows } = useQuery({ query: "overview", givens });
  const r = rows && rows[0];
  const tiles = [
    ["Inspections", r && fmt(r.inspection_count)],
    ["Restaurants inspected", r && fmt(r.restaurant_count)],
    ["Average score (lower is better)", r && one(r.avg_score)],
    ["Graded A", r && pct(r.grade_a_share)],
    ["Pests found", r && pct(r.pest_rate)],
    ["Closed by inspector", r && pct(r.closure_rate)],
  ];
  return (
    // at most 3 tiles per row (two even rows of 3), fewer on narrow screens
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(max(200px, calc((100% - 32px) / 3)), 1fr))", gap: 16 }}>
      {tiles.map(([label, value]) => (
        <div key={label} style={{ ...card, textAlign: "center" }}>
          <div style={{ ...muted, textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
          <div style={{ fontSize: 30, fontWeight: 600, marginTop: 6 }}>{value || "…"}</div>
        </div>
      ))}
    </div>
  );
}

function Legend({ colors }) {
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "0 0 8px" }}>
      {Object.entries(colors).map(([name, color]) => (
        <span key={name} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--dash-muted)" }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: "inline-block" }} />
          {name}
        </span>
      ))}
    </div>
  );
}

function ChartCard({ title, legend, children }) {
  return (
    <section style={card}>
      <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>{title}</h2>
      {legend ? <Legend colors={legend} /> : null}
      {children}
    </section>
  );
}

function BoroughDot({ name }) {
  const color = BOROUGH_COLORS[name];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      {color ? <span style={{ width: 9, height: 9, borderRadius: "50%", background: color, display: "inline-block" }} /> : null}
      {name}
    </span>
  );
}

function RecentClosures({ givens }) {
  const { rows, loading } = useQuery({ query: "recent_closures", givens });
  const th = { textAlign: "left", padding: "8px 6px", fontWeight: 600, borderBottom: "1px solid var(--dash-border)", whiteSpace: "nowrap" };
  const td = { padding: "7px 6px", borderBottom: "1px solid var(--dash-border)" };
  return (
    <ChartCard title="Most Recent Closures">
      {loading && !rows ? <p style={muted}>Loading…</p> : null}
      <div style={{ maxHeight: 420, overflowY: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={th}>Date</th><th style={th}>Restaurant</th><th style={th}>Borough</th>
              <th style={th}>Cuisine</th><th style={th}>Address</th>
              <th style={{ ...th, textAlign: "right" }}>Score</th><th style={{ ...th, textAlign: "right" }}>Violations</th>
            </tr>
          </thead>
          <tbody>
            {(rows || []).map((r, i) => (
              <tr key={i}>
                <td style={{ ...td, whiteSpace: "nowrap" }}>{r.closed_on}</td>
                <td style={td}>{r.restaurant_name}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}><BoroughDot name={r.borough} /></td>
                <td style={td}>{r.cuisine}</td>
                <td style={td}>{r.address}</td>
                <td style={{ ...td, textAlign: "right" }}>{r.score}</td>
                <td style={{ ...td, textAlign: "right" }}>{r.violations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}

export default function Dashboard({ dashboard, givens }) {
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 16 };
  return (
    <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22 }}>{dashboard.title}</h1>
        <p style={{ margin: "4px 0 0", color: "var(--dash-muted)" }}>
          How clean are NYC restaurants? Inspections, scores, grades and closures, by month, borough and cuisine.
        </p>
      </div>
      <Controls />
      <Kpis givens={givens} />
      <div style={grid}>
        <ChartCard title="Inspections per Month (Last 24 Complete Months)">
          <VegaChart spec={inspectionsByMonth} query="by_month" givens={givens} />
        </ChartCard>
        <ChartCard title="Average Score per Month (Lower Is Better)">
          <VegaChart spec={scoreByMonth} query="by_month" givens={givens} />
        </ChartCard>
        <ChartCard title="Letter Grades Given" legend={GRADE_COLORS}>
          <VegaChart spec={gradesChart} query="grades" givens={givens} />
        </ChartCard>
        <ChartCard title="Average Score by Borough" legend={BOROUGH_COLORS}>
          <VegaChart spec={scoreByBorough} query="by_borough" givens={givens} />
        </ChartCard>
        <ChartCard title="Cuisines with the Worst Average Score (200+ Inspections)">
          <VegaChart spec={worstCuisines} query="worst_cuisines" givens={givens} />
        </ChartCard>
        <ChartCard title="Share of Inspections Finding Pests, by Borough" legend={BOROUGH_COLORS}>
          <VegaChart spec={pestsByBorough} query="by_borough" givens={givens} />
        </ChartCard>
      </div>
      <RecentClosures givens={givens} />
    </div>
  );
}

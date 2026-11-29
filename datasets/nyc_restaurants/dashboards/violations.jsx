import React from "react";
import { Controls, VegaChart, useQuery } from "@malloyyo/dashboard";

// Layout for violations.malloy. Drawn here (not with the built-in chart tags) so that
// severity and pest types have FIXED colors: the built-in charts give the first
// palette color to the tallest bar, so a pest's color changed from chart to chart.

// ── Colors ─────────────────────────────────────────────────────────────────────
// Jewel tones: ruby and emerald.
const SEVERITY_COLORS = { Critical: "#9b1b30", "Not critical": "#0b6e4f" };
// One color per pest, the same in both pest charts (chosen to stay clear of the
// red and green used for severity).
// Jewel tones: amethyst, sapphire, tiger's eye, topaz.
const PEST_COLORS = { Mice: "#6a1b9a", Rats: "#1f4fa3", Roaches: "#7b4a12", Flies: "#c48a00" };
const NEUTRAL = "#2e4a8b"; // deep sapphire // charts with no category

const colorScale = (map) => ({ domain: Object.keys(map), range: Object.values(map) });
const PEST_ORDER = Object.keys(PEST_COLORS);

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

const severityByMonth = {
  ...base,
  // month_start arrives as "2025-01-01 00:00:00"; read the date part as a UTC date.
  transform: [{ calculate: "toDate(slice(datum.month_start, 0, 10))", as: "month" }],
  mark: { type: "line", point: true, tooltip: true },
  encoding: {
    x: {
      field: "month", type: "temporal", title: null,
      scale: { type: "utc" }, axis: { format: "%b %Y", labelAngle: -40, tickCount: 8 },
    },
    y: { field: "violation_count", type: "quantitative", title: "Violations", scale: { zero: false } },
    color: { field: "severity", type: "nominal", scale: colorScale(SEVERITY_COLORS) },
    tooltip: [
      { field: "month", type: "temporal", title: "Month", format: "%B %Y", scale: { type: "utc" } },
      { field: "severity", title: "Severity" },
      { field: "violation_count", title: "Violations", format: "," },
    ],
  },
};

const pestTypes = {
  ...base,
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: { field: "pest_type", type: "nominal", title: null, sort: "-y", axis: { labelAngle: 0 } },
    y: { field: "pest_violation_count", type: "quantitative", title: "Violations" },
    color: { field: "pest_type", type: "nominal", scale: colorScale(PEST_COLORS) },
    tooltip: [
      { field: "pest_type", title: "Pest" },
      { field: "pest_violation_count", title: "Violations", format: "," },
    ],
  },
};

const byWeekday = {
  ...base,
  mark: { type: "bar", color: NEUTRAL, tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: {
      field: "weekday", type: "nominal", title: null, axis: { labelAngle: 0 },
      sort: { field: "weekday_sort", order: "ascending" },
    },
    y: { field: "violation_count", type: "quantitative", title: "Violations" },
    tooltip: [
      { field: "weekday", title: "Day" },
      { field: "violation_count", title: "Violations", format: "," },
    ],
  },
};

const pestsByBorough = {
  ...base,
  // stack the pests in the same order as the legend: Mice, Rats, Roaches, Flies
  transform: [{ calculate: `indexof(${JSON.stringify(PEST_ORDER)}, datum.pest_type)`, as: "pest_order" }],
  mark: { type: "bar", tooltip: true },
  encoding: {
    x: { field: "borough", type: "nominal", title: null, axis: { labelAngle: 0 } },
    y: { field: "pest_violation_count", type: "quantitative", title: "Violations", stack: "zero" },
    color: { field: "pest_type", type: "nominal", scale: colorScale(PEST_COLORS) },
    order: { field: "pest_order", type: "quantitative" },
    tooltip: [
      { field: "borough", title: "Borough" },
      { field: "pest_type", title: "Pest" },
      { field: "pest_violation_count", title: "Violations", format: "," },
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

function Kpis({ givens }) {
  const { rows } = useQuery({ query: "violations_page", givens });
  const r = rows && rows[0];
  const tiles = [
    ["Violations cited", r && fmt(r.violation_count)],
    ["Critical", r && pct(r.critical_share)],
    ["Pest violations", r && fmt(r.pest_violation_count)],
  ];
  return (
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

function Severity({ name }) {
  const color = SEVERITY_COLORS[name];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
      {color ? <span style={{ width: 9, height: 9, borderRadius: "50%", background: color, display: "inline-block" }} /> : null}
      {name}
    </span>
  );
}

function TopViolations({ givens }) {
  const { rows, loading } = useQuery({ query: "top_violations", givens });
  const th = { textAlign: "left", padding: "8px 6px", fontWeight: 600, borderBottom: "1px solid var(--dash-border)", whiteSpace: "nowrap" };
  const td = { padding: "7px 6px", borderBottom: "1px solid var(--dash-border)", verticalAlign: "top" };
  return (
    <ChartCard title="Most Common Violations" legend={SEVERITY_COLORS}>
      {loading && !rows ? <p style={muted}>Loading…</p> : null}
      <div style={{ maxHeight: 420, overflowY: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={th}>Violation</th><th style={th}>Severity</th>
              <th style={{ ...th, textAlign: "right" }}>Times cited</th><th style={{ ...th, textAlign: "right" }}>Restaurants</th>
            </tr>
          </thead>
          <tbody>
            {(rows || []).map((r, i) => (
              <tr key={i}>
                <td style={td}>{r.violation}</td>
                <td style={td}><Severity name={r.severity} /></td>
                <td style={{ ...td, textAlign: "right" }}>{fmt(r.violation_count)}</td>
                <td style={{ ...td, textAlign: "right" }}>{fmt(r.restaurant_count)}</td>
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
          What do inspectors find? The most common violations, how many are critical, and when they're cited.
        </p>
      </div>
      <Controls />
      <Kpis givens={givens} />
      <TopViolations givens={givens} />
      <div style={grid}>
        <ChartCard title="Critical vs. Not Critical Violations per Month (Last 24 Complete Months)" legend={SEVERITY_COLORS}>
          <VegaChart spec={severityByMonth} query="severity_by_month" givens={givens} />
        </ChartCard>
        <ChartCard title="Pest Evidence Found, by Pest" legend={PEST_COLORS}>
          <VegaChart spec={pestTypes} query="pest_types" givens={givens} />
        </ChartCard>
        <ChartCard title="Violations by Day of the Week">
          <VegaChart spec={byWeekday} query="by_weekday" givens={givens} />
        </ChartCard>
        <ChartCard title="Pest Evidence by Borough" legend={PEST_COLORS}>
          <VegaChart spec={pestsByBorough} query="pests_by_borough" givens={givens} />
        </ChartCard>
      </div>
    </div>
  );
}

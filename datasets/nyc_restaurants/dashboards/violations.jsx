import React, { useEffect, useMemo, useRef, useState } from "react";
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

// Layout for violations.malloy. Drawn here (not with the built-in chart tags) so that
// severity and pest types have FIXED colors: the built-in charts give the first
// palette color to the tallest bar, so a pest's color changed from chart to chart.

// ── Colors ─────────────────────────────────────────────────────────────────────
// Jewel tones: ruby and emerald.
const SEVERITY_COLORS = { Critical: "#9b1b30", "Not critical": "#0b6e4f" };
// One color per pest, the same in both pest charts (chosen to stay clear of the
// red and green used for severity).
// Amethyst, jade, crimson, rose: none matches the day-of-week chart's sapphire, and
// the green and red are lighter/brighter than the emerald and ruby used for severity.
// Listed (and drawn) from most to least often found, so legends and bars match.
const PEST_COLORS = { Mice: "#6a1b9a", Flies: "#2a9d8f", Roaches: "#c0392b", Rats: "#e07aa5" };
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

// The pest queries return one column per pest (mice, flies, roaches, rats); this
// folds them into one row per pest with a readable name.
const foldPests = [
  { fold: ["mice", "flies", "roaches", "rats"], as: ["pest_key", "share"] },
  {
    calculate: "datum.pest_key === 'mice' ? 'Mice' : datum.pest_key === 'flies' ? 'Flies' : datum.pest_key === 'roaches' ? 'Roaches' : 'Rats'",
    as: "pest",
  },
];

// Critical and not-critical violations PER INSPECTION each month (raw counts just
// followed the number of inspections).
const severityByMonth = pointTips({
  ...base,
  transform: [
    // month_start arrives as "2025-01-01 00:00:00"; read the date part as a UTC date.
    { calculate: "toDate(slice(datum.month_start, 0, 10))", as: "month" },
    { fold: ["critical_per_inspection", "not_critical_per_inspection"], as: ["severity_key", "per_inspection"] },
    { calculate: "datum.severity_key === 'critical_per_inspection' ? 'Critical' : 'Not critical'", as: "severity" },
  ],
  mark: { type: "line", point: true, tooltip: true },
  encoding: {
    x: {
      field: "month", type: "temporal", title: null,
      scale: { type: "utc" }, axis: { format: "%b %Y", labelAngle: 0, tickCount: 6, labelOverlap: true },
    },
    y: { field: "per_inspection", type: "quantitative", title: "Violations per inspection", scale: { zero: true } },
    color: { field: "severity", type: "nominal", scale: colorScale(SEVERITY_COLORS) },
    tooltip: [
      { field: "month", type: "temporal", title: "Month", format: "%B %Y", scale: { type: "utc" } },
      { field: "severity", title: "Severity" },
      { field: "per_inspection", title: "Per inspection", format: ".2f" },
      { field: "inspections", title: "Inspections", format: "," },
    ],
  },
});

// Share of inspections finding each pest. No legend: the bars are labeled.
const pestTypes = {
  ...base,
  transform: foldPests,
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: { field: "pest", type: "nominal", title: null, sort: PEST_ORDER, axis: { labelAngle: 0 } },
    y: { field: "share", type: "quantitative", title: "Inspections finding it", axis: { format: ".0%" } },
    color: { field: "pest", type: "nominal", scale: colorScale(PEST_COLORS) },
    tooltip: [
      { field: "pest", title: "Pest" },
      { field: "share", title: "Inspections finding it", format: ".1%" },
      { field: "inspections", title: "Inspections", format: "," },
    ],
  },
};

// Violations PER INSPECTION by day of the week (raw counts mostly showed when
// inspectors work).
const byWeekday = {
  ...base,
  mark: { type: "bar", color: NEUTRAL, tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: {
      field: "weekday", type: "nominal", title: null, axis: { labelAngle: 0 },
      sort: { field: "weekday_sort", order: "ascending" },
    },
    y: { field: "violations_per_inspection", type: "quantitative", title: "Violations per inspection" },
    tooltip: [
      { field: "weekday", title: "Day" },
      { field: "violations_per_inspection", title: "Violations per inspection", format: ".2f" },
      { field: "critical_per_inspection", title: "Critical per inspection", format: ".2f" },
      { field: "inspections", title: "Inspections", format: "," },
    ],
  },
};

// Share of inspections finding each pest, per borough, as grouped bars (one bar per
// pest, side by side) so every pest can be compared across boroughs.
const pestsByBorough = {
  ...base,
  transform: foldPests,
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 2 },
  encoding: {
    x: { field: "borough", type: "nominal", title: null, axis: { labelAngle: 0 } },
    xOffset: { field: "pest", type: "nominal", sort: PEST_ORDER },
    y: { field: "share", type: "quantitative", title: "Inspections finding it", axis: { format: ".0%" } },
    color: { field: "pest", type: "nominal", scale: colorScale(PEST_COLORS) },
    tooltip: [
      { field: "borough", title: "Borough" },
      { field: "pest", title: "Pest" },
      { field: "share", title: "Inspections finding it", format: ".1%" },
      { field: "any_pest", title: "Any pest in this borough", format: ".1%" },
      { field: "inspections", title: "Inspections", format: "," },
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

// Cards in a row stretch to the same height; the chart sits at the bottom of each
// card, so paired charts (same height) have their x-axes on the same line even when
// one card has a longer subtitle or a legend.
function ChartCard({ title, note, legend, children }) {
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column" }}>
      <h2 style={{ margin: note ? "0 0 2px" : "0 0 8px", fontSize: 15 }}>{title}</h2>
      {note ? <p style={{ ...muted, margin: "0 0 8px" }}>{note}</p> : null}
      {legend ? <Legend colors={legend} /> : null}
      <div style={{ marginTop: "auto" }}>{children}</div>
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
    <ChartCard
      title="Most Common Violations"
      note={"The violations cited most often; note that “conditions conducive to pests” is classed as not critical, yet across the full dataset it was cited at about 80% of closures, more than any other violation."}
      legend={SEVERITY_COLORS}
    >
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
  // The monthly chart follows the Inspection Date filter: with no date picked it shows
  // the last 24 complete months; with a range picked, every month in it.
  const inPeriod = !!(givens && givens.PERIOD);
  const months = inPeriod
    ? "each complete month in the selected Inspection Date range"
    : "the last 24 complete months (pick an Inspection Date range to see others)";
  // One-sentence subtitles: what each chart shows, and the catch.
  const severityNote = `Critical and not-critical violations found per inspection in ${months}, so the lines show whether inspections are finding more problems, not just whether there were more inspections.`;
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
      {/* Two rows of paired charts: violations over time and by weekday, then the two
          pest charts. Each row is its own grid, so pairs stay together at any width. */}
      <div style={grid}>
        <ChartCard title="Critical vs. Not Critical Violations per Inspection, by Month" note={severityNote} legend={SEVERITY_COLORS}>
          <HoverChart spec={severityByMonth} query={inPeriod ? "severity_by_month_in_period" : "severity_by_month"} givens={givens} />
        </ChartCard>
        <ChartCard
          title="Violations per Inspection, by Day of the Week"
          note="The average number of violations found per inspection on each day; weekend inspections are rare, so those two bars rest on far fewer inspections."
        >
          <HoverChart spec={byWeekday} query="by_weekday" givens={givens} />
        </ChartCard>
      </div>
      <div style={grid}>
        <ChartCard
          title="Inspections Finding Each Pest"
          note="The share of inspections that found evidence of each pest; one inspection can find several."
        >
          <HoverChart spec={pestTypes} query="pest_types" givens={givens} />
        </ChartCard>
        <ChartCard
          title="Inspections Finding Each Pest, by Borough"
          note="The same shares per borough, so boroughs compare fairly regardless of how many restaurants they have (counts made Manhattan look worst only because it has the most)."
          legend={PEST_COLORS}
        >
          <HoverChart spec={pestsByBorough} query="pests_by_borough" givens={givens} />
        </ChartCard>
      </div>
    </div>
  );
}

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
  scale: { type: "utc" }, axis: { format: "%b %Y", labelAngle: 0, tickCount: 6, labelOverlap: true },
};

const inspectionsByMonth = pointTips({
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
});

const scoreByMonth = pointTips({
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
});

const gradesChart = {
  ...base,
  mark: { type: "bar", tooltip: true, cornerRadiusEnd: 3 },
  encoding: {
    x: { field: "grade", type: "nominal", title: null, sort: ["A", "B", "C"], axis: { labelAngle: 0 } },
    y: { field: "inspection_count", type: "quantitative", title: "Inspections" },
    color: { field: "grade", type: "nominal", scale: colorScale(GRADE_COLORS) },
    tooltip: [
      { field: "grade", title: "Grade" },
      { field: "inspection_count", title: "Inspections", format: "," },
    ],
  },
};

// Boroughs as a scatter plot: average score across, share of inspections finding
// pests up, one dot per borough in its color, labeled with its name. (Replaces two
// separate bar charts, one per measure.)
const boroughScatter = {
  ...base,
  height: 320, // same as the cuisine chart beside it, so their x-axes line up
  encoding: {
    x: {
      field: "avg_score", type: "quantitative", title: "Average score (lower is better)",
      scale: { zero: false, padding: 30 }, axis: { format: ".1f", tickCount: 8 },
    },
    y: {
      field: "pest_rate", type: "quantitative", title: "Inspections finding pests",
      scale: { zero: false, padding: 30 }, axis: { format: ".0%" },
    },
  },
  layer: [
    {
      mark: { type: "point", filled: true, size: 260, opacity: 1, stroke: "#ffffff", strokeWidth: 1.5 },
      encoding: {
        color: { field: "borough", type: "nominal", scale: colorScale(BOROUGH_COLORS) },
        tooltip: [
          { field: "borough", title: "Borough" },
          { field: "avg_score", title: "Average score", format: ".1f" },
          { field: "pest_rate", title: "Pests found", format: ".1%" },
          { field: "inspection_count", title: "Inspections", format: "," },
        ],
      },
    },
    {
      mark: { type: "text", dy: -16, fontSize: 12, fontWeight: 600 },
      encoding: {
        text: { field: "borough" },
        color: { field: "borough", type: "nominal", scale: colorScale(BOROUGH_COLORS) },
      },
    },
  ],
};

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

// Cards in a row stretch to the same height; the chart sits at the bottom of each
// card, so charts of the same height in a row have their x-axes on one line even
// when the subtitles above them run to different lengths or one has a legend.
function ChartCard({ title, note, legend, wide, children }) {
  const style = { ...card, display: "flex", flexDirection: "column", ...(wide ? { gridColumn: "1 / -1" } : {}) };
  return (
    <section style={style}>
      <h2 style={{ margin: note ? "0 0 2px" : "0 0 8px", fontSize: 15 }}>{title}</h2>
      {note ? <p style={{ ...muted, margin: "0 0 8px" }}>{note}</p> : null}
      {legend ? <Legend colors={legend} /> : null}
      <div style={{ marginTop: "auto" }}>{children}</div>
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
  // The time charts follow the Inspection Date filter: with no date picked they show
  // the last 24 complete months; with a range picked, every month in it.
  const inPeriod = !!(givens && givens.PERIOD);
  const monthQuery = inPeriod ? "by_month_in_period" : "by_month";
  // One-sentence subtitles: what each chart shows, and the catch.
  const months = inPeriod
    ? "each complete month in the selected Inspection Date range"
    : "the last 24 complete months (pick an Inspection Date range to see others)";
  const inspectionsNote = `How many inspections the Health Department carried out in ${months}; restaurants that have since closed for good drop out of the data, so older months look lower than they were.`;
  const scoreNote = `The average inspection score in ${months}, where lower is cleaner and 13 or less earns an A.`;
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
        <ChartCard title="Inspections per Month" note={inspectionsNote}>
          <HoverChart spec={inspectionsByMonth} query={monthQuery} givens={givens} />
        </ChartCard>
        <ChartCard title="Average Score per Month (Lower Is Better)" note={scoreNote}>
          <HoverChart spec={scoreByMonth} query={monthQuery} givens={givens} />
        </ChartCard>
        <ChartCard
          title="Letter Grades Given"
          note="How many graded inspections ended in an A, B or C; most inspections don't produce a letter grade, so only these three are counted."
          legend={GRADE_COLORS}
        >
          <HoverChart spec={gradesChart} query="grades" givens={givens} />
        </ChartCard>
      </div>
      {/* Its own row, so the borough and cuisine charts always sit side by side
          (stacked only on narrow screens), whatever the width of the row above. */}
      <div style={grid}>
        <ChartCard
          title="Scores and Pests by Borough"
          note="Each dot is a borough: further right means a worse average score, higher up means pests were found at more inspections."
        >
          <HoverChart spec={boroughScatter} query="by_borough" givens={givens} />
        </ChartCard>
        <ChartCard
          title="Cuisines with the Worst Average Score (200+ Inspections)"
          note="The 15 cuisines whose restaurants score worst on average, counting only cuisines with at least 200 inspections so a few bad inspections can't put a small group on the list."
        >
          <HoverChart spec={worstCuisines} query="worst_cuisines" givens={givens} />
        </ChartCard>
      </div>
      <RecentClosures givens={givens} />
    </div>
  );
}

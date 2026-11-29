import React, { useState } from "react";
import { Controls, useQuery } from "@malloyyo/dashboard";

// Layout for closures_map.malloy: the filters, headline numbers, the closures
// heatmap with a details box, and the top ZIP codes. All queries read the same
// filtered source, so everything follows every filter.
//
// The map is drawn as plain SVG squares (not a Vega chart) so that hovering a square
// shows its location and closures right away, and clicking a square keeps it shown.

// The map's frame: NYC's extent, in degrees. 0.43 degrees of latitude and 0.57 of
// longitude are both about 47 km here, so a square plot keeps the city's shape.
const LAT = [40.49, 40.92];
const LON = [-74.26, -73.69];
const CELL_LAT = 0.01;   // must match closures_map.malloy
const CELL_LON = 0.0125;
const SIZE = 560;        // drawing size in px (the SVG scales down on narrow screens)

const xOf = (lon) => ((lon - LON[0]) / (LON[1] - LON[0])) * SIZE;
const yOf = (lat) => SIZE - ((lat - LAT[0]) / (LAT[1] - LAT[0])) * SIZE;
const CELL_W = (CELL_LON / (LON[1] - LON[0])) * SIZE;
const CELL_H = (CELL_LAT / (LAT[1] - LAT[0])) * SIZE;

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
      <div style={{ ...card, width: 260 }}>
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
    <div style={{ ...card, width: 260 }}>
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

function ClosuresMap({ givens }) {
  const { rows, loading, error } = useQuery({ query: "closures_map", givens });
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);
  const cells = rows || [];
  const max = cells.reduce((m, r) => Math.max(m, Number(r.closures)), 0);
  const key = (r) => `${r.lat_cell}|${r.lon_cell}`;
  // A pinned square stays shown until you unpin it or click it again.
  const pinnedCell = pinned ? cells.find((r) => key(r) === pinned) : null;
  const shown = pinnedCell || hovered;

  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={card}>
        <h2 style={{ margin: "0 0 4px", fontSize: 15 }}>Closures Across the City</h2>
        <p style={{ ...muted, margin: "0 0 12px" }}>
          Gray squares had inspections but no closures; darker red means more closures.
        </p>
        {error ? <p style={{ color: "var(--dash-danger)" }}>{String(error.message || error)}</p> : null}
        {loading && !rows ? <p style={muted}>Loading…</p> : null}
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          style={{ width: "100%", maxWidth: SIZE, display: "block" }}
          onMouseLeave={() => setHovered(null)}
          role="img"
          aria-label="Heatmap of restaurant closures across New York City"
        >
          {cells.map((r) => {
            const k = key(r);
            const active = shown && key(shown) === k;
            return (
              <rect
                key={k}
                x={xOf(Number(r.lon_cell))}
                y={yOf(Number(r.lat_cell) + CELL_LAT)}
                width={CELL_W}
                height={CELL_H}
                fill={colorFor(Number(r.closures), max)}
                stroke={active ? "#111827" : "#ffffff"}
                strokeWidth={active ? 2 : 0.5}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHovered(r)}
                onClick={() => setPinned(pinned === k ? null : k)}
              />
            );
          })}
          {/* draw the highlighted square last so its outline sits on top */}
          {shown ? (
            <rect
              x={xOf(Number(shown.lon_cell))}
              y={yOf(Number(shown.lat_cell) + CELL_LAT)}
              width={CELL_W}
              height={CELL_H}
              fill="none"
              stroke="#111827"
              strokeWidth={2}
              pointerEvents="none"
            />
          ) : null}
        </svg>
        <Legend max={max} />
        <UnmappedNote givens={givens} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Details cell={shown} pinned={!!pinnedCell} onUnpin={() => setPinned(null)} />
        <TopZips givens={givens} />
      </div>
    </div>
  );
}

function TopZips({ givens }) {
  const { rows, loading } = useQuery({ query: "closures_by_zip", givens });
  return (
    <div style={{ ...card, width: 260 }}>
      <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>ZIP Codes with the Most Closures</h2>
      {loading && !rows ? <p style={muted}>Loading…</p> : null}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <tbody>
          {(rows || []).map((r) => (
            <tr key={r.zip_code + r.borough} style={{ borderTop: "1px solid var(--dash-border)" }}>
              <td style={{ padding: "6px 4px" }}>{r.zip_code}</td>
              <td style={{ padding: "6px 4px", color: "var(--dash-muted)" }}>{r.borough}</td>
              <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 600 }}>{r.closures}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Dashboard({ dashboard, givens }) {
  return (
    <div style={{ padding: "16px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22 }}>{dashboard.title}</h1>
        <p style={{ margin: "4px 0 0", color: "var(--dash-muted)" }}>
          Where does the Health Department close restaurants? Each square is about 1 km across.
        </p>
      </div>
      <Controls />
      <Summary givens={givens} />
      <ClosuresMap givens={givens} />
    </div>
  );
}

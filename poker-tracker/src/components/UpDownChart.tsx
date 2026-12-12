import React from "react";
import type { SessionPoint } from "../utils/analytics";
import { formatCurrency } from "../utils/settlements";

type Props = {
  points: SessionPoint[];
  playerName: string;
  mode?: "cumulative" | "session";
};

export default function UpDownChart({ points, playerName, mode = "cumulative" }: Props) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div
        style={{
          height: 220,
          display: "grid",
          placeItems: "center",
          color: "var(--ink-muted)",
          fontSize: 14,
        }}
      >
        No sessions recorded for {playerName} in this timeframe.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padL = 58;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = points.map((p) => (mode === "cumulative" ? p.cumulativeNet : p.net));
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const span = Math.max(10, rawMax - rawMin);
  const yMin = rawMin - span * 0.1;
  const yMax = rawMax + span * 0.1;
  const yRange = yMax - yMin || 1;

  const toY = (val: number) => padT + ((yMax - val) / yRange) * plotH;
  const zeroY = toY(0);

  const toX = (idx: number) => {
    if (points.length === 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };

  // Y-axis ticks (min, 0, max)
  const yTicks = Array.from(new Set([Math.round(yMax), 0, Math.round(yMin)])).sort((a, b) => b - a);

  const lastVal = values[values.length - 1];
  const lineColor = lastVal >= 0 ? "var(--up)" : "var(--down)";

  // Build SVG path for cumulative line
  const linePath = points
    .map((p, i) => {
      const x = toX(i);
      const y = toY(p.cumulativeNet);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  const areaPath =
    points.length > 1
      ? `${linePath} L ${toX(points.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} Z`
      : "";

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div style={{ position: "relative" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        role="img"
        aria-label={`${playerName} ${mode === "cumulative" ? "cumulative up/downs" : "per-session"} chart`}
      >
        {/* Horizontal gridlines & labels */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          const isZero = tick === 0;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={isZero ? "var(--border-strong)" : "var(--border)"}
                strokeWidth={isZero ? 1.5 : 1}
                strokeDasharray={isZero ? undefined : "3 3"}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fontFamily="var(--font-mono)"
                fill={isZero ? "var(--ink-secondary)" : "var(--ink-muted)"}
              >
                {formatCurrency(tick)}
              </text>
            </g>
          );
        })}

        {mode === "cumulative" ? (
          <>
            {areaPath && (
              <path
                d={areaPath}
                fill={lastVal >= 0 ? "rgba(5, 150, 105, 0.10)" : "rgba(220, 38, 38, 0.10)"}
              />
            )}
            {points.length > 1 && (
              <path
                d={linePath}
                fill="none"
                stroke={lineColor}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {points.map((p, i) => {
              const x = toX(i);
              const y = toY(p.cumulativeNet);
              const isPos = p.cumulativeNet >= 0;
              const isHover = hoverIdx === i;
              return (
                <g key={p.gameId + i}>
                  <circle
                    cx={x}
                    cy={y}
                    r={isHover ? 6 : 4}
                    fill="#fff"
                    stroke={isPos ? "var(--up)" : "var(--down)"}
                    strokeWidth={2.5}
                  />
                  {/* Invisible wider hit target */}
                  <circle
                    cx={x}
                    cy={y}
                    r={16}
                    fill="transparent"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                  />
                </g>
              );
            })}
          </>
        ) : (
          /* Per-session Up/Down bars */
          points.map((p, i) => {
            const slotW = plotW / Math.max(points.length, 1);
            const barW = Math.min(34, Math.max(8, slotW * 0.58));
            const cx = points.length === 1 ? padL + plotW / 2 : padL + slotW * (i + 0.5);
            const yVal = toY(p.net);
            const top = Math.min(zeroY, yVal);
            const barH = Math.max(2, Math.abs(yVal - zeroY));
            const isPos = p.net >= 0;
            const isHover = hoverIdx === i;

            return (
              <g
                key={p.gameId + i}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={cx - barW / 2}
                  y={top}
                  width={barW}
                  height={barH}
                  rx={3}
                  fill={isPos ? "var(--up)" : "var(--down)"}
                  opacity={isHover ? 1 : 0.85}
                />
              </g>
            );
          })
        )}

        {/* X-axis first & last date labels */}
        <text
          x={padL}
          y={height - 8}
          textAnchor="start"
          fontSize="11"
          fill="var(--ink-muted)"
          fontFamily="var(--font-mono)"
        >
          {points[0].date}
        </text>
        {points.length > 1 && (
          <text
            x={width - padR}
            y={height - 8}
            textAnchor="end"
            fontSize="11"
            fill="var(--ink-muted)"
            fontFamily="var(--font-mono)"
          >
            {points[points.length - 1].date}
          </text>
        )}
      </svg>

      {/* Hover Tooltip Bar */}
      <div
        style={{
          marginTop: 8,
          minHeight: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          padding: "6px 10px",
          borderRadius: "var(--radius-sm)",
          background: "var(--surface-subtle)",
          border: "1px solid var(--border)",
          fontSize: 13,
        }}
      >
        {hovered ? (
          <>
            <span>
              <strong className="mono">{hovered.date}</strong>
              {hovered.title ? <span className="text-muted"> • {hovered.title}</span> : null}
            </span>
            <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <span>
                Buy-in: <strong className="mono">{formatCurrency(hovered.buyIn)}</strong>
              </span>
              <span>
                Session:{" "}
                <strong className={`mono ${hovered.net >= 0 ? "text-up" : "text-down"}`}>
                  {formatCurrency(hovered.net, { signed: true })}
                </strong>
              </span>
              <span>
                Cumulative:{" "}
                <strong className={`mono ${hovered.cumulativeNet >= 0 ? "text-up" : "text-down"}`}>
                  {formatCurrency(hovered.cumulativeNet, { signed: true })}
                </strong>
              </span>
            </span>
          </>
        ) : (
          <span className="text-muted">
            Hover over a data point to inspect session buy-in, up/down, and cumulative P/L.
          </span>
        )}
      </div>
    </div>
  );
}

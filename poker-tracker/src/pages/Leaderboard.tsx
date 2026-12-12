import React from "react";
import Layout from "../components/Layout";
import UpDownChart from "../components/UpDownChart";
import { readAllGames, type Game } from "../utils/storage";
import {
  computePlayerStats,
  filterGamesByTimeframe,
  formatDuration,
  type PlayerStats,
  type Timeframe,
} from "../utils/analytics";
import { formatCurrency } from "../utils/settlements";

type SortKey =
  | "name"
  | "gamesCount"
  | "totalMinutes"
  | "winRate"
  | "totalBuyIn"
  | "totalNet"
  | "hourlyRate"
  | "roiPct";
type SortDir = "asc" | "desc";

export default function Leaderboard() {
  const [games] = React.useState<Game[]>(() => readAllGames());
  const [timeframe, setTimeframe] = React.useState<Timeframe>("all");
  const [sortKey, setSortKey] = React.useState<SortKey>("totalNet");
  const [sortDir, setSortDir] = React.useState<SortDir>("desc");
  const [selectedName, setSelectedName] = React.useState<string | null>(null);
  const [chartMode, setChartMode] = React.useState<"cumulative" | "session">("cumulative");

  const filteredGames = React.useMemo(
    () => filterGamesByTimeframe(games, timeframe),
    [games, timeframe]
  );

  const rows = React.useMemo(() => {
    const stats = computePlayerStats(filteredGames);
    return sortRows(stats, sortKey, sortDir);
  }, [filteredGames, sortKey, sortDir]);

  const selectedPlayer = React.useMemo(
    () => rows.find((r) => r.name === selectedName) || null,
    [rows, selectedName]
  );

  const onHeaderClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  };

  const applyPreset = (key: SortKey) => {
    setSortKey(key);
    setSortDir("desc");
  };

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">Leaderboards &amp; Player Stats</h1>
            <p className="page-subtitle">
              Rank by net profit, ROI %, total buy-ins, games played, or hourly rate. Tap a player for their up/down chart.
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Timeframe filter">
            {(
              [
                ["all", "All Time"],
                ["ytd", "YTD"],
                ["90d", "90 Days"],
                ["30d", "30 Days"],
              ] as [Timeframe, string][]
            ).map(([tf, label]) => (
              <button
                key={tf}
                type="button"
                className={`segmented-btn ${timeframe === tf ? "active" : ""}`}
                onClick={() => setTimeframe(tf)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Leaderboard Presets */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="text-muted" style={{ fontSize: 12, fontWeight: 600 }}>
            Rank by:
          </span>
          {(
            [
              ["totalNet", "Most Up ($)"],
              ["roiPct", "Highest ROI (%)"],
              ["totalBuyIn", "Most Bought In ($)"],
              ["gamesCount", "Most Games"],
              ["hourlyRate", "Best $/hr"],
            ] as [SortKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${sortKey === key && sortDir === "desc" ? "btn-primary" : ""}`}
              onClick={() => applyPreset(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {selectedPlayer && (
          <div className="card stack-md">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>
                  {selectedPlayer.name} — Historical Up/Downs
                </h2>
                <span className="text-muted" style={{ fontSize: 13 }}>
                  Best: <strong className="text-up mono">{formatCurrency(selectedPlayer.bestSession, { signed: true })}</strong>
                  {" • "}
                  Worst: <strong className="text-down mono">{formatCurrency(selectedPlayer.worstSession, { signed: true })}</strong>
                  {selectedPlayer.totalMinutes > 0
                    ? ` • Time: ${formatDuration(selectedPlayer.totalMinutes)}`
                    : ""}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-btn ${chartMode === "cumulative" ? "active" : ""}`}
                    onClick={() => setChartMode("cumulative")}
                  >
                    Cumulative
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${chartMode === "session" ? "active" : ""}`}
                    onClick={() => setChartMode("session")}
                  >
                    Per Session
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setSelectedName(null)}
                >
                  Close
                </button>
              </div>
            </div>

            <UpDownChart
              points={selectedPlayer.timeline}
              playerName={selectedPlayer.name}
              mode={chartMode}
            />
          </div>
        )}

        <div className="card">
          {rows.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>
              No player data for this timeframe. Play and save sessions to populate the leaderboard.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <Th label="Player" sortKey="name" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} />
                    <Th label="Games" sortKey="gamesCount" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="Time" sortKey="totalMinutes" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="Win %" sortKey="winRate" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="Total Buy-In" sortKey="totalBuyIn" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="Net Up/Down" sortKey="totalNet" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="$/hr" sortKey="hourlyRate" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <Th label="ROI %" sortKey="roiPct" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                    <th className="right">Streak</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const isSelected = selectedName === r.name;
                    return (
                      <tr
                        key={r.name}
                        onClick={() => setSelectedName(isSelected ? null : r.name)}
                        style={{
                          cursor: "pointer",
                          background: isSelected ? "var(--accent-soft)" : undefined,
                        }}
                      >
                        <td>
                          <strong>{r.name}</strong>
                        </td>
                        <td className="right mono">{r.gamesCount}</td>
                        <td className="right mono text-muted">{formatDuration(r.totalMinutes)}</td>
                        <td className="right mono">{r.winRate.toFixed(0)}%</td>
                        <td className="right mono">{formatCurrency(r.totalBuyIn)}</td>
                        <td className="right mono">
                          <span className={r.totalNet >= 0 ? "text-up" : "text-down"}>
                            {formatCurrency(r.totalNet, { signed: true })}
                          </span>
                        </td>
                        <td className="right mono">
                          {r.hourlyRate === null ? (
                            <span className="text-muted">—</span>
                          ) : (
                            <span className={r.hourlyRate >= 0 ? "text-up" : "text-down"}>
                              {formatCurrency(r.hourlyRate, { signed: true })}/h
                            </span>
                          )}
                        </td>
                        <td className="right mono">
                          <span className={r.roiPct >= 0 ? "text-up" : "text-down"}>
                            {r.roiPct >= 0 ? "+" : ""}
                            {r.roiPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="right">
                          <span
                            className={`badge ${
                              r.currentStreak.type === "W"
                                ? "badge-up"
                                : r.currentStreak.type === "L"
                                ? "badge-down"
                                : "badge-neutral"
                            }`}
                          >
                            {r.currentStreak.count}
                            {r.currentStreak.type}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

function sortRows(rows: PlayerStats[], key: SortKey, dir: SortDir): PlayerStats[] {
  const mult = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    switch (key) {
      case "name":
        return mult * a.name.localeCompare(b.name);
      case "gamesCount":
        return mult * (a.gamesCount - b.gamesCount);
      case "totalMinutes":
        return mult * (a.totalMinutes - b.totalMinutes);
      case "winRate":
        return mult * (a.winRate - b.winRate);
      case "totalBuyIn":
        return mult * (a.totalBuyIn - b.totalBuyIn);
      case "totalNet":
        return mult * (a.totalNet - b.totalNet);
      case "hourlyRate":
        return mult * ((a.hourlyRate ?? -999999) - (b.hourlyRate ?? -999999));
      case "roiPct":
        return mult * (a.roiPct - b.roiPct);
      default:
        return 0;
    }
  });
}

function Th(props: {
  label: string;
  sortKey: SortKey;
  currKey: SortKey;
  dir: SortDir;
  onClick: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const isActive = props.currKey === props.sortKey;
  return (
    <th
      onClick={() => props.onClick(props.sortKey)}
      title={`Sort by ${props.label}`}
      className={props.align === "right" ? "right" : undefined}
      style={{ cursor: "pointer", userSelect: "none" }}
    >
      {props.label}{" "}
      <span style={{ opacity: isActive ? 1 : 0.3 }}>
        {isActive ? (props.dir === "asc" ? "▲" : "▼") : "↕"}
      </span>
    </th>
  );
}
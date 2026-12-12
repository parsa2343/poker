import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import UpDownChart from "../components/UpDownChart";
import { readAllGames, loadSampleGames, type Game } from "../utils/storage";
import {
  computeGlobalSummary,
  computePlayerStats,
  filterGamesByTimeframe,
  formatDuration,
  type Timeframe,
} from "../utils/analytics";
import { formatCurrency } from "../utils/settlements";

export default function Home() {
  const navigate = useNavigate();
  const [games, setGames] = React.useState<Game[]>(() => readAllGames());
  const [timeframe, setTimeframe] = React.useState<Timeframe>("all");
  const [selectedPlayer, setSelectedPlayer] = React.useState<string>("");
  const [chartMode, setChartMode] = React.useState<"cumulative" | "session">("cumulative");

  const reload = () => setGames(readAllGames());

  const filteredGames = React.useMemo(
    () => filterGamesByTimeframe(games, timeframe),
    [games, timeframe]
  );

  const summary = React.useMemo(() => computeGlobalSummary(filteredGames), [filteredGames]);

  const playerStats = React.useMemo(() => {
    const stats = computePlayerStats(filteredGames);
    return stats.sort((a, b) => b.totalNet - a.totalNet);
  }, [filteredGames]);

  React.useEffect(() => {
    if (playerStats.length === 0) {
      setSelectedPlayer("");
      return;
    }
    const stillExists = playerStats.some((p) => p.name === selectedPlayer);
    if (!stillExists) {
      setSelectedPlayer(playerStats[0].name);
    }
  }, [playerStats, selectedPlayer]);

  const activePlayer = React.useMemo(
    () => playerStats.find((p) => p.name === selectedPlayer) || null,
    [playerStats, selectedPlayer]
  );

  const handleLoadSamples = () => {
    loadSampleGames();
    reload();
  };

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">Performance &amp; Up/Downs</h1>
            <p className="page-subtitle">
              Track cumulative profit/loss, session swings, and settle who pays who.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              id="home-btn-calculator"
              className="btn"
              onClick={() => navigate("/calculator")}
            >
              Settle Up Calculator
            </button>
            <button
              id="home-btn-new-game"
              className="btn btn-primary"
              onClick={() => navigate("/new")}
            >
              + New Game
            </button>
          </div>
        </div>

        {games.length === 0 ? (
          <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>No poker sessions recorded yet</h2>
            <p className="text-muted" style={{ maxWidth: 480, margin: "0 auto 20px" }}>
              Start tracking a live game, use the standalone Settle Up calculator to find who
              pays who, or load sample games to preview historical up/downs.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button className="btn btn-primary" onClick={() => navigate("/new")}>
                + Start New Game
              </button>
              <button className="btn" onClick={() => navigate("/calculator")}>
                Open Settle Up Calculator
              </button>
              <button id="home-btn-sample" className="btn" onClick={handleLoadSamples}>
                Load Sample Data
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Timeframe Filter + Global KPIs */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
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
              <span className="text-muted" style={{ fontSize: 13 }}>
                Showing <strong>{filteredGames.length}</strong> session
                {filteredGames.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Sessions Played</div>
                <div className="kpi-value">{summary.totalGames}</div>
                <div className="kpi-sub">
                  {summary.uniquePlayers} players
                  {summary.totalMinutes > 0 ? ` • ${formatDuration(summary.totalMinutes)}` : ""}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Total Table Volume</div>
                <div className="kpi-value">{formatCurrency(summary.totalVolume)}</div>
                <div className="kpi-sub">Avg {formatCurrency(summary.avgPot)} / session</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Top Performer</div>
                <div className="kpi-value">
                  {playerStats[0] ? (
                    <span className={playerStats[0].totalNet >= 0 ? "text-up" : "text-down"}>
                      {formatCurrency(playerStats[0].totalNet, { signed: true })}
                    </span>
                  ) : (
                    "—"
                  )}
                </div>
                <div className="kpi-sub">{playerStats[0]?.name || "No data"}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Unpaid Settlements</div>
                <div className="kpi-value">
                  {summary.unpaidTransfersCount > 0 ? (
                    <span style={{ color: "var(--warn)" }}>
                      {formatCurrency(summary.unpaidVolume)}
                    </span>
                  ) : (
                    <span className="text-up">$0</span>
                  )}
                </div>
                <div className="kpi-sub">
                  {summary.unpaidTransfersCount} pending transfer
                  {summary.unpaidTransfersCount === 1 ? "" : "s"}
                </div>
              </div>
            </div>

            {/* Player Up/Downs Chart Card */}
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 14,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h2 className="card-title" style={{ margin: 0 }}>
                    Player Up/Downs
                  </h2>
                  <select
                    id="home-player-select"
                    aria-label="Select player for up/downs chart"
                    className="input"
                    style={{ width: "auto", minWidth: 160, padding: "6px 10px" }}
                    value={selectedPlayer}
                    onChange={(e) => setSelectedPlayer(e.target.value)}
                  >
                    {playerStats.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name} ({formatCurrency(p.totalNet, { signed: true })})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="segmented" role="group" aria-label="Chart mode">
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
              </div>

              {activePlayer ? (
                <>
                  <UpDownChart
                    points={activePlayer.timeline}
                    playerName={activePlayer.name}
                    mode={chartMode}
                  />

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                      gap: 10,
                      marginTop: 14,
                      paddingTop: 14,
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div className="kpi-label">Net Up/Down</div>
                      <div
                        className={`mono ${activePlayer.totalNet >= 0 ? "text-up" : "text-down"}`}
                        style={{ fontSize: 17, marginTop: 2 }}
                      >
                        {formatCurrency(activePlayer.totalNet, { signed: true })}
                      </div>
                    </div>
                    <div>
                      <div className="kpi-label">Win Rate</div>
                      <div className="mono" style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>
                        {activePlayer.winRate.toFixed(0)}% ({activePlayer.winsCount}W–
                        {activePlayer.lossesCount}L)
                      </div>
                    </div>
                    <div>
                      <div className="kpi-label">ROI</div>
                      <div
                        className={`mono ${activePlayer.roiPct >= 0 ? "text-up" : "text-down"}`}
                        style={{ fontSize: 17, marginTop: 2 }}
                      >
                        {activePlayer.roiPct >= 0 ? "+" : ""}
                        {activePlayer.roiPct.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="kpi-label">Best Up</div>
                      <div className="mono text-up" style={{ fontSize: 17, marginTop: 2 }}>
                        {formatCurrency(activePlayer.bestSession, { signed: true })}
                      </div>
                    </div>
                    <div>
                      <div className="kpi-label">Worst Down</div>
                      <div className="mono text-down" style={{ fontSize: 17, marginTop: 2 }}>
                        {formatCurrency(activePlayer.worstSession, { signed: true })}
                      </div>
                    </div>
                    <div>
                      <div className="kpi-label">Streak</div>
                      <div className="mono" style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>
                        {activePlayer.currentStreak.count}
                        {activePlayer.currentStreak.type}
                      </div>
                    </div>
                    {activePlayer.hourlyRate !== null && (
                      <div>
                        <div className="kpi-label">Hourly ($/hr)</div>
                        <div
                          className={`mono ${activePlayer.hourlyRate >= 0 ? "text-up" : "text-down"}`}
                          style={{ fontSize: 17, marginTop: 2 }}
                        >
                          {formatCurrency(activePlayer.hourlyRate, { signed: true })}/h
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-muted">No player data in this timeframe.</p>
              )}
            </div>

            {/* Recent Sessions */}
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <h2 className="card-title" style={{ margin: 0 }}>
                  Recent Sessions
                </h2>
                <button className="btn btn-sm" onClick={() => navigate("/history")}>
                  View All History
                </button>
              </div>

              {filteredGames.length === 0 ? (
                <p className="text-muted" style={{ margin: 0 }}>
                  No sessions in this timeframe.
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Session</th>
                        <th className="right">Players</th>
                        <th className="right">Total Pot</th>
                        <th>Biggest Winner</th>
                        <th>Settlements</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredGames.slice(0, 5).map((g) => {
                        const pot = g.players.reduce((a, p) => a + p.buyIn, 0);
                        const sorted = [...g.players].sort(
                          (a, b) => b.final - b.buyIn - (a.final - a.buyIn)
                        );
                        const top = sorted[0];
                        const topNet = top ? top.final - top.buyIn : 0;
                        const unpaid = g.settlements.filter((s) => !s.paid).length;

                        return (
                          <tr
                            key={g.id}
                            style={{ cursor: "pointer" }}
                            onClick={() => navigate(`/history/${encodeURIComponent(g.id)}`)}
                          >
                            <td className="mono">{g.date}</td>
                            <td>
                              <strong>{g.title || "Cash Game"}</strong>
                            </td>
                            <td className="right mono">{g.players.length}</td>
                            <td className="right mono">{formatCurrency(pot)}</td>
                            <td>
                              {top ? (
                                <span>
                                  {top.name}{" "}
                                  <span className={`mono ${topNet >= 0 ? "text-up" : "text-down"}`}>
                                    ({formatCurrency(topNet, { signed: true })})
                                  </span>
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td>
                              {g.settlements.length === 0 ? (
                                <span className="badge badge-neutral">Even</span>
                              ) : unpaid === 0 ? (
                                <span className="badge badge-up">All Paid</span>
                              ) : (
                                <span className="badge badge-warn">{unpaid} Unpaid</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
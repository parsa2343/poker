import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import Layout from "../components/Layout";
import { readGameById, updateGameById, type Game } from "../utils/storage";
import {
  formatCurrency,
  formatSettlementsText,
  toCents,
  fromCents,
} from "../utils/settlements";
import { formatDuration } from "../utils/analytics";

export default function GameDetails() {
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const [game, setGame] = React.useState<Game | null>(() => readGameById(id));
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    setGame(readGameById(id));
  }, [id]);

  if (!game) {
    return (
      <Layout>
        <div className="card">
          <h1 className="page-title">Session Not Found</h1>
          <p className="text-muted">The session with ID &quot;{id}&quot; was not found.</p>
          <button className="btn" onClick={() => navigate("/history")}>
            ← Back to History
          </button>
        </div>
      </Layout>
    );
  }

  const totalBuy = fromCents(game.players.reduce((a, p) => a + toCents(p.buyIn), 0));
  const totalFin = fromCents(game.players.reduce((a, p) => a + toCents(p.final), 0));
  const sortedPlayers = [...game.players].sort(
    (a, b) => b.final - b.buyIn - (a.final - a.buyIn)
  );

  const togglePaid = (idx: number) => {
    const res = updateGameById(game.id, (prev) => ({
      ...prev,
      settlements: prev.settlements.map((s, i) =>
        i === idx ? { ...s, paid: !s.paid } : s
      ),
    }));
    if ("ok" in res) {
      setGame(res.game);
    }
  };

  const handleCopy = async () => {
    const text = formatSettlementsText(
      game.settlements,
      `${game.title || "Poker Settlement"} (${game.date})`
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      prompt("Copy settlement summary:", text);
    }
  };

  const unpaidCount = game.settlements.filter((s) => !s.paid).length;

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">{game.title || "Cash Game Session"}</h1>
            <p className="page-subtitle mono">
              {game.date}
              {game.durationMinutes ? ` • ${formatDuration(game.durationMinutes)}` : ""}
              {` • ID: ${game.id}`}
            </p>
          </div>
          <button className="btn" onClick={() => navigate("/history")}>
            ← Back to History
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 16,
            alignItems: "start",
          }}
        >
          {/* Players Table */}
          <div className="card">
            <h2 className="card-title">Player Results</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th className="right">Buy-In</th>
                    <th className="right">Final</th>
                    <th className="right">Up/Down</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedPlayers.map((p, i) => {
                    const net = fromCents(toCents(p.final) - toCents(p.buyIn));
                    return (
                      <tr key={i}>
                        <td>
                          <strong>{p.name}</strong>
                        </td>
                        <td className="right mono">{formatCurrency(p.buyIn)}</td>
                        <td className="right mono">{formatCurrency(p.final)}</td>
                        <td className="right mono">
                          <span className={net > 0 ? "text-up" : net < 0 ? "text-down" : "text-muted"}>
                            {formatCurrency(net, { signed: true })}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>
                      <strong>Totals</strong>
                    </td>
                    <td className="right mono">
                      <strong>{formatCurrency(totalBuy)}</strong>
                    </td>
                    <td className="right mono">
                      <strong>{formatCurrency(totalFin)}</strong>
                    </td>
                    <td className="right mono">
                      <strong>{formatCurrency(totalFin - totalBuy, { signed: true })}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Settlements Card */}
          <div className="card stack-md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                Who Pays Who
              </h2>
              {game.settlements.length > 0 && (
                unpaidCount === 0 ? (
                  <span className="badge badge-up">All Paid</span>
                ) : (
                  <span className="badge badge-warn">{unpaidCount} Unpaid</span>
                )
              )}
            </div>

            {game.settlements.length === 0 ? (
              <p className="text-muted" style={{ margin: 0 }}>
                No transfers needed.
              </p>
            ) : (
              <div className="stack-md" style={{ gap: 8 }}>
                {game.settlements.map((s, i) => (
                  <label
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      background: s.paid ? "var(--up-bg)" : "var(--surface-subtle)",
                      cursor: "pointer",
                      textDecoration: s.paid ? "line-through" : "none",
                      opacity: s.paid ? 0.8 : 1,
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <input
                        type="checkbox"
                        checked={!!s.paid}
                        onChange={() => togglePaid(i)}
                      />
                      <span>
                        <strong>{s.from}</strong> <span className="text-muted">pays</span>{" "}
                        <strong>{s.to}</strong>
                      </span>
                    </span>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {formatCurrency(s.amount)}
                    </span>
                  </label>
                ))}
              </div>
            )}

            <div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={game.settlements.length === 0}
                onClick={handleCopy}
              >
                {copied ? "Copied!" : "Copy Settlement Summary"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
import React from "react";
import { useNavigate } from "react-router-dom";
import { listGames, readGameById } from "../utils/storage";
import "./leaderboard.css"; // attach the stylesheet

type PlayerRow = {
  name: string;
  totalBuyIn: number;
  totalNet: number;
  gamesCount: number;
  pctProfit: number;
};

type SortKey = "name" | "totalBuyIn" | "totalNet" | "pctProfit" | "gamesCount";
type SortDir = "asc" | "desc";

export default function Leaderboard() {
  const navigate = useNavigate();
  const [rows, setRows] = React.useState<PlayerRow[]>([]);
  const [sortKey, setSortKey] = React.useState<SortKey>("totalNet");
  const [sortDir, setSortDir] = React.useState<SortDir>("desc");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      const index = listGames();
      const agg = new Map<string, { buy: number; net: number; games: number }>();

      for (const item of index) {
        const game = readGameById(item.id);
        if (!game?.players) continue;

        for (const p of game.players) {
          const name = String(p?.name ?? "").trim();
          if (!name) continue;
          const buy = Number(p?.buyIn || 0);
          const fin = Number(p?.final || 0);
          const net = fin - buy;

          const curr = agg.get(name) || { buy: 0, net: 0, games: 0 };
          curr.buy += buy;
          curr.net += net;
          curr.games += 1;
          agg.set(name, curr);
        }
      }

      const result: PlayerRow[] = Array.from(agg.entries()).map(([name, v]) => ({
        name,
        totalBuyIn: v.buy,
        totalNet: v.net,
        gamesCount: v.games,
        pctProfit: v.buy > 0 ? (v.net / v.buy) * 100 : 0,
      }));

      setRows(sortRows(result, sortKey, sortDir));
    } catch (e: any) {
      setError(e?.message || "Failed to build leaderboard.");
    }
  }, []);

  React.useEffect(() => {
    setRows((prev) => sortRows([...prev], sortKey, sortDir));
  }, [sortKey, sortDir]);

  const onHeaderClick = (key: SortKey) => {
    setSortKey((curr) => {
      if (curr === key) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return curr;
      } else {
        setSortDir(key === "name" ? "asc" : "desc");
        return key;
      }
    });
  };

  return (
    <div className="leaderboard-container">
      <div className="leaderboard-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="leaderboard-title">Leaderboards</h2>
          <button className="leaderboard-btn-secondary" onClick={() => navigate("/")}>Back</button>
        </div>

        {error && <div className="leaderboard-error"><strong>Error:</strong> {error}</div>}

        {rows.length === 0 ? (
          <p className="leaderboard-muted">No data yet. Play and save some games to see the leaderboard.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="leaderboard-table">
              <thead>
                <tr>
                  <Th label="Player" sortKey="name" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} />
                  <Th label="Total Buy-In ($)" sortKey="totalBuyIn" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                  <Th label="Total Winnings/Losses ($)" sortKey="totalNet" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                  <Th label="Profit %" sortKey="pctProfit" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                  <Th label="# Games" sortKey="gamesCount" currKey={sortKey} dir={sortDir} onClick={onHeaderClick} align="right" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="leaderboard-td">{r.name}</td>
                    <td className="leaderboard-td" style={{ textAlign: "right" }}>${r.totalBuyIn}</td>
                    <td className="leaderboard-td" style={{ textAlign: "right" }}>
                      <span className={r.totalNet >= 0 ? "leaderboard-net-pos" : "leaderboard-net-neg"}>
                        {r.totalNet >= 0 ? "+" : ""}${r.totalNet}
                      </span>
                    </td>
                    <td className="leaderboard-td" style={{ textAlign: "right" }}>
                      <span className={r.pctProfit >= 0 ? "leaderboard-net-pos" : "leaderboard-net-neg"}>
                        {formatPct(r.pctProfit)}
                      </span>
                    </td>
                    <td className="leaderboard-td" style={{ textAlign: "right" }}>{r.gamesCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function sortRows(rows: PlayerRow[], key: SortKey, dir: SortDir): PlayerRow[] {
  const mult = dir === "asc" ? 1 : -1;
  return rows.sort((a, b) => {
    switch (key) {
      case "name":
        return mult * a.name.localeCompare(b.name);
      case "totalBuyIn":
        return mult * (a.totalBuyIn - b.totalBuyIn);
      case "totalNet":
        return mult * (a.totalNet - b.totalNet);
      case "pctProfit":
        return mult * (a.pctProfit - b.pctProfit);
      case "gamesCount":
        return mult * (a.gamesCount - b.gamesCount);
      default:
        return 0;
    }
  });
}

function formatPct(v: number) {
  if (!Number.isFinite(v)) return "0.0%";
  const clamped = Math.max(-999.9, Math.min(999.9, v));
  return `${clamped.toFixed(1)}%`;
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
      className="leaderboard-th"
      onClick={() => props.onClick(props.sortKey)}
      title={`Sort by ${props.label}`}
      style={{ textAlign: props.align ?? "left" }}
    >
      <span>
        {props.label}{" "}
        <span style={{ opacity: isActive ? 1 : 0.25 }}>
          {isActive ? (props.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </span>
    </th>
  );
}
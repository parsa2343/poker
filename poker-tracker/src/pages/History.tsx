import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import {
  readAllGames,
  deleteGameById,
  renameGameId,
  exportGamesAsJSON,
  exportGamesAsXLSX,
  importGamesFromJSON,
  type Game,
} from "../utils/storage";
import { formatCurrency } from "../utils/settlements";
import { formatDuration } from "../utils/analytics";

export default function History() {
  const navigate = useNavigate();
  const [games, setGames] = React.useState<Game[]>([]);
  const [search, setSearch] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const load = React.useCallback(() => {
    try {
      setGames(readAllGames());
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load history.");
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return games;
    return games.filter(
      (g) =>
        g.date.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        (g.title || "").toLowerCase().includes(q) ||
        g.players.some((p) => p.name.toLowerCase().includes(q))
    );
  }, [games, search]);

  const handleDelete = (id: string) => {
    if (!confirm("Delete this session? This cannot be undone.")) return;
    deleteGameById(id);
    load();
  };

  const handleRename = (id: string) => {
    const newId = prompt("Enter new session ID (e.g., 2026-12-12 or 2026-12-12__#2):", id);
    if (!newId || newId === id) return;
    const res = renameGameId(id, newId);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    load();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importGamesFromJSON(text);
      if ("error" in res) {
        setError(res.error);
      } else {
        setNotice(`Imported ${res.imported} session(s) (${res.skipped} skipped).`);
        load();
      }
    } catch {
      setError("Failed to read file.");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">Session History</h1>
            <p className="page-subtitle">
              Browse past poker nights, manage settlements, and export backups.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={games.length === 0}
              onClick={exportGamesAsXLSX}
            >
              Export Excel
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={games.length === 0}
              onClick={exportGamesAsJSON}
            >
              Backup JSON
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: "none" }}
              onChange={handleImportFile}
            />
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        <div className="card stack-md">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <input
              id="history-search"
              type="search"
              className="input"
              style={{ maxWidth: 320 }}
              placeholder="Filter by date, title, or player..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="text-muted" style={{ fontSize: 13 }}>
              {filtered.length} session{filtered.length === 1 ? "" : "s"}
            </span>
          </div>

          {filtered.length === 0 ? (
            <p className="text-muted" style={{ margin: "8px 0" }}>
              {games.length === 0
                ? "No sessions saved yet. Start a new game or use the Settle Up calculator."
                : "No sessions match your search."}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Session</th>
                    <th className="right">Time</th>
                    <th className="right">Players</th>
                    <th className="right">Pot</th>
                    <th>Settlements</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((g) => {
                    const pot = g.players.reduce((a, p) => a + p.buyIn, 0);
                    const unpaid = g.settlements.filter((s) => !s.paid).length;
                    return (
                      <tr key={g.id}>
                        <td className="mono">{g.date}</td>
                        <td>
                          <button
                            type="button"
                            style={{
                              border: "none",
                              background: "transparent",
                              padding: 0,
                              color: "var(--accent)",
                              fontWeight: 700,
                              cursor: "pointer",
                              textAlign: "left",
                              fontSize: 14,
                            }}
                            onClick={() => navigate(`/history/${encodeURIComponent(g.id)}`)}
                          >
                            {g.title || "Cash Game"}
                          </button>
                          {g.id !== g.date && (
                            <div className="text-muted mono" style={{ fontSize: 11 }}>
                              {g.id}
                            </div>
                          )}
                        </td>
                        <td className="right mono text-muted">{formatDuration(g.durationMinutes)}</td>
                        <td className="right mono">{g.players.length}</td>
                        <td className="right mono">{formatCurrency(pot)}</td>
                        <td>
                          {g.settlements.length === 0 ? (
                            <span className="badge badge-neutral">Even</span>
                          ) : unpaid === 0 ? (
                            <span className="badge badge-up">All Paid</span>
                          ) : (
                            <span className="badge badge-warn">{unpaid} Unpaid</span>
                          )}
                        </td>
                        <td className="right">
                          <div style={{ display: "inline-flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => navigate(`/history/${encodeURIComponent(g.id)}`)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handleRename(g.id)}
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => handleDelete(g.id)}
                            >
                              Delete
                            </button>
                          </div>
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
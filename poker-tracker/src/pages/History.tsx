import React from "react";
import { useNavigate } from "react-router-dom";
import { listGames, deleteGameById, renameGameId } from "../utils/storage";
import type { GameIndexItem } from "../utils/storage";

export default function History() {
  const navigate = useNavigate();
  const [games, setGames] = React.useState<GameIndexItem[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    try {
      const g = listGames();
      setGames(g);
    } catch (e: any) {
      setError(e?.message || "Failed to load history.");
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleDelete = (id: string) => {
    if (!confirm("Delete this game? This cannot be undone.")) return;
    deleteGameById(id);
    load();
  };

  const handleRename = (id: string) => {
    const newId = prompt("Enter new id (e.g., 2025-10-21 or with __#2):", id);
    if (!newId || newId === id) return;
    const res = renameGameId(id, newId);
    if ("error" in res) {
      alert(res.error);
      return;
    }
    load();
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.title}>History
                <button style={styles.btnSecondary} onClick={() => navigate("/")}>
                    Back
                </button>
        </h2>
        {error && <div style={styles.errorBox}><strong>Error:</strong> {error}</div>}

        {games.length === 0 ? (
          <p style={styles.muted}>No games saved yet.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {games.map((g) => (
              <li key={g.id} style={styles.item}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <button style={styles.linkBtn} onClick={() => navigate(`/history/${encodeURIComponent(g.id)}`)}>
                    <strong>{g.date}</strong>
                    {g.id !== g.date ? <span style={styles.muted}> • {g.id}</span> : null}
                  </button>
                  {g.hasSettlements ? (
                    <span style={{ ...styles.badge, background: "#ecfdf5", color: "#065f46", borderColor: "#a7f3d0" }}>
                      Has settlements
                    </span>
                  ) : (
                    <span style={{ ...styles.badge, background: "#fef3c7", color: "#92400e", borderColor: "#fde68a" }}>
                      No settlements
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button style={styles.btnSecondary} onClick={() => handleRename(g.id)}>Rename</button>
                  <button style={styles.btnDanger} onClick={() => handleDelete(g.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: 24,
    background: "#f6f7fb",
    color: "#1f2937",
  },
  card: {
    width: "min(900px, 100%)",
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 16,
    boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
  },
  title: { margin: "0 0 12px 0", fontSize: 24, fontWeight: 700 },
  muted: { color: "#6b7280" },
  errorBox: {
    background: "#fff1f2",
    color: "#b91c1c",
    border: "1px solid #fecdd3",
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  item: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottom: "1px solid #f1f5f9",
    padding: "10px 0",
  },
  linkBtn: {
    border: "none",
    background: "transparent",
    color: "#111827",
    cursor: "pointer",
    padding: 0,
    fontSize: 16,
    textAlign: "left",
  },
  badge: {
    borderRadius: 999,
    padding: "2px 8px",
    border: "1px solid transparent",
    fontSize: 12,
  },
  btnSecondary: {
    border: "1px solid #e5e7eb",
    background: "#fff",
    color: "#1f2937",
    borderRadius: 10,
    padding: "8px 12px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  btnDanger: {
    border: "1px solid #fca5a5",
    background: "#fee2e2",
    color: "#991b1b",
    borderRadius: 10,
    padding: "8px 12px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
};
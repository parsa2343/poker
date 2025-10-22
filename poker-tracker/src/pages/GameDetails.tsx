import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { readGameById } from "../utils/storage";

export default function GameDetails() {
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const game = React.useMemo(() => readGameById(id), [id]);

  if (!game) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <h2 style={styles.title}>Game Not Found</h2>
          <p style={styles.muted}>The game with id "{id}" was not found.</p>
          <button style={styles.btnSecondary} onClick={() => navigate("/history")}>Back to History</button>
        </div>
      </div>
    );
  }

  const totalBuy = game.players.reduce((a, p) => a + p.buyIn, 0);
  const totalFin = game.players.reduce((a, p) => a + p.final, 0);

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.title}>Game Details</h2>
        <p style={{ marginTop: 0, color: "#6b7280" }}>
          Date: <strong>{game.date}</strong> • ID: <strong>{game.id}</strong>
        </p>

        <h3>Players</h3>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Player</th>
              <th style={styles.th}>Buy-In ($)</th>
              <th style={styles.th}>Final ($)</th>
              <th style={styles.th}>Net ($)</th>
            </tr>
          </thead>
          <tbody>
            {game.players.map((p, i) => (
              <tr key={i}>
                <td style={styles.td}>{p.name}</td>
                <td style={styles.td}>${p.buyIn}</td>
                <td style={styles.td}>${p.final}</td>
                <td style={styles.td}>${p.final - p.buyIn}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td style={styles.td}><strong>Totals</strong></td>
              <td style={styles.td}><strong>${totalBuy}</strong></td>
              <td style={styles.td}><strong>${totalFin}</strong></td>
              <td style={styles.td}><strong>${totalFin - totalBuy}</strong></td>
            </tr>
          </tfoot>
        </table>

        <h3 style={{ marginTop: 18 }}>Settlements</h3>
        {game.settlements.length === 0 ? (
          <p style={styles.muted}>No transfers needed.</p>
        ) : (
          <ul style={{ paddingLeft: 18 }}>
            {game.settlements.map((s, i) => (
              <li key={i}>
                <strong>{s.from}</strong> pays <strong>{s.to}</strong> <strong>${s.amount}</strong>
              </li>
            ))}
          </ul>
        )}

        <div style={{ marginTop: 16 }}>
          <button style={styles.btnSecondary} onClick={() => navigate("/history")}>Back to History</button>
        </div>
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
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", padding: "10px 8px", borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontWeight: 600 },
  td: { padding: "8px", borderBottom: "1px solid #f1f5f9" },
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
};
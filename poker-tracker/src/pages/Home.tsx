import { useNavigate } from "react-router-dom";

export default function Home() {
  const navigate = useNavigate();

  const container: React.CSSProperties = {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: 24,
    background: "#f6f7fb",
    color: "#1f2937",
  };
  const grid: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 14,
    width: "min(720px, 100%)",
  };
  const btn: React.CSSProperties = {
    appearance: "none",
    border: "1px solid #e5e7eb",
    background: "#ffffff",
    color: "#1f2937",
    borderRadius: 12,
    padding: "16px 18px",
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
  };
  const btnPrimary: React.CSSProperties = {
    ...btn,
    background: "#111827",
    color: "#ffffff",
    borderColor: "#111827",
  };

  return (
    <div style={container}>
      <div style={{ width: "min(720px, 100%)" }}>
        <h1 style={{ margin: "0 0 8px 0", fontSize: 36 }}>Poker Tracker</h1>
        <p style={{ margin: "0 0 24px 0", color: "#6b7280" }}>
          Track games, view history, and see leaderboards.
        </p>

        <div style={grid}>
          <button style={btnPrimary} onClick={() => navigate("/new")}>New Game</button>
          <button style={btn} onClick={() => navigate("/history")}>History</button>
          <button style={btn} onClick={() => navigate("/leaderboard")}>Leaderboards</button>
        </div>
      </div>
    </div>
  );
}
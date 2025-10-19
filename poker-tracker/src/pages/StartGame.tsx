import React from "react";

type Player = {
  name: string;
  buyIn: number;
  final?: number;
};

type Phase = "buyins" | "finals" | "result";

export default function StartGame() {
  const [players, setPlayers] = React.useState<Player[]>([
    { name: "", buyIn: 0 },
  ]);
  const [phase, setPhase] = React.useState<Phase>("buyins");
  const [confirmingEnd, setConfirmingEnd] = React.useState(false);
  const [settlements, setSettlements] = React.useState<
    { from: string; to: string; amount: number }[]
  >([]);

  const updatePlayer = (index: number, patch: Partial<Player>) => {
    setPlayers((prev) =>
      prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
    );
  };

  const addPlayer = () => setPlayers((prev) => [...prev, { name: "", buyIn: 0 }]);
  const removePlayer = (index: number) =>
    setPlayers((prev) => prev.filter((_, i) => i !== index));

  const cleanPlayers = (ps: Player[]) =>
    ps
      .map((p) => ({
        name: p.name.trim(),
        buyIn: Number(p.buyIn) || 0,
        final: p.final !== undefined ? Number(p.final) : undefined,
      }))
      .filter((p) => p.name.length > 0);

  const handleEndGame = () => {
    const cleaned = cleanPlayers(players);
    if (cleaned.length < 2) {
      alert("Please enter at least two players.");
      return;
    }
    setPlayers(cleaned);
    setConfirmingEnd(true);
  };

  const confirmEndGame = (confirmed: boolean) => {
    setConfirmingEnd(false);
    if (!confirmed) return;
    setPhase("finals");
  };

  const computeSettlements = () => {
    const cleaned = cleanPlayers(players);

    for (const p of cleaned) {
      if (p.final === undefined || Number.isNaN(p.final)) {
        alert(`Please provide final balance for ${p.name || "a player"}.`);
        return;
      }
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;

    const nets = cleaned.map((p) => ({
      name: p.name,
      net: round2((p.final ?? 0) - p.buyIn),
    }));

    let receivers = nets
      .filter((n) => n.net > 0.0001)
      .sort((a, b) => b.net - a.net);

    let payers = nets
      .filter((n) => n.net < -0.0001)
      .sort((a, b) => a.net - b.net);

    const transfers: { from: string; to: string; amount: number }[] = [];
    let i = 0,
      j = 0;

    while (i < payers.length && j < receivers.length) {
      const payer = payers[i];
      const receiver = receivers[j];
      const amount = Math.min(-payer.net, receiver.net);
      const amt2 = round2(amount);

      if (amt2 > 0) {
        transfers.push({ from: payer.name, to: receiver.name, amount: amt2 });
        payer.net = round2(payer.net + amt2);
        receiver.net = round2(receiver.net - amt2);
      }

      if (Math.abs(payer.net) < 0.0001) i++;
      if (Math.abs(receiver.net) < 0.0001) j++;
    }

    setSettlements(transfers);
    setPhase("result");
  };

  const resetGame = () => {
    setPlayers([{ name: "", buyIn: 0 }]);
    setPhase("buyins");
    setConfirmingEnd(false);
    setSettlements([]);
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.title}>Start Game</h2>

        {phase === "buyins" && (
          <>
            <p style={styles.muted}>Enter players and their buy-ins.</p>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Name</th>
                  <th style={styles.th}>Buy In</th>
                  <th style={styles.th} />
                </tr>
              </thead>
              <tbody>
                {players.map((p, idx) => (
                  <tr key={idx}>
                    <td style={styles.td}>
                      <input
                        placeholder="Player name"
                        style={styles.input}
                        value={p.name}
                        onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                      />
                    </td>
                    <td style={styles.td}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="0"
                        style={styles.input}
                        value={p.buyIn}
                        onChange={(e) =>
                          updatePlayer(idx, { buyIn: Number(e.target.value) })
                        }
                      />
                    </td>
                    <td style={styles.td}>
                      {players.length > 1 && (
                        <button style={styles.btnSecondary} onClick={() => removePlayer(idx)}>
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={styles.row}>
              <button style={styles.btnSecondary} onClick={addPlayer}>
                + Add Player
              </button>
              <div style={{ flex: 1 }} />
              <button style={styles.btnPrimary} onClick={handleEndGame}>
                End Game
              </button>
            </div>
          </>
        )}

        {confirmingEnd && (
          <div style={styles.confirmBox}>
            <p style={{ margin: 0 }}>Are you sure you want to end the game and enter final balances?</p>
            <div style={styles.row}>
              <button style={styles.btnSecondary} onClick={() => confirmEndGame(false)}>
                Cancel
              </button>
              <button style={styles.btnPrimary} onClick={() => confirmEndGame(true)}>
                Yes, continue
              </button>
            </div>
          </div>
        )}

        {phase === "finals" && (
          <>
            <p style={styles.muted}>Enter each player’s final balance.</p>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Name</th>
                  <th style={styles.th}>Buy In</th>
                  <th style={styles.th}>Final Balance</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p, idx) => (
                  <tr key={idx}>
                    <td style={styles.td}>{p.name}</td>
                    <td style={styles.td}>${Number(p.buyIn).toFixed(2)}</td>
                    <td style={styles.td}>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="0"
                        style={styles.input}
                        value={p.final ?? ""}
                        onChange={(e) =>
                          updatePlayer(idx, {
                            final: e.target.value === "" ? undefined : Number(e.target.value),
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={styles.row}>
              <button style={styles.btnSecondary} onClick={() => setPhase("buyins")}>
                Back
              </button>
              <div style={{ flex: 1 }} />
              <button style={styles.btnPrimary} onClick={computeSettlements}>
                Done
              </button>
            </div>
          </>
        )}

        {phase === "result" && (
          <>
            <h3 style={{ marginTop: 0 }}>Settlements</h3>
            {settlements.length === 0 ? (
              <p style={styles.muted}>Everyone is settled. No transfers needed.</p>
            ) : (
              <ul style={{ paddingLeft: 18, marginTop: 8 }}>
                {settlements.map((s, i) => (
                  <li key={i}>
                    <strong>{s.from}</strong> pays <strong>{s.to}</strong>{" "}
                    <strong>${s.amount.toFixed(2)}</strong>
                  </li>
                ))}
              </ul>
            )}
            <div style={{ height: 12 }} />
            <button style={styles.btnSecondary} onClick={resetGame}>
              Start New Game
            </button>
          </>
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
  title: {
    margin: "0 0 8px 0",
    fontSize: 24,
    fontWeight: 700,
    letterSpacing: "-0.01em",
  },
  muted: { color: "#6b7280", margin: "4px 0 16px 0" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left",
    padding: "10px 8px",
    borderBottom: "1px solid #e5e7eb",
    color: "#6b7280",
    fontWeight: 600,
  },
  td: {
    padding: "8px",
    borderBottom: "1px solid #f1f5f9",
  },
  input: {
    width: "100%",
    padding: "8px 10px",
    border: "1px solid #e5e7eb",
    borderRadius: 8,
    background: "#fff",
  },
  row: {
    display: "flex",
    gap: 8,
    marginTop: 12,
    alignItems: "center",
  },
  btnPrimary: {
    appearance: "none",
    border: "1px solid #111827",
    background: "#111827",
    color: "#fff",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  },
  btnSecondary: {
    appearance: "none",
    border: "1px solid #e5e7eb",
    background: "#fff",
    color: "#1f2937",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  },
  confirmBox: {
    border: "1px solid #e5e7eb",
    borderRadius: 10,
    padding: 12,
    background: "#fff7ed",
    display: "grid",
    gap: 10,
  },
};
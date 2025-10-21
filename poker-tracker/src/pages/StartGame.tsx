import React from "react";
import { useNavigate } from "react-router-dom";
import {
  readXlsxFile,
  createEmptyMasterWorkbook,
  upsertGameWorksheet,
  exportWorkbook,
} from "../utils/xlsx.ts";

type Player = { name: string; buyIn: number; final?: number };
type Phase = "buyins" | "finals" | "result";
type Transfer = { from: string; to: string; amount: number; checked?: boolean };

export default function StartGame() {
  const navigate = useNavigate();
  const [players, setPlayers] = React.useState<Player[]>([{ name: "", buyIn: 0 }]);
  const [phase, setPhase] = React.useState<Phase>("buyins");
  const [confirmingEnd, setConfirmingEnd] = React.useState(false);
  const [settlements, setSettlements] = React.useState<Transfer[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [gameDate] = React.useState<string>(() => new Date().toISOString().slice(0, 10));

  // Master workbook state (kept in memory)
  const [masterWb, setMasterWb] = React.useState<any | null>(null);
  const [masterFileName, setMasterFileName] = React.useState<string>("poker_master.xlsx");

  const onChooseMaster = async (file: File | null) => {
    if (!file) return;
    try {
      const wb = await readXlsxFile(file);
      setMasterWb(wb);
      setMasterFileName(file.name);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Failed to read the selected Excel file.");
    }
  };

  const updatePlayer = (index: number, patch: Partial<Player>) =>
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const addPlayer = () => setPlayers((prev) => [...prev, { name: "", buyIn: 0 }]);

  const removePlayer = (index: number) =>
    setPlayers((prev) => prev.filter((_, i) => i !== index));

  const cleanPlayers = (ps: Player[]) =>
    ps
      .map((p) => ({
        name: p.name.trim(),
        buyIn: Math.max(0, Math.floor(Number(p.buyIn) || 0)),
        final:
          p.final !== undefined && p.final !== null && (p.final as any) !== ""
            ? Math.max(0, Math.floor(Number(p.final)))
            : undefined,
      }))
      .filter((p) => p.name.length > 0);

  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

  const handleEndGame = () => {
    setError(null);
    const cleaned = cleanPlayers(players);
    if (cleaned.length < 2) {
      setError("Please enter at least two players.");
      return;
    }
    if (cleaned.some((p) => p.buyIn < 0 || Number.isNaN(p.buyIn))) {
      setError("Buy-in must be a non-negative whole dollar amount.");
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

  const validateTotals = (ps: Player[]): string | null => {
    const totalBuyIns = sum(ps.map((p) => p.buyIn));
    const finalsProvided = ps.every((p) => p.final !== undefined && !Number.isNaN(p.final));
    if (!finalsProvided) return "Please provide final balances for all players (whole dollars).";
    const totalFinals = sum(ps.map((p) => p.final as number));
    if (totalBuyIns !== totalFinals) {
      return `Totals do not match. Buy-ins = $${totalBuyIns}, Finals = $${totalFinals}. They must be equal.`;
    }
    return null;
  };

  const computeSettlements = () => {
    setError(null);
    const cleaned = cleanPlayers(players);

    const totalsErr = validateTotals(cleaned);
    if (totalsErr) {
      setError(totalsErr);
      return;
    }

    const nets = cleaned.map((p) => ({
      name: p.name,
      net: (p.final as number) - p.buyIn,
    }));

    let receivers = nets.filter((n) => n.net > 0).sort((a, b) => b.net - a.net);
    let payers = nets.filter((n) => n.net < 0).sort((a, b) => a.net - b.net);

    const transfers: Transfer[] = [];
    let i = 0,
      j = 0;

    // Greedy matching minimizes number of transfers between groups
    while (i < payers.length && j < receivers.length) {
      const payer = payers[i];
      const receiver = receivers[j];
      const amount = Math.min(-payer.net, receiver.net);

      if (amount > 0) {
        transfers.push({ from: payer.name, to: receiver.name, amount, checked: false });
        payer.net += amount;
        receiver.net -= amount;
      }
      if (payer.net === 0) i++;
      if (receiver.net === 0) j++;
    }

    setSettlements(transfers);
    setPhase("result");
  };

  const toggleTransferChecked = (idx: number) =>
    setSettlements((prev) => prev.map((t, i) => (i === idx ? { ...t, checked: !t.checked } : t)));

  const goBackToFinals = () => {
    setPhase("finals");
    setError(null);
  };

  const saveIntoMasterAndReturnHome = async () => {
    try {
      const cleaned = cleanPlayers(players);
      const totalsErr = validateTotals(cleaned);
      if (totalsErr) {
        setError(totalsErr);
        return;
      }

      // Obtain or create master workbook
      let wb = masterWb;
      if (!wb) wb = createEmptyMasterWorkbook();

      // Upsert this game as two sheets: <date> and <date>__Settlements
      upsertGameWorksheet(wb, {
        date: gameDate,
        players: cleaned.map((p) => ({
          name: p.name,
          buyIn: p.buyIn,
          final: p.final as number,
        })),
        settlements: settlements.map((s) => ({
          from: s.from,
          to: s.to,
          amount: s.amount,
        })),
      });

      // Export updated master
      exportWorkbook(wb, masterFileName);
      setMasterWb(wb);

      navigate("/"); // back to Home
    } catch (e) {
      console.error(e);
      setError("Failed to save to the master Excel file.");
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.title}>Start Game</h2>
        <p style={{ margin: "0 0 8px 0", color: "#6b7280" }}>Date: {gameDate}</p>

        {/* Choose or create master workbook */}
        <div style={styles.row}>
          <label style={{ fontWeight: 600 }}>Master Excel:</label>
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => onChooseMaster(e.target.files?.[0] ?? null)}
          />
          <button
            style={styles.btnSecondary}
            onClick={() => {
              setMasterWb(createEmptyMasterWorkbook());
              setMasterFileName("poker_master.xlsx");
              setError(null);
              alert("New master workbook created in memory. Saving will download it.");
            }}
          >
            New Master
          </button>
          {masterWb && <span style={styles.muted}>Loaded: {masterFileName}</span>}
        </div>

        {error && (
          <div style={styles.errorBox}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {phase === "buyins" && (
          <>
            <p style={styles.muted}>Enter players and their buy-ins (whole dollars).</p>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Name</th>
                  <th style={styles.th}>Buy In ($)</th>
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
                        step={1}
                        placeholder="0"
                        style={styles.input}
                        value={p.buyIn}
                        onChange={(e) =>
                          updatePlayer(idx, {
                            buyIn: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          })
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

            {confirmingEnd && (
              <div style={styles.confirmBox}>
                <p style={{ margin: 0 }}>
                  Are you sure you want to end the game and enter final balances?
                </p>
                <div style={styles.row}>
                  <button style={styles.btnSecondary} onClick={() => setConfirmingEnd(false)}>
                    Cancel
                  </button>
                  <button style={styles.btnPrimary} onClick={() => confirmEndGame(true)}>
                    Yes, continue
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {phase === "finals" && (
          <>
            <p style={styles.muted}>Enter each player’s final balance (whole dollars).</p>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Name</th>
                  <th style={styles.th}>Buy In ($)</th>
                  <th style={styles.th}>Final Balance ($)</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p, idx) => (
                  <tr key={idx}>
                    <td style={styles.td}>{p.name}</td>
                    <td style={styles.td}>${p.buyIn}</td>
                    <td style={styles.td}>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        placeholder="0"
                        style={styles.input}
                        value={p.final ?? ""}
                        onChange={(e) =>
                          updatePlayer(idx, {
                            final:
                              e.target.value === ""
                                ? undefined
                                : Math.max(0, Math.floor(Number(e.target.value) || 0)),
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
            <p style={styles.muted}>
              Check off transfers as they’re completed. Use “Back” to adjust final balances and recalculate.
            </p>
            {settlements.length === 0 ? (
              <p style={styles.muted}>Everyone is settled. No transfers needed.</p>
            ) : (
              <ul style={{ paddingLeft: 18, marginTop: 8 }}>
                {settlements.map((s, i) => (
                  <li key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <input
                      type="checkbox"
                      checked={!!s.checked}
                      onChange={() => toggleTransferChecked(i)}
                      aria-label={`Mark transfer ${s.from} -> ${s.to} $${s.amount} as completed`}
                    />
                    <span>
                      <strong>{s.from}</strong> pays <strong>{s.to}</strong>{" "}
                      <strong>${s.amount}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div style={styles.row}>
              <button style={styles.btnSecondary} onClick={goBackToFinals}>
                Back
              </button>
              <div style={{ flex: 1 }} />
              <button
                style={styles.btnPrimary}
                onClick={saveIntoMasterAndReturnHome}
                disabled={!masterWb} // require a master (either loaded or created)
                title={!masterWb ? "Choose or create a master Excel first" : "Save to master"}
              >
                Save
              </button>
            </div>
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
  errorBox: {
    background: "#fff1f2",
    color: "#b91c1c",
    border: "1px solid #fecdd3",
    borderRadius: 10,
    padding: 10,
    margin: "0 0 12px 0",
  },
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
    flexWrap: "wrap",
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
    marginTop: 10,
  },
};
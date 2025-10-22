import React from "react";
import { useNavigate } from "react-router-dom";
import { saveGame, getAllPlayerNames } from "../utils/storage";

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
  const [info, setInfo] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [allNames, setAllNames] = React.useState<string[]>([]);
  const [openPickerFor, setOpenPickerFor] = React.useState<number | null>(null);

  const [gameDate] = React.useState<string>(() => new Date().toISOString().slice(0, 10));

  React.useEffect(() => {
    try {
      const names = getAllPlayerNames();
      setAllNames(names);
    } catch {
      setAllNames([]);
    }
  }, []);

  const updatePlayer = (index: number, patch: Partial<Player>) =>
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const addPlayer = () => setPlayers((prev) => [...prev, { name: "", buyIn: 0 }]);
  const removePlayer = (index: number) =>
    setPlayers((prev) => prev.filter((_, i) => i !== index));

  const toWholeDollar = (v: any) => Math.max(0, Math.floor(Number(v) || 0));

  const cleanPlayers = (ps: Player[]) =>
    ps
      .map((p) => ({
        name: p.name.trim(),
        buyIn: toWholeDollar(p.buyIn),
        final:
          p.final !== undefined && p.final !== null && (p.final as any) !== ""
            ? toWholeDollar(p.final)
            : undefined,
      }))
      .filter((p) => p.name.length > 0);

  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

  const handleEndGame = () => {
    setError(null);
    setInfo(null);
    const cleaned = cleanPlayers(players);
    if (cleaned.length < 2) {
      setError("Please enter at least two players.");
      return;
    }
    if (cleaned.some((p) => Number.isNaN(p.buyIn) || p.buyIn < 0)) {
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
    setInfo(null);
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
    let i = 0, j = 0;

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
    setInfo(null);
  };

  const totalsValid = React.useMemo(() => {
    const cleaned = cleanPlayers(players);
    return !validateTotals(cleaned);
  }, [players]);

  const saveAndReturnHome = async () => {
    try {
      setSaving(true);
      setError(null);
      setInfo(null);

      const cleaned = cleanPlayers(players);
      const totalsErr = validateTotals(cleaned);
      if (totalsErr) {
        setError(totalsErr);
        return;
      }

      const result = saveGame({
        date: gameDate,
        players: cleaned.map((p) => ({ name: p.name, buyIn: p.buyIn, final: p.final! })),
        settlements: settlements.map((s) => ({ from: s.from, to: s.to, amount: s.amount })),
      });

      if ("error" in result) {
        setError(result.error);
        return;
      }

      setInfo(`Saved! Game id: ${result.id}`);
      setTimeout(() => navigate("/"), 600);
    } catch (e: any) {
      console.error(e);
      setError(e?.message || "Failed to save game.");
    } finally {
      setSaving(false);
    }
  };

  const renderNameCell = (p: Player, idx: number) => {
    const filteredNames =
      p.name.trim().length > 0
        ? allNames.filter((n) => n.toLowerCase().includes(p.name.trim().toLowerCase()) && n !== p.name)
        : allNames;

    const isOpen = openPickerFor === idx;

    return (
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            placeholder="Player name"
            style={styles.input}
            value={p.name}
            onChange={(e) => updatePlayer(idx, { name: e.target.value })}
            onFocus={() => setOpenPickerFor(null)}
          />
          <button
            type="button"
            style={styles.namePickerBtn}
            onClick={() => setOpenPickerFor((cur) => (cur === idx ? null : idx))}
            aria-label="Pick from past names"
            title="Pick from past names"
          >
            ▼
          </button>
        </div>
        {isOpen && filteredNames.length > 0 && (
          <div style={styles.dropdown}>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 180, overflowY: "auto" }}>
              {filteredNames.map((n) => (
                <li key={n}>
                  <button
                    type="button"
                    style={styles.dropdownItem}
                    onClick={() => {
                      updatePlayer(idx, { name: n });
                      setOpenPickerFor(null);
                    }}
                  >
                    {n}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={styles.title}>Start Game</h2>
          <button style={styles.btnSecondary} onClick={() => navigate("/")}>Back</button>
        </div>

        <p style={{ margin: "0 0 8px 0", color: "#6b7280" }}>Date: {gameDate}</p>

        {error && (
          <div style={styles.errorBox}>
            <strong>Error:</strong> {error}
          </div>
        )}
        {info && (
          <div style={styles.infoBox}>
            <strong>{info}</strong>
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
                    <td style={styles.td}>{renderNameCell(p, idx)}</td>
                    <td style={styles.td}>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        style={styles.input}
                        value={p.buyIn === 0 ? "" : p.buyIn}
                        onChange={(e) =>
                            updatePlayer(idx, {
                            buyIn: e.target.value === "" ? 0 : toWholeDollar(e.target.value),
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
                                : toWholeDollar(e.target.value),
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
                onClick={saveAndReturnHome}
                disabled={!totalsValid || saving}
                title={!totalsValid ? "Totals must match" : saving ? "Saving..." : "Save"}
              >
                {saving ? "Saving..." : "Save"}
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
  infoBox: {
    background: "#ecfdf5",
    color: "#065f46",
    border: "1px solid #a7f3d0",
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
    border: "1px solid #e5e7eb",
    background: "#fff",
    color: "#1f2937",
    borderRadius: 10,
    padding: "10px 14px",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  },
  namePickerBtn: {
    border: "1px solid #e5e7eb",
    background: "#fff",
    color: "#1f2937",
    borderRadius: 8,
    padding: "0 8px",
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    lineHeight: "36px",
    height: 36,
    alignSelf: "stretch",
  },
  dropdown: {
    position: "absolute",
    zIndex: 10,
    top: "100%",
    left: 0,
    right: 0,
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 8,
    padding: 6,
    boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
    marginTop: 4,
  },
  dropdownItem: {
    display: "block",
    width: "100%",
    textAlign: "left",
    background: "transparent",
    border: "none",
    padding: "8px 10px",
    borderRadius: 6,
    cursor: "pointer",
  },
};
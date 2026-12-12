import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import { saveGame, getAllPlayerNames, rememberPlayerNames } from "../utils/storage";
import {
  computeOptimalSettlements,
  formatCurrency,
  formatSettlementsText,
  toCents,
  fromCents,
  type SettlementTransfer,
} from "../utils/settlements";

type Player = { name: string; buyIn: number; final?: number };
type Phase = "buyins" | "finals" | "result";

export default function StartGame() {
  const navigate = useNavigate();

  const [gameDate, setGameDate] = React.useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [title, setTitle] = React.useState<string>("");
  const [hours, setHours] = React.useState<string>("3");
  const [minutes, setMinutes] = React.useState<string>("0");
  const [players, setPlayers] = React.useState<Player[]>([
    { name: "", buyIn: 0 },
    { name: "", buyIn: 0 },
  ]);
  const [phase, setPhase] = React.useState<Phase>("buyins");
  const [settlements, setSettlements] = React.useState<SettlementTransfer[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const [allNames, setAllNames] = React.useState<string[]>(() => {
    try {
      return getAllPlayerNames();
    } catch {
      return [];
    }
  });

  const rememberName = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const updated = rememberPlayerNames([clean]);
    setAllNames(updated);
  };

  const updatePlayer = (index: number, patch: Partial<Player>) =>
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const quickAddSavedPlayer = (name: string) => {
    const alreadyIn = players.some(
      (p) => p.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (alreadyIn) return;

    const emptyIdx = players.findIndex((p) => p.name.trim() === "");
    if (emptyIdx >= 0) {
      updatePlayer(emptyIdx, { name });
    } else {
      setPlayers((prev) => [...prev, { name, buyIn: 0 }]);
    }
  };

  const addRebuy = (index: number, amount: number) =>
    setPlayers((prev) =>
      prev.map((p, i) =>
        i === index ? { ...p, buyIn: fromCents(toCents(p.buyIn) + toCents(amount)) } : p
      )
    );

  const addPlayer = () => setPlayers((prev) => [...prev, { name: "", buyIn: 0 }]);
  const removePlayer = (index: number) =>
    setPlayers((prev) => (prev.length > 2 ? prev.filter((_, i) => i !== index) : prev));

  const cleanPlayers = (ps: Player[]) =>
    ps
      .map((p) => ({
        name: p.name.trim(),
        buyIn: Math.max(0, fromCents(toCents(p.buyIn))),
        final:
          p.final !== undefined && p.final !== null && String(p.final) !== ""
            ? Math.max(0, fromCents(toCents(p.final)))
            : undefined,
      }))
      .filter((p) => p.name.length > 0);

  const totalBuyIn = React.useMemo(
    () => fromCents(players.reduce((acc, p) => acc + toCents(p.buyIn), 0)),
    [players]
  );

  const totalFinal = React.useMemo(
    () => fromCents(players.reduce((acc, p) => acc + toCents(p.final ?? 0), 0)),
    [players]
  );

  const finalsDiscrepancy = React.useMemo(
    () => fromCents(toCents(totalFinal) - toCents(totalBuyIn)),
    [totalFinal, totalBuyIn]
  );

  const durationMinutes = React.useMemo(() => {
    const h = Math.max(0, Math.floor(Number(hours) || 0));
    const m = Math.max(0, Math.min(59, Math.floor(Number(minutes) || 0)));
    const total = h * 60 + m;
    return total > 0 ? total : undefined;
  }, [hours, minutes]);

  const goToFinals = () => {
    setError(null);
    setInfo(null);
    const cleaned = cleanPlayers(players);
    if (cleaned.length < 2) {
      setError("Please enter at least two named players.");
      return;
    }
    const seen = new Set<string>();
    for (const p of cleaned) {
      const k = p.name.toLowerCase();
      if (seen.has(k)) {
        setError(`Duplicate player "${p.name}". Combine their buy-ins into one row.`);
        return;
      }
      seen.add(k);
    }
    setAllNames(rememberPlayerNames(cleaned.map((p) => p.name)));
    setPlayers(cleaned);
    setPhase("finals");
  };

  const computeAndProceed = () => {
    setError(null);
    setInfo(null);
    const cleaned = cleanPlayers(players);

    const missingFinal = cleaned.some((p) => p.final === undefined || Number.isNaN(p.final));
    if (missingFinal) {
      setError("Please enter final stack balances for all players (enter 0 if busted).");
      return;
    }

    const { transfers, discrepancy } = computeOptimalSettlements(
      cleaned.map((p) => ({
        name: p.name,
        net: fromCents(toCents(p.final!) - toCents(p.buyIn)),
      }))
    );

    if (toCents(discrepancy) !== 0) {
      setError(
        `Totals do not match. Buy-ins = ${formatCurrency(totalBuyIn)}, Finals = ${formatCurrency(
          totalFinal
        )} (off by ${formatCurrency(discrepancy, { signed: true })}).`
      );
      return;
    }

    setSettlements(transfers);
    setPhase("result");
  };

  const toggleTransferPaid = (idx: number) =>
    setSettlements((prev) =>
      prev.map((t, i) => (i === idx ? { ...t, paid: !t.paid } : t))
    );

  const handleCopy = async () => {
    const text = formatSettlementsText(
      settlements,
      `${title.trim() || "Poker Settlement"} (${gameDate})`
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      prompt("Copy settlement summary:", text);
    }
  };

  const saveAndFinish = () => {
    setSaving(true);
    setError(null);
    setInfo(null);

    const cleaned = cleanPlayers(players);
    const result = saveGame({
      date: gameDate,
      title: title.trim() || undefined,
      durationMinutes,
      players: cleaned.map((p) => ({
        name: p.name,
        buyIn: p.buyIn,
        final: p.final ?? 0,
      })),
      settlements,
    });

    if ("error" in result) {
      setError(result.error);
      setSaving(false);
      return;
    }

    setInfo(`Session saved (${result.id})!`);
    setTimeout(() => navigate(`/history/${encodeURIComponent(result.id)}`), 450);
  };

  const activeLowerSet = new Set(players.map((p) => p.name.trim().toLowerCase()).filter(Boolean));

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">New Poker Session</h1>
            <p className="page-subtitle">
              Tap saved players, track buy-ins &amp; session time, and settle who pays who.
            </p>
          </div>
          <div className="segmented" aria-label="Session progress">
            <span className={`segmented-btn ${phase === "buyins" ? "active" : ""}`}>
              1. Buy-Ins
            </span>
            <span className={`segmented-btn ${phase === "finals" ? "active" : ""}`}>
              2. Cash-Outs
            </span>
            <span className={`segmented-btn ${phase === "result" ? "active" : ""}`}>
              3. Settle Up
            </span>
          </div>
        </div>

        <datalist id="start-past-names">
          {allNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <div className="card stack-md">
          {/* Date, Title & Session Duration */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
              gap: 12,
            }}
          >
            <div>
              <label className="label" htmlFor="game-date">
                Session Date
              </label>
              <input
                id="game-date"
                type="date"
                className="input mono"
                value={gameDate}
                onChange={(e) => setGameDate(e.target.value)}
                disabled={phase === "result"}
              />
            </div>
            <div>
              <label className="label" htmlFor="game-title">
                Session Name / Stakes
              </label>
              <input
                id="game-title"
                type="text"
                className="input"
                placeholder="e.g. Friday $0.50/$1"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={phase === "result"}
              />
            </div>
            <div>
              <label className="label" htmlFor="game-hours">
                Session Time (Hrs / Mins)
              </label>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  id="game-hours"
                  type="number"
                  min={0}
                  max={48}
                  className="input mono"
                  style={{ width: 72 }}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  disabled={phase === "result"}
                  aria-label="Session hours"
                />
                <span className="text-muted" style={{ fontSize: 13 }}>h</span>
                <input
                  id="game-minutes"
                  type="number"
                  min={0}
                  max={59}
                  className="input mono"
                  style={{ width: 72 }}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  disabled={phase === "result"}
                  aria-label="Session minutes"
                />
                <span className="text-muted" style={{ fontSize: 13 }}>m</span>
              </div>
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {info && <div className="alert alert-success">{info}</div>}

          {/* Phase 1: Buy-Ins */}
          {phase === "buyins" && (
            <>
              {allNames.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className="text-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                    Saved Players:
                  </span>
                  {allNames.map((n) => {
                    const added = activeLowerSet.has(n.toLowerCase());
                    return (
                      <button
                        key={n}
                        type="button"
                        className="btn btn-sm"
                        disabled={added}
                        onClick={() => quickAddSavedPlayer(n)}
                        style={{
                          borderRadius: 999,
                          padding: "4px 10px",
                          fontSize: 12,
                          background: added ? "var(--accent-soft)" : undefined,
                          color: added ? "var(--accent-ink)" : undefined,
                        }}
                      >
                        {added ? `✓ ${n}` : `+ ${n}`}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Buy-In ($)</th>
                      <th>Quick Rebuy</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((p, idx) => (
                      <tr key={idx}>
                        <td style={{ minWidth: 150 }}>
                          <input
                            list="start-past-names"
                            placeholder={`Player ${idx + 1}`}
                            className="input"
                            value={p.name}
                            onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                            onBlur={(e) => rememberName(e.target.value)}
                          />
                        </td>
                        <td style={{ minWidth: 110 }}>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            className="input mono"
                            value={p.buyIn === 0 ? "" : p.buyIn}
                            onChange={(e) =>
                              updatePlayer(idx, {
                                buyIn: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {[10, 20, 50].map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                className="btn btn-sm"
                                onClick={() => addRebuy(idx, amt)}
                                title={`Add $${amt} rebuy`}
                              >
                                +${amt}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td style={{ width: 42 }}>
                          {players.length > 2 && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => removePlayer(idx)}
                              aria-label="Remove player"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <button type="button" className="btn" onClick={addPlayer}>
                    + Add Player
                  </button>
                  <span className="text-muted" style={{ fontSize: 14 }}>
                    Table Pot: <strong className="mono">{formatCurrency(totalBuyIn)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  id="newgame-cashout-btn"
                  className="btn btn-primary"
                  onClick={goToFinals}
                >
                  Cash Out &amp; Enter Finals →
                </button>
              </div>
            </>
          )}

          {/* Phase 2: Finals */}
          {phase === "finals" && (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span className="text-muted" style={{ fontSize: 14 }}>
                  Enter each player&apos;s final chip value (0 if busted).
                </span>
                {toCents(finalsDiscrepancy) === 0 ? (
                  <span className="badge badge-up">Balanced ({formatCurrency(totalBuyIn)})</span>
                ) : (
                  <span className="badge badge-warn">
                    Off by {formatCurrency(finalsDiscrepancy, { signed: true })}
                  </span>
                )}
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th className="right">Buy-In</th>
                      <th>Final Stack ($)</th>
                      <th className="right">Net Up/Down</th>
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((p, idx) => {
                      const net =
                        p.final !== undefined
                          ? fromCents(toCents(p.final) - toCents(p.buyIn))
                          : null;
                      return (
                        <tr key={idx}>
                          <td>
                            <strong>{p.name}</strong>
                          </td>
                          <td className="right mono">{formatCurrency(p.buyIn)}</td>
                          <td style={{ minWidth: 120 }}>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              className="input mono"
                              value={p.final ?? ""}
                              onChange={(e) =>
                                updatePlayer(idx, {
                                  final:
                                    e.target.value === ""
                                      ? undefined
                                      : Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                            />
                          </td>
                          <td className="right mono">
                            {net === null ? (
                              <span className="text-muted">—</span>
                            ) : (
                              <span className={net >= 0 ? "text-up" : "text-down"}>
                                {formatCurrency(net, { signed: true })}
                              </span>
                            )}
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
                        <strong>{formatCurrency(totalBuyIn)}</strong>
                      </td>
                      <td className="mono">
                        <strong>{formatCurrency(totalFinal)}</strong>
                      </td>
                      <td className="right mono">
                        <strong
                          className={
                            toCents(finalsDiscrepancy) === 0 ? "text-up" : "text-down"
                          }
                        >
                          {formatCurrency(finalsDiscrepancy, { signed: true })}
                        </strong>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <button type="button" className="btn" onClick={() => setPhase("buyins")}>
                  ← Back to Buy-Ins
                </button>
                <button
                  type="button"
                  id="newgame-settle-btn"
                  className="btn btn-primary"
                  onClick={computeAndProceed}
                >
                  Calculate Who Pays Who →
                </button>
              </div>
            </>
          )}

          {/* Phase 3: Settlements */}
          {phase === "result" && (
            <>
              <h2 className="card-title" style={{ marginBottom: 4 }}>
                Settlements
              </h2>
              {settlements.length === 0 ? (
                <p className="text-muted">Everyone broke even. No transfers needed.</p>
              ) : (
                <div className="stack-md" style={{ gap: 8 }}>
                  {settlements.map((s, i) => (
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
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={!!s.paid}
                          onChange={() => toggleTransferPaid(i)}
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

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  paddingTop: 6,
                }}
              >
                <button type="button" className="btn" onClick={() => setPhase("finals")}>
                  ← Back to Cash-Outs
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn" onClick={handleCopy}>
                    {copied ? "Copied!" : "Copy Summary"}
                  </button>
                  <button
                    type="button"
                    id="newgame-save-btn"
                    className="btn btn-primary"
                    onClick={saveAndFinish}
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Save Session"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import {
  computeOptimalSettlements,
  formatCurrency,
  formatSettlementsText,
  toCents,
  fromCents,
} from "../utils/settlements";
import { getAllPlayerNames, rememberPlayerNames, saveGame } from "../utils/storage";

type CalcMode = "stacks" | "net";

type Row = {
  id: string;
  name: string;
  buyIn: string;
  final: string;
  net: string;
};

let nextId = 1;
const makeRow = (name = ""): Row => ({
  id: `row_${nextId++}`,
  name,
  buyIn: "",
  final: "",
  net: "",
});

export default function Calculator() {
  const navigate = useNavigate();
  const [mode, setMode] = React.useState<CalcMode>("stacks");
  const [rows, setRows] = React.useState<Row[]>(() => [
    makeRow(),
    makeRow(),
    makeRow(),
  ]);
  const [hours, setHours] = React.useState<string>("");
  const [minutes, setMinutes] = React.useState<string>("");
  const [paidMap, setPaidMap] = React.useState<Record<string, boolean>>({});
  const [copied, setCopied] = React.useState(false);
  const [saveMsg, setSaveMsg] = React.useState<string | null>(null);
  const [saveErr, setSaveErr] = React.useState<string | null>(null);
  const [pastNames, setPastNames] = React.useState<string[]>(() => getAllPlayerNames());

  const rememberName = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setPastNames(rememberPlayerNames([clean]));
  };

  const quickAddSavedPlayer = (name: string) => {
    const alreadyIn = rows.some(
      (r) => r.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (alreadyIn) return;
    const empty = rows.find((r) => r.name.trim() === "");
    if (empty) {
      updateRow(empty.id, { name });
    } else {
      setRows((prev) => [...prev, makeRow(name)]);
    }
  };

  const updateRow = (id: string, patch: Partial<Row>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setSaveMsg(null);
    setSaveErr(null);
  };

  const addRow = () => setRows((prev) => [...prev, makeRow()]);
  const removeRow = (id: string) =>
    setRows((prev) => (prev.length > 2 ? prev.filter((r) => r.id !== id) : prev));

  const resetAll = () => {
    setRows([makeRow(), makeRow(), makeRow()]);
    setPaidMap({});
    setSaveMsg(null);
    setSaveErr(null);
  };

  const computed = React.useMemo(() => {
    const entries = rows
      .map((r) => {
        const name = r.name.trim();
        if (mode === "stacks") {
          const buy = Number(r.buyIn) || 0;
          const fin = Number(r.final) || 0;
          return {
            name,
            buyIn: buy,
            final: fin,
            net: fromCents(toCents(fin) - toCents(buy)),
          };
        } else {
          const net = Number(r.net) || 0;
          return {
            name,
            buyIn: net < 0 ? Math.abs(net) : 0,
            final: net > 0 ? net : 0,
            net: fromCents(toCents(net)),
          };
        }
      })
      .filter((e) => e.name.length > 0);

    const totalBuyCents = entries.reduce((acc, e) => acc + toCents(e.buyIn), 0);
    const totalFinCents = entries.reduce((acc, e) => acc + toCents(e.final), 0);
    const { transfers, discrepancy } = computeOptimalSettlements(
      entries.map((e) => ({ name: e.name, net: e.net }))
    );

    return {
      entries,
      totalBuyIn: fromCents(totalBuyCents),
      totalFinal: fromCents(totalFinCents),
      discrepancy,
      isBalanced: toCents(discrepancy) === 0,
      transfers,
    };
  }, [rows, mode]);

  const transferKey = (from: string, to: string, amount: number) =>
    `${from}__${to}__${amount}`;

  const handleCopy = async () => {
    const enriched = computed.transfers.map((t) => ({
      ...t,
      paid: !!paidMap[transferKey(t.from, t.to, t.amount)],
    }));
    const text = formatSettlementsText(
      enriched,
      `Poker Settlement (${new Date().toISOString().slice(0, 10)})`
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback
      prompt("Copy settlement summary:", text);
    }
  };

  const handleSaveToHistory = () => {
    setSaveMsg(null);
    setSaveErr(null);

    if (computed.entries.length < 2) {
      setSaveErr("Enter at least 2 players with names.");
      return;
    }
    if (!computed.isBalanced) {
      setSaveErr(
        `Cannot save while unbalanced (off by ${formatCurrency(computed.discrepancy, {
          signed: true,
        })}).`
      );
      return;
    }

    const h = Math.max(0, Math.floor(Number(hours) || 0));
    const m = Math.max(0, Math.min(59, Math.floor(Number(minutes) || 0)));
    const durationMinutes = h * 60 + m > 0 ? h * 60 + m : undefined;

    const res = saveGame({
      date: new Date().toISOString().slice(0, 10),
      title: "Quick Settlement",
      durationMinutes,
      players: computed.entries.map((e) => ({
        name: e.name,
        buyIn: e.buyIn,
        final: e.final,
      })),
      settlements: computed.transfers.map((t) => ({
        ...t,
        paid: !!paidMap[transferKey(t.from, t.to, t.amount)],
      })),
    });

    if ("error" in res) {
      setSaveErr(res.error);
    } else {
      setSaveMsg(`Saved to history (${res.id}).`);
    }
  };

  const activeLowerSet = new Set(rows.map((r) => r.name.trim().toLowerCase()).filter(Boolean));

  return (
    <Layout>
      <div className="stack-lg">
        <div className="page-header">
          <div>
            <h1 className="page-title">Who Pays Who Calculator</h1>
            <p className="page-subtitle">
              Instantly find the minimum number of transfers to settle any poker table.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div className="segmented" role="group" aria-label="Calculator input mode">
              <button
                type="button"
                id="calc-mode-stacks"
                className={`segmented-btn ${mode === "stacks" ? "active" : ""}`}
                onClick={() => setMode("stacks")}
              >
                Buy-In &amp; Final
              </button>
              <button
                type="button"
                id="calc-mode-net"
                className={`segmented-btn ${mode === "net" ? "active" : ""}`}
                onClick={() => setMode("net")}
              >
                Net (+/-)
              </button>
            </div>
            <button type="button" className="btn btn-sm" onClick={resetAll}>
              Clear
            </button>
          </div>
        </div>

        <datalist id="past-player-names">
          {pastNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 16,
            alignItems: "start",
          }}
        >
          {/* Left: Player Inputs */}
          <div className="card stack-md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h2 className="card-title" style={{ margin: 0 }}>1. Enter Player Balances</h2>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="text-muted" style={{ fontSize: 12 }}>Time:</span>
                <input
                  type="number"
                  min={0}
                  max={48}
                  placeholder="0"
                  aria-label="Session hours"
                  className="input mono"
                  style={{ width: 54, padding: "4px 6px", fontSize: 13 }}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                />
                <span className="text-muted" style={{ fontSize: 12 }}>h</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  placeholder="0"
                  aria-label="Session minutes"
                  className="input mono"
                  style={{ width: 54, padding: "4px 6px", fontSize: 13 }}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                <span className="text-muted" style={{ fontSize: 12 }}>m</span>
              </div>
            </div>

            {pastNames.length > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span className="text-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                  Saved Players:
                </span>
                {pastNames.map((n) => {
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
                        padding: "3px 9px",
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
                    {mode === "stacks" ? (
                      <>
                        <th>Buy-In ($)</th>
                        <th>Final ($)</th>
                        <th className="right">Net</th>
                      </>
                    ) : (
                      <th>Net Up/Down ($)</th>
                    )}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const netVal =
                      mode === "stacks"
                        ? fromCents(toCents(Number(r.final) || 0) - toCents(Number(r.buyIn) || 0))
                        : Number(r.net) || 0;

                    return (
                      <tr key={r.id}>
                        <td style={{ minWidth: 120 }}>
                          <input
                            list="past-player-names"
                            className="input"
                            placeholder={`Player ${idx + 1}`}
                            value={r.name}
                            onChange={(e) => updateRow(r.id, { name: e.target.value })}
                            onBlur={(e) => rememberName(e.target.value)}
                          />
                        </td>
                        {mode === "stacks" ? (
                          <>
                            <td style={{ minWidth: 90 }}>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                className="input mono"
                                placeholder="0"
                                value={r.buyIn}
                                onChange={(e) => updateRow(r.id, { buyIn: e.target.value })}
                              />
                            </td>
                            <td style={{ minWidth: 90 }}>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                className="input mono"
                                placeholder="0"
                                value={r.final}
                                onChange={(e) => updateRow(r.id, { final: e.target.value })}
                              />
                            </td>
                            <td className="right mono">
                              <span
                                className={
                                  netVal > 0 ? "text-up" : netVal < 0 ? "text-down" : "text-muted"
                                }
                              >
                                {formatCurrency(netVal, { signed: true })}
                              </span>
                            </td>
                          </>
                        ) : (
                          <td style={{ minWidth: 120 }}>
                            <input
                              type="number"
                              step="any"
                              className="input mono"
                              placeholder="e.g. 45 or -20"
                              value={r.net}
                              onChange={(e) => updateRow(r.id, { net: e.target.value })}
                            />
                          </td>
                        )}
                        <td style={{ width: 36 }}>
                          {rows.length > 2 && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => removeRow(r.id)}
                              aria-label="Remove player"
                              title="Remove player"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, flexWrap: "wrap", gap: 8 }}>
              <button type="button" id="calc-add-player" className="btn btn-sm" onClick={addRow}>
                + Add Player
              </button>
              {mode === "stacks" && (
                <div className="text-muted" style={{ fontSize: 13 }}>
                  Buy-ins: <strong className="mono">{formatCurrency(computed.totalBuyIn)}</strong>{" "}
                  • Finals: <strong className="mono">{formatCurrency(computed.totalFinal)}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Right: Settlement Plan */}
          <div className="card stack-md">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                2. Optimal Transfers
              </h2>
              {computed.entries.length >= 2 && (
                computed.isBalanced ? (
                  <span className="badge badge-up">Balanced</span>
                ) : (
                  <span className="badge badge-warn">
                    Off by {formatCurrency(computed.discrepancy, { signed: true })}
                  </span>
                )
              )}
            </div>

            {!computed.isBalanced && computed.entries.length >= 2 && (
              <div className="alert alert-warn">
                {computed.discrepancy > 0
                  ? `Total cash-outs exceed buy-ins by ${formatCurrency(computed.discrepancy)}. Check chip counts.`
                  : `Total cash-outs are short of buy-ins by ${formatCurrency(Math.abs(computed.discrepancy))}. Check for missing chips or unlogged rebuys.`}
              </div>
            )}

            {computed.entries.length < 2 ? (
              <p className="text-muted" style={{ margin: 0 }}>
                Enter at least two named players with balances to calculate settlements.
              </p>
            ) : computed.transfers.length === 0 ? (
              <p className="text-muted" style={{ margin: 0 }}>
                Everyone is even — no transfers needed.
              </p>
            ) : (
              <div className="stack-md" style={{ gap: 8 }}>
                {computed.transfers.map((t) => {
                  const key = transferKey(t.from, t.to, t.amount);
                  const isPaid = !!paidMap[key];
                  return (
                    <label
                      key={key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--border)",
                        background: isPaid ? "var(--up-bg)" : "var(--surface-subtle)",
                        cursor: "pointer",
                        textDecoration: isPaid ? "line-through" : "none",
                        opacity: isPaid ? 0.78 : 1,
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={isPaid}
                          onChange={() =>
                            setPaidMap((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                        />
                        <span>
                          <strong>{t.from}</strong>{" "}
                          <span className="text-muted">pays</span>{" "}
                          <strong>{t.to}</strong>
                        </span>
                      </span>
                      <span className="mono" style={{ fontWeight: 700, fontSize: 15 }}>
                        {formatCurrency(t.amount)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {saveErr && <div className="alert alert-error">{saveErr}</div>}
            {saveMsg && (
              <div className="alert alert-success" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span>{saveMsg}</span>
                <button className="btn btn-sm" onClick={() => navigate("/history")}>
                  View History
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
              <button
                type="button"
                id="calc-copy-btn"
                className="btn"
                disabled={computed.transfers.length === 0}
                onClick={handleCopy}
              >
                {copied ? "Copied!" : "Copy Summary"}
              </button>
              <button
                type="button"
                id="calc-save-btn"
                className="btn btn-primary"
                disabled={!computed.isBalanced || computed.entries.length < 2}
                onClick={handleSaveToHistory}
              >
                Save to History
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

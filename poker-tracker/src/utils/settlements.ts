// src/utils/settlements.ts

export type SettlementTransfer = {
  from: string;
  to: string;
  amount: number;
  paid?: boolean;
};

export type NetEntry = {
  name: string;
  net: number; // positive = owed money (winner), negative = owes money (loser)
};

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatCurrency(amount: number, opts?: { signed?: boolean }): string {
  const cents = toCents(amount);
  const abs = Math.abs(cents) / 100;
  const formatted =
    abs % 1 === 0
      ? abs.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (cents < 0) return `-$${formatted}`;
  if (opts?.signed && cents > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

/**
 * Computes the minimum-transfer settlement plan using integer cents
 * to avoid floating-point rounding discrepancies.
 */
export function computeOptimalSettlements(entries: NetEntry[]): {
  transfers: SettlementTransfer[];
  discrepancy: number;
} {
  const valid = entries
    .map((e) => ({ name: e.name.trim(), cents: toCents(e.net) }))
    .filter((e) => e.name.length > 0 && e.cents !== 0);

  const totalCents = valid.reduce((acc, e) => acc + e.cents, 0);

  const receivers = valid
    .filter((e) => e.cents > 0)
    .map((e) => ({ ...e }))
    .sort((a, b) => b.cents - a.cents);

  const payers = valid
    .filter((e) => e.cents < 0)
    .map((e) => ({ name: e.name, cents: -e.cents })) // positive debt
    .sort((a, b) => b.cents - a.cents);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < payers.length && j < receivers.length) {
    const payer = payers[i];
    const receiver = receivers[j];
    const amountCents = Math.min(payer.cents, receiver.cents);

    if (amountCents > 0) {
      transfers.push({
        from: payer.name,
        to: receiver.name,
        amount: fromCents(amountCents),
        paid: false,
      });
      payer.cents -= amountCents;
      receiver.cents -= amountCents;
    }

    if (payer.cents === 0) i++;
    if (receiver.cents === 0) j++;
  }

  return {
    transfers,
    discrepancy: fromCents(totalCents),
  };
}

export function formatSettlementsText(
  transfers: SettlementTransfer[],
  header?: string
): string {
  const lines: string[] = [];
  if (header) lines.push(header);
  if (transfers.length === 0) {
    lines.push("Everyone is even — no transfers needed.");
  } else {
    for (const t of transfers) {
      const status = t.paid ? " [PAID]" : "";
      lines.push(`${t.from} -> ${t.to}: ${formatCurrency(t.amount)}${status}`);
    }
  }
  return lines.join("\n");
}

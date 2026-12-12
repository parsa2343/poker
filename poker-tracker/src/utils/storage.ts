// src/utils/storage.ts
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { toCents, fromCents } from "./settlements";

export type Transfer = {
  from: string;
  to: string;
  amount: number;
  paid?: boolean;
};

export type PlayerInput = {
  name: string;
  buyIn: number;
  final: number;
};

export type SaveGamePayload = {
  date: string; // YYYY-MM-DD
  title?: string;
  notes?: string;
  durationMinutes?: number;
  players: PlayerInput[];
  settlements: Transfer[];
};

export type Game = SaveGamePayload & {
  id: string;
  createdAt: number;
};

const INDEX_KEY = "poker_games_index"; // stores GameIndexItem[]
const GAME_PREFIX = "poker_game_";
const ROSTER_KEY = "poker_players_roster"; // stores string[]

export type GameIndexItem = {
  id: string; // e.g., "2025-10-21" or "2025-10-21__#2"
  date: string; // YYYY-MM-DD
  title?: string;
  durationMinutes?: number;
  hasSettlements: boolean;
  playerCount?: number;
  totalPot?: number;
  createdAt: number;
};

const toMoney = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return fromCents(toCents(n));
};

const sumCents = (ns: number[]) => ns.reduce((a, b) => a + toCents(b), 0);

function readIndex(): GameIndexItem[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr as GameIndexItem[];
  } catch {
    return [];
  }
}

function writeIndex(items: GameIndexItem[]) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(items));
}

function generateId(date: string): string {
  const baseDate = String(date).slice(0, 10);
  let id = baseDate;
  let n = 2;
  while (localStorage.getItem(GAME_PREFIX + id)) {
    id = `${baseDate}__#${n++}`;
  }
  return id;
}

function buildIndexEntry(game: Game): GameIndexItem {
  const totalPot = fromCents(sumCents(game.players.map((p) => p.buyIn)));
  return {
    id: game.id,
    date: game.date,
    title: game.title?.trim() || undefined,
    durationMinutes: game.durationMinutes,
    hasSettlements: game.settlements.length > 0,
    playerCount: game.players.length,
    totalPot,
    createdAt: game.createdAt,
  };
}

// Public API
export function saveGame(
  payload: SaveGamePayload
): { ok: true; id: string } | { error: string } {
  const players = (payload.players || [])
    .map((p) => ({
      name: String(p?.name ?? "").trim(),
      buyIn: toMoney(p?.buyIn),
      final: toMoney(p?.final),
    }))
    .filter((p) => p.name.length > 0);

  if (players.length < 2) {
    return { error: "Please enter at least two players." };
  }

  // Check duplicate names (case-insensitive)
  const seen = new Set<string>();
  for (const p of players) {
    const key = p.name.toLowerCase();
    if (seen.has(key)) {
      return { error: `Duplicate player name "${p.name}". Combine their stacks into one row.` };
    }
    seen.add(key);
  }

  const totalBuyCents = sumCents(players.map((p) => p.buyIn));
  const totalFinCents = sumCents(players.map((p) => p.final));
  if (totalBuyCents !== totalFinCents) {
    return {
      error: `Totals must match. Buy-ins=$${fromCents(totalBuyCents)}, Finals=$${fromCents(totalFinCents)}`,
    };
  }

  const settlements = (payload.settlements || []).map((s) => ({
    from: String(s?.from ?? "").trim(),
    to: String(s?.to ?? "").trim(),
    amount: toMoney(s?.amount),
    paid: Boolean(s?.paid),
  }));

  const durationMinutes =
    typeof payload.durationMinutes === "number" &&
    Number.isFinite(payload.durationMinutes) &&
    payload.durationMinutes > 0
      ? Math.round(payload.durationMinutes)
      : undefined;

  const dateStr = (payload.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const id = generateId(dateStr);
  const game: Game = {
    id,
    date: dateStr,
    title: payload.title?.trim() || undefined,
    notes: payload.notes?.trim() || undefined,
    durationMinutes,
    players,
    settlements,
    createdAt: Date.now(),
  };

  localStorage.setItem(GAME_PREFIX + id, JSON.stringify(game));
  rememberPlayerNames(players.map((p) => p.name));

  const index = readIndex();
  index.push(buildIndexEntry(game));
  index.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  writeIndex(index);

  return { ok: true, id };
}

export function updateGameById(
  id: string,
  updater: (prev: Game) => Game
): { ok: true; game: Game } | { error: string } {
  const existing = readGameById(id);
  if (!existing) return { error: "Game not found" };

  const updated = updater(existing);
  localStorage.setItem(GAME_PREFIX + id, JSON.stringify(updated));

  const index = readIndex();
  const idx = index.findIndex((g) => g.id === id);
  const entry = buildIndexEntry(updated);
  if (idx >= 0) {
    index[idx] = entry;
  } else {
    index.push(entry);
  }
  index.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  writeIndex(index);

  return { ok: true, game: updated };
}

export function listGames(): GameIndexItem[] {
  const index = readIndex();
  return [...index].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id)
  );
}

export function readGameById(id: string): Game | null {
  const raw = localStorage.getItem(GAME_PREFIX + id);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Game;
  } catch {
    return null;
  }
}

export function readAllGames(): Game[] {
  const index = listGames();
  const games: Game[] = [];
  for (const item of index) {
    const g = readGameById(item.id);
    if (g) games.push(g);
  }
  return games;
}

export function deleteGameById(id: string) {
  localStorage.removeItem(GAME_PREFIX + id);
  const index = readIndex().filter((g) => g.id !== id);
  writeIndex(index);
}

export function renameGameId(
  oldId: string,
  newId: string
): { ok: true; id: string } | { error: string } {
  const trimmedNew = newId.trim();
  if (!oldId || !trimmedNew) return { error: "Missing ids" };
  if (localStorage.getItem(GAME_PREFIX + trimmedNew)) {
    return { error: "A game with that ID already exists" };
  }

  const game = readGameById(oldId);
  if (!game) return { error: "Game not found" };

  const newGame: Game = { ...game, id: trimmedNew };
  localStorage.setItem(GAME_PREFIX + trimmedNew, JSON.stringify(newGame));
  localStorage.removeItem(GAME_PREFIX + oldId);

  const index = readIndex();
  const entry = index.find((g) => g.id === oldId);
  if (entry) {
    entry.id = trimmedNew;
  }
  writeIndex(index);

  return { ok: true, id: trimmedNew };
}

function readRoster(): string[] {
  try {
    const raw = localStorage.getItem(ROSTER_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map((x) => String(x || "").trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function rememberPlayerNames(names: string[]): string[] {
  const existing = readRoster();
  const byLower = new Map<string, string>();
  for (const n of existing) {
    byLower.set(n.toLowerCase(), n);
  }
  for (const raw of names) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    if (!byLower.has(clean.toLowerCase())) {
      byLower.set(clean.toLowerCase(), clean);
    }
  }
  const merged = Array.from(byLower.values()).sort((a, b) => a.localeCompare(b));
  localStorage.setItem(ROSTER_KEY, JSON.stringify(merged));
  return merged;
}

export function removePlayerFromRoster(name: string): string[] {
  const target = name.trim().toLowerCase();
  const next = readRoster().filter((n) => n.toLowerCase() !== target);
  localStorage.setItem(ROSTER_KEY, JSON.stringify(next));
  return next;
}

export function getAllPlayerNames(): string[] {
  const games = readAllGames();
  const byLower = new Map<string, string>();
  for (const n of readRoster()) {
    byLower.set(n.toLowerCase(), n);
  }
  for (const game of games) {
    if (Array.isArray(game?.players)) {
      for (const p of game.players) {
        const n = String(p?.name ?? "").trim();
        if (n && !byLower.has(n.toLowerCase())) {
          byLower.set(n.toLowerCase(), n);
        }
      }
    }
  }
  return Array.from(byLower.values()).sort((a, b) => a.localeCompare(b));
}

export function exportGamesAsJSON(): void {
  const games = readAllGames();
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    roster: readRoster(),
    games,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  saveAs(blob, `poker-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

export function importGamesFromJSON(
  rawJson: string
): { imported: number; skipped: number } | { error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (Array.isArray(parsed?.roster)) {
      rememberPlayerNames(parsed.roster);
    }
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.games)
      ? parsed.games
      : [];

    if (list.length === 0) {
      return { error: "No games found in JSON file." };
    }

    let imported = 0;
    let skipped = 0;

    for (const item of list) {
      const g = item as Partial<Game>;
      if (!g || !Array.isArray(g.players) || g.players.length < 2) {
        skipped++;
        continue;
      }
      const res = saveGame({
        date: g.date || new Date().toISOString().slice(0, 10),
        title: g.title,
        notes: g.notes,
        durationMinutes: g.durationMinutes,
        players: g.players,
        settlements: Array.isArray(g.settlements) ? g.settlements : [],
      });
      if ("ok" in res) imported++;
      else skipped++;
    }

    return { imported, skipped };
  } catch {
    return { error: "Invalid JSON file." };
  }
}

export function exportGamesAsXLSX(): void {
  const games = readAllGames();
  const sessionRows: Record<string, string | number>[] = [];
  const settlementRows: Record<string, string | number>[] = [];

  for (const g of games) {
    for (const p of g.players) {
      sessionRows.push({
        GameID: g.id,
        Date: g.date,
        Title: g.title || "",
        DurationMinutes: g.durationMinutes ?? "",
        Player: p.name,
        BuyIn: p.buyIn,
        Final: p.final,
        Net: fromCents(toCents(p.final) - toCents(p.buyIn)),
      });
    }
    for (const s of g.settlements) {
      settlementRows.push({
        GameID: g.id,
        Date: g.date,
        From: s.from,
        To: s.to,
        Amount: s.amount,
        Paid: s.paid ? "Yes" : "No",
      });
    }
  }

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(sessionRows);
  const ws2 = XLSX.utils.json_to_sheet(settlementRows);
  XLSX.utils.book_append_sheet(wb, ws1, "Sessions");
  XLSX.utils.book_append_sheet(wb, ws2, "Settlements");

  const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbOut], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  saveAs(blob, `poker-history-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function loadSampleGames(): number {
  const today = new Date();
  const daysAgo = (d: number) => {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - d);
    return dt.toISOString().slice(0, 10);
  };

  const samples: SaveGamePayload[] = [
    {
      date: daysAgo(28),
      title: "Friday $0.25/$0.50",
      durationMinutes: 180,
      players: [
        { name: "Alex", buyIn: 40, final: 85 },
        { name: "Sam", buyIn: 60, final: 42 },
        { name: "Jordan", buyIn: 40, final: 13 },
        { name: "Taylor", buyIn: 40, final: 40 },
      ],
      settlements: [
        { from: "Jordan", to: "Alex", amount: 27, paid: true },
        { from: "Sam", to: "Alex", amount: 18, paid: true },
      ],
    },
    {
      date: daysAgo(21),
      title: "Saturday Home Game",
      durationMinutes: 240,
      players: [
        { name: "Alex", buyIn: 50, final: 20 },
        { name: "Sam", buyIn: 50, final: 112 },
        { name: "Jordan", buyIn: 50, final: 45 },
        { name: "Casey", buyIn: 50, final: 23 },
      ],
      settlements: [
        { from: "Alex", to: "Sam", amount: 30, paid: true },
        { from: "Casey", to: "Sam", amount: 27, paid: true },
        { from: "Jordan", to: "Sam", amount: 5, paid: true },
      ],
    },
    {
      date: daysAgo(14),
      title: "Midweek Turbo",
      durationMinutes: 150,
      players: [
        { name: "Alex", buyIn: 40, final: 68 },
        { name: "Sam", buyIn: 40, final: 15 },
        { name: "Jordan", buyIn: 60, final: 87 },
        { name: "Casey", buyIn: 40, final: 10 },
      ],
      settlements: [
        { from: "Casey", to: "Alex", amount: 28, paid: true },
        { from: "Casey", to: "Jordan", amount: 2, paid: true },
        { from: "Sam", to: "Jordan", amount: 25, paid: true },
      ],
    },
    {
      date: daysAgo(7),
      title: "Friday Night $1/$2",
      durationMinutes: 210,
      players: [
        { name: "Alex", buyIn: 100, final: 165 },
        { name: "Sam", buyIn: 100, final: 75 },
        { name: "Jordan", buyIn: 100, final: 50 },
        { name: "Taylor", buyIn: 100, final: 110 },
      ],
      settlements: [
        { from: "Jordan", to: "Alex", amount: 50, paid: true },
        { from: "Sam", to: "Alex", amount: 15, paid: false },
        { from: "Sam", to: "Taylor", amount: 10, paid: false },
      ],
    },
  ];

  let count = 0;
  for (const s of samples) {
    const res = saveGame(s);
    if ("ok" in res) count++;
  }
  return count;
}
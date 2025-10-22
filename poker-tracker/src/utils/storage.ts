// src/utils/storage.ts

export type Transfer = { from: string; to: string; amount: number };
export type PlayerInput = { name: string; buyIn: number; final: number };

export type SaveGamePayload = {
  date: string; // YYYY-MM-DD
  players: PlayerInput[];
  settlements: Transfer[];
};

export type Game = SaveGamePayload & { id: string; createdAt: number };

const INDEX_KEY = "poker_games_index"; // stores GameIndexItem[]
const GAME_PREFIX = "poker_game_";

export type GameIndexItem = {
  id: string;            // e.g., "2025-10-21" or "2025-10-21__#2"
  date: string;          // YYYY-MM-DD
  hasSettlements: boolean;
  createdAt: number;     // for sorting fallback
};

// Helpers
const toWhole = (v: any) => Math.max(0, Math.floor(Number(v) || 0));
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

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

// Public API
export function saveGame(payload: SaveGamePayload): { ok: true; id: string } | { error: string } {
  const players = (payload.players || [])
    .map((p) => ({ name: String(p?.name ?? "").trim(), buyIn: toWhole(p?.buyIn), final: toWhole(p?.final) }))
    .filter((p) => p.name.length > 0);

  if (players.length < 2) return { error: "Please enter at least two players." };

  const totalBuy = sum(players.map((p) => p.buyIn));
  const totalFin = sum(players.map((p) => p.final));
  if (totalBuy !== totalFin) return { error: `Totals must match. Buy-ins=$${totalBuy}, Finals=$${totalFin}` };

  const settlements = (payload.settlements || []).map((s) => ({
    from: String(s?.from ?? "").trim(),
    to: String(s?.to ?? "").trim(),
    amount: toWhole(s?.amount),
  }));

  const id = generateId(payload.date);
  const game: Game = { id, date: payload.date.slice(0, 10), players, settlements, createdAt: Date.now() };

  localStorage.setItem(GAME_PREFIX + id, JSON.stringify(game));

  const index = readIndex();
  index.push({
    id,
    date: game.date,
    hasSettlements: settlements.length > 0,
    createdAt: game.createdAt,
  });
  // Sort newest first by date, then by id
  index.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  writeIndex(index);

  return { ok: true, id };
}

export function listGames(): GameIndexItem[] {
  const index = readIndex();
  return [...index].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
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

export function deleteGameById(id: string) {
  localStorage.removeItem(GAME_PREFIX + id);
  const index = readIndex().filter((g) => g.id !== id);
  writeIndex(index);
}

export function renameGameId(oldId: string, newId: string): { ok: true; id: string } | { error: string } {
  if (!oldId || !newId) return { error: "Missing ids" };
  if (localStorage.getItem(GAME_PREFIX + newId)) return { error: "newId already exists" };

  const raw = localStorage.getItem(GAME_PREFIX + oldId);
  if (!raw) return { error: "Game not found" };

  let game: Game;
  try {
    game = JSON.parse(raw) as Game;
  } catch {
    return { error: "Game not found" };
  }

  const newGame = { ...game, id: newId };
  localStorage.setItem(GAME_PREFIX + newId, JSON.stringify(newGame));
  localStorage.removeItem(GAME_PREFIX + oldId);

  const index = readIndex();
  const entry = index.find((g) => g.id === oldId);
  if (entry) {
    entry.id = newId;
  }
  writeIndex(index);

  return { ok: true, id: newId };
}

// In src/utils/storage.ts
export function getAllPlayerNames(): string[] {
  const index = (function readIndex() {
    try {
      const raw = localStorage.getItem("poker_games_index");
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  })();

  const namesSet = new Set<string>();
  for (const item of index) {
    const key = "poker_game_" + item.id;
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const game = JSON.parse(raw);
      if (Array.isArray(game?.players)) {
        for (const p of game.players) {
          const n = String(p?.name ?? "").trim();
          if (n) namesSet.add(n);
        }
      }
    } catch {
      // skip malformed record
    }
  }
  return Array.from(namesSet).sort((a, b) => a.localeCompare(b));
}
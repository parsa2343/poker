// src/utils/analytics.ts
import type { Game } from "./storage";
import { toCents, fromCents } from "./settlements";

export type Timeframe = "all" | "30d" | "90d" | "ytd";

export type SessionPoint = {
  gameId: string;
  date: string;
  title?: string;
  durationMinutes?: number;
  buyIn: number;
  final: number;
  net: number;
  cumulativeNet: number;
};

export type PlayerStats = {
  name: string;
  gamesCount: number;
  winsCount: number;
  lossesCount: number;
  evenCount: number;
  winRate: number; // 0..100
  totalBuyIn: number;
  totalFinal: number;
  totalNet: number;
  avgNet: number;
  roiPct: number;
  totalMinutes: number;
  hourlyRate: number | null; // null if no session durations recorded
  bestSession: number;
  worstSession: number;
  currentStreak: { type: "W" | "L" | "E"; count: number };
  timeline: SessionPoint[];
};

export function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return "—";
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function filterGamesByTimeframe(games: Game[], timeframe: Timeframe): Game[] {
  if (timeframe === "all") return games;
  const now = new Date();
  let cutoffStr = "";

  if (timeframe === "30d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 30);
    cutoffStr = d.toISOString().slice(0, 10);
  } else if (timeframe === "90d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 90);
    cutoffStr = d.toISOString().slice(0, 10);
  } else if (timeframe === "ytd") {
    cutoffStr = `${now.getFullYear()}-01-01`;
  }

  return games.filter((g) => g.date >= cutoffStr);
}

export function computePlayerStats(games: Game[]): PlayerStats[] {
  const chronological = [...games].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id)
  );

  const map = new Map<
    string,
    {
      displayName: string;
      buyCents: number;
      finalCents: number;
      netCents: number;
      totalMinutes: number;
      timedNetCents: number;
      winsCount: number;
      lossesCount: number;
      evenCount: number;
      bestCents: number;
      worstCents: number;
      timeline: SessionPoint[];
    }
  >();

  for (const game of chronological) {
    const dur =
      typeof game.durationMinutes === "number" && game.durationMinutes > 0
        ? game.durationMinutes
        : 0;

    for (const p of game.players) {
      const rawName = p.name.trim();
      if (!rawName) continue;
      const key = rawName.toLowerCase();

      const buyCents = toCents(p.buyIn);
      const finalCents = toCents(p.final);
      const netCents = finalCents - buyCents;

      let entry = map.get(key);
      if (!entry) {
        entry = {
          displayName: rawName,
          buyCents: 0,
          finalCents: 0,
          netCents: 0,
          totalMinutes: 0,
          timedNetCents: 0,
          winsCount: 0,
          lossesCount: 0,
          evenCount: 0,
          bestCents: netCents,
          worstCents: netCents,
          timeline: [],
        };
        map.set(key, entry);
      }

      entry.buyCents += buyCents;
      entry.finalCents += finalCents;
      entry.netCents += netCents;
      if (dur > 0) {
        entry.totalMinutes += dur;
        entry.timedNetCents += netCents;
      }
      if (netCents > 0) entry.winsCount++;
      else if (netCents < 0) entry.lossesCount++;
      else entry.evenCount++;

      if (netCents > entry.bestCents) entry.bestCents = netCents;
      if (netCents < entry.worstCents) entry.worstCents = netCents;

      entry.timeline.push({
        gameId: game.id,
        date: game.date,
        title: game.title,
        durationMinutes: dur > 0 ? dur : undefined,
        buyIn: fromCents(buyCents),
        final: fromCents(finalCents),
        net: fromCents(netCents),
        cumulativeNet: fromCents(entry.netCents),
      });
    }
  }

  const results: PlayerStats[] = [];

  for (const entry of map.values()) {
    const gamesCount = entry.timeline.length;
    const totalNet = fromCents(entry.netCents);
    const totalBuyIn = fromCents(entry.buyCents);
    const totalFinal = fromCents(entry.finalCents);

    let streakType: "W" | "L" | "E" = "E";
    let streakCount = 0;
    if (gamesCount > 0) {
      const lastNet = entry.timeline[gamesCount - 1].net;
      streakType = lastNet > 0 ? "W" : lastNet < 0 ? "L" : "E";
      for (let i = gamesCount - 1; i >= 0; i--) {
        const n = entry.timeline[i].net;
        const t = n > 0 ? "W" : n < 0 ? "L" : "E";
        if (t === streakType) streakCount++;
        else break;
      }
    }

    const hourlyRate =
      entry.totalMinutes > 0
        ? fromCents(Math.round((entry.timedNetCents * 60) / entry.totalMinutes))
        : null;

    results.push({
      name: entry.displayName,
      gamesCount,
      winsCount: entry.winsCount,
      lossesCount: entry.lossesCount,
      evenCount: entry.evenCount,
      winRate: gamesCount > 0 ? (entry.winsCount / gamesCount) * 100 : 0,
      totalBuyIn,
      totalFinal,
      totalNet,
      avgNet: gamesCount > 0 ? fromCents(Math.round(entry.netCents / gamesCount)) : 0,
      roiPct: entry.buyCents > 0 ? (entry.netCents / entry.buyCents) * 100 : 0,
      totalMinutes: entry.totalMinutes,
      hourlyRate,
      bestSession: fromCents(entry.bestCents),
      worstSession: fromCents(entry.worstCents),
      currentStreak: { type: streakType, count: streakCount },
      timeline: entry.timeline,
    });
  }

  return results;
}

export function computeGlobalSummary(games: Game[]) {
  let totalVolumeCents = 0;
  let totalMinutes = 0;
  let unpaidTransfersCount = 0;
  let unpaidVolumeCents = 0;
  const playersSet = new Set<string>();

  for (const g of games) {
    if (typeof g.durationMinutes === "number" && g.durationMinutes > 0) {
      totalMinutes += g.durationMinutes;
    }
    for (const p of g.players) {
      totalVolumeCents += toCents(p.buyIn);
      playersSet.add(p.name.trim().toLowerCase());
    }
    for (const s of g.settlements) {
      if (!s.paid) {
        unpaidTransfersCount++;
        unpaidVolumeCents += toCents(s.amount);
      }
    }
  }

  return {
    totalGames: games.length,
    uniquePlayers: playersSet.size,
    totalVolume: fromCents(totalVolumeCents),
    avgPot: games.length > 0 ? fromCents(Math.round(totalVolumeCents / games.length)) : 0,
    totalMinutes,
    unpaidTransfersCount,
    unpaidVolume: fromCents(unpaidVolumeCents),
  };
}

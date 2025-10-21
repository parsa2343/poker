import * as fs from "fs";
import * as path from "path";
import * as XLSX from "xlsx";
import { SaveGamePayload } from "./types";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const MASTER_PATH = path.join(UPLOADS_DIR, "master.xlsx");

export function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function masterExists(): boolean {
  return fs.existsSync(MASTER_PATH);
}

export function readOrCreateWorkbook(): XLSX.WorkBook {
  ensureUploadsDir();
  if (masterExists()) {
    const buf = fs.readFileSync(MASTER_PATH);
    return XLSX.read(buf);
  }
  const wb = XLSX.utils.book_new();
  const info = XLSX.utils.aoa_to_sheet([["Poker Master Workbook"], [""]]);
  XLSX.utils.book_append_sheet(wb, info, "Info");
  return wb;
}

export function saveWorkbook(wb: XLSX.WorkBook) {
  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "buffer" });
  fs.writeFileSync(MASTER_PATH, wbout);
}

function safeSheetName(name: string): string {
  const invalid = /[:\\/?*\[\]]/g;
  let s = name.replace(invalid, "-");
  if (s.length > 31) s = s.slice(0, 31);
  if (s.length === 0) s = "Sheet";
  return s;
}

function deleteSheetIfExists(wb: XLSX.WorkBook, sheetName: string) {
  const idx = wb.SheetNames.indexOf(sheetName);
  if (idx >= 0) {
    wb.SheetNames.splice(idx, 1);
    delete (wb.Sheets as any)[sheetName];
  }
}

// Generate a unique sheet base for a given date, handling duplicates: 2025-10-21, 2025-10-21__#2, etc.
export function getUniqueGameBaseName(wb: XLSX.WorkBook, date: string): string {
  const base = safeSheetName(date);
  if (!wb.SheetNames.includes(base) && !wb.SheetNames.includes(`${base}__Settlements`)) {
    return base;
  }
  let n = 2;
  while (true) {
    const candidate = `${base}__#${n}`;
    const candidateSet = `${candidate}__Settlements`;
    if (!wb.SheetNames.includes(candidate) && !wb.SheetNames.includes(candidateSet)) {
      return candidate;
    }
    n++;
  }
}

export function upsertGameSheets(wb: XLSX.WorkBook, game: SaveGamePayload, forcedBaseName?: string) {
  const mainBase = forcedBaseName ?? safeSheetName(game.date);
  const mainSheet = mainBase;
  const settlementsSheet = safeSheetName(`${mainBase}__Settlements`);

  const rows = game.players.map((p) => ({
    Player: p.name,
    BuyIn: p.buyIn,
    Final: p.final,
    Net: p.final - p.buyIn,
  }));
  const wsPlayers = XLSX.utils.json_to_sheet(rows);

  const rows2 = game.settlements.map((s) => ({
    From: s.from,
    To: s.to,
    Amount: s.amount,
  }));
  const wsSettlements = XLSX.utils.json_to_sheet(rows2.length ? rows2 : [{ From: "", To: "", Amount: 0 }]);

  // Replace if exists
  deleteSheetIfExists(wb, mainSheet);
  deleteSheetIfExists(wb, settlementsSheet);

  XLSX.utils.book_append_sheet(wb, wsPlayers, mainSheet);
  XLSX.utils.book_append_sheet(wb, wsSettlements, settlementsSheet);
}

export type GameIndexItem = {
  id: string;       // sheet base name, e.g., "2025-10-21" or "2025-10-21__#2"
  date: string;     // original date derived from id (first 10 chars)
  hasSettlements: boolean;
};

// List all games by scanning sheet names
export function listGames(wb: XLSX.WorkBook): GameIndexItem[] {
  // A game is identified by a main sheet that does NOT end with "__Settlements"
  const ids = wb.SheetNames.filter((name) => !name.endsWith("__Settlements") && name !== "Info");
  return ids.map((id) => ({
    id,
    date: id.slice(0, 10),
    hasSettlements: wb.SheetNames.includes(`${id}__Settlements`),
  }));
}

// Read a single game from the workbook
export function readGame(wb: XLSX.WorkBook, id: string): SaveGamePayload | null {
  const mainSheet = wb.Sheets[id];
  if (!mainSheet) return null;

  const players = XLSX.utils.sheet_to_json<any>(mainSheet).map((row: any) => ({
    name: String(row.Player ?? "").trim(),
    buyIn: Number(row.BuyIn ?? 0),
    final: Number(row.Final ?? 0),
  }));

  const settlementsSheetName = `${id}__Settlements`;
  const settlementsSheet = wb.Sheets[settlementsSheetName];
  const settlements = settlementsSheet
    ? XLSX.utils.sheet_to_json<any>(settlementsSheet).map((row: any) => ({
        from: String(row.From ?? "").trim(),
        to: String(row.To ?? "").trim(),
        amount: Number(row.Amount ?? 0),
      }))
    : [];

  const date = id.slice(0, 10);
  return { date, players, settlements };
}

// Delete a game (both sheets)
export function deleteGame(wb: XLSX.WorkBook, id: string) {
  deleteSheetIfExists(wb, id);
  deleteSheetIfExists(wb, `${id}__Settlements`);
}

// Rename a game (both sheets)
export function renameGame(wb: XLSX.WorkBook, oldId: string, newBaseId: string) {
  const mainSheet = wb.Sheets[oldId];
  const setSheet = wb.Sheets[`${oldId}__Settlements`];
  if (!mainSheet) throw new Error("Game not found");

  // Copy + delete old, because XLSX lib doesn’t support rename directly
  const players = XLSX.utils.sheet_to_json<any>(mainSheet);
  const wsPlayers = XLSX.utils.json_to_sheet(players);

  let wsSettlements: XLSX.WorkSheet | undefined = undefined;
  if (setSheet) {
    const sets = XLSX.utils.sheet_to_json<any>(setSheet);
    wsSettlements = XLSX.utils.json_to_sheet(sets);
  }

  deleteGame(wb, oldId);

  XLSX.utils.book_append_sheet(wb, wsPlayers, newBaseId);
  if (wsSettlements) {
    XLSX.utils.book_append_sheet(wb, wsSettlements, `${newBaseId}__Settlements`);
  }
}

export function replaceMasterWith(filePath: string) {
  ensureUploadsDir();
  fs.copyFileSync(filePath, MASTER_PATH);
}
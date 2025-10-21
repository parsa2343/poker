import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

export type GameRow = {
  Player: string;
  BuyIn: number;
  Final: number;
  Net: number;
};

export type SettlementRow = {
  From: string;
  To: string;
  Amount: number;
};

export async function readXlsxFile(file: File): Promise<XLSX.WorkBook> {
  const buf = await file.arrayBuffer();
  return XLSX.read(buf);
}

export function createEmptyMasterWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const info = XLSX.utils.aoa_to_sheet([["Poker Master Workbook"], [""]]);
  XLSX.utils.book_append_sheet(wb, info, "Info");
  return wb;
}

export function upsertGameWorksheet(
  wb: XLSX.WorkBook,
  args: {
    date: string; // YYYY-MM-DD
    players: { name: string; buyIn: number; final: number }[];
    settlements: { from: string; to: string; amount: number }[];
  }
) {
  const sheetName = safeSheetName(args.date);

  const rows: GameRow[] = args.players.map((p) => ({
    Player: p.name,
    BuyIn: p.buyIn,
    Final: p.final,
    Net: p.final - p.buyIn,
  }));
  const wsPlayers = XLSX.utils.json_to_sheet(rows);

  const settlementsSheetName = safeSheetName(`${args.date}__Settlements`);
  const rows2: SettlementRow[] = args.settlements.map((s) => ({
    From: s.from,
    To: s.to,
    Amount: s.amount,
  }));
  const wsSettlements = XLSX.utils.json_to_sheet(
    rows2.length ? rows2 : [{ From: "", To: "", Amount: 0 }]
  );

  deleteSheetIfExists(wb, sheetName);
  deleteSheetIfExists(wb, settlementsSheetName);

  XLSX.utils.book_append_sheet(wb, wsPlayers, sheetName);
  XLSX.utils.book_append_sheet(wb, wsSettlements, settlementsSheetName);
}

export function exportWorkbook(wb: XLSX.WorkBook, fileName: string) {
  const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbout], { type: "application/octet-stream" });
  saveAs(blob, fileName);
}

function deleteSheetIfExists(wb: XLSX.WorkBook, sheetName: string) {
  const idx = wb.SheetNames.indexOf(sheetName);
  if (idx >= 0) {
    wb.SheetNames.splice(idx, 1);
    delete (wb.Sheets as any)[sheetName];
  }
}

function safeSheetName(name: string): string {
  const invalid = /[:\\/?*\[\]]/g;
  let s = name.replace(invalid, "-");
  if (s.length > 31) s = s.slice(0, 31);
  if (s.length === 0) s = "Sheet";
  return s;
}
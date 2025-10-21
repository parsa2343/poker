import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs";
import { SaveGamePayload } from "./types";
import {
  ensureUploadsDir,
  masterExists,
  readOrCreateWorkbook,
  saveWorkbook,
  upsertGameSheets,
  replaceMasterWith,
  listGames,
  readGame,
  deleteGame,
  getUniqueGameBaseName,
  renameGame,
} from "./excel";

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

ensureUploadsDir();

const upload = multer({ dest: path.join(process.cwd(), "tmp") });

// Upload/replace master
app.post("/api/master/upload", upload.single("file"), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    replaceMasterWith(req.file.path);
    fs.unlink(req.file.path, () => {});
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Upload failed" });
  }
});

// Master exists?
app.get("/api/master/exists", (_req, res) => {
  return res.json({ exists: masterExists() });
});

// Download master
app.get("/api/master/download", (_req, res) => {
  if (!masterExists()) return res.status(404).json({ error: "No master.xlsx yet" });
  const filePath = path.join(process.cwd(), "uploads", "master.xlsx");
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename="master.xlsx"`);
  fs.createReadStream(filePath).pipe(res);
});

// Create a game (assign unique id if duplicate date)
app.post("/api/games", (req, res) => {
  try {
    const payload = req.body as SaveGamePayload;
    if (
      !payload?.date ||
      !Array.isArray(payload.players) ||
      !Array.isArray(payload.settlements)
    ) {
      return res.status(400).json({ error: "Invalid payload" });
    }

    const wb = readOrCreateWorkbook();
    const baseId = getUniqueGameBaseName(wb, payload.date); // unique per date
    upsertGameSheets(wb, payload, baseId);
    saveWorkbook(wb);

    return res.json({ ok: true, id: baseId });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to save game" });
  }
});

// List all games
app.get("/api/games", (_req, res) => {
  try {
    if (!masterExists()) return res.json({ games: [] });
    const wb = readOrCreateWorkbook();
    const games = listGames(wb);
    return res.json({ games });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to list games" });
  }
});

// Read single game by id
app.get("/api/games/:id", (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "Missing id" });
    if (!masterExists()) return res.status(404).json({ error: "No master.xlsx" });

    const wb = readOrCreateWorkbook();
    const game = readGame(wb, id);
    if (!game) return res.status(404).json({ error: "Game not found" });

    return res.json({ game });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to read game" });
  }
});

// Delete a game
app.delete("/api/games/:id", (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "Missing id" });
    if (!masterExists()) return res.status(404).json({ error: "No master.xlsx" });

    const wb = readOrCreateWorkbook();
    deleteGame(wb, id);
    saveWorkbook(wb);

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to delete game" });
  }
});

// Rename a game
app.post("/api/games/:id/rename", (req, res) => {
  try {
    const { id } = req.params;
    const { newId } = req.body as { newId?: string };
    if (!id || !newId) return res.status(400).json({ error: "Missing id or newId" });

    const wb = readOrCreateWorkbook();
    if (wb.SheetNames.includes(newId) || wb.SheetNames.includes(`${newId}__Settlements`)) {
      return res.status(409).json({ error: "newId already exists" });
    }

    renameGame(wb, id, newId);
    saveWorkbook(wb);

    return res.json({ ok: true, id: newId });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to rename game" });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Backend listening on http://localhost:${PORT}`));
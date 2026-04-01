const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const db = require("./db");

const app = express();
app.use(cors());
app.use(express.json());

// Frontend
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));

app.get("/", (req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// SENHA RAIZ FIXA
const ROOT_CLEAR_PASS = "Thiago1998";

function nowISO() {
  return new Date().toISOString();
}

function getSetting(key) {
  const row = db.prepare("SELECT value FROM settings WHERE key=?").get(key);
  return row ? row.value : null;
}

/* =========================
   AUTH
========================= */
app.post("/api/login", (req, res) => {
  const { role, password } = req.body;

  if (!role || typeof password !== "string") {
    return res.status(400).json({ ok: false, msg: "Dados inválidos" });
  }

  if (role === "PROFESSOR") return res.json({ ok: password === getSetting("PASS_PROFESSOR") });
  if (role === "SECRETARIA") return res.json({ ok: password === getSetting("PASS_SECRETARIA") });
  if (role === "ADM") return res.json({ ok: password === getSetting("PASS_ADM") });

  return res.status(400).json({ ok: false, msg: "Role inválida" });
});

/* =========================
   SETTINGS
========================= */
app.get("/api/settings", (_req, res) => {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  res.json(rows);
});

app.post("/api/settings", (req, res) => {
  const { key, value } = req.body;
  if (!key || typeof value !== "string") return res.status(400).json({ ok: false });

  db.prepare(`
    INSERT INTO settings(key,value) VALUES(?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value
  `).run(key, value);

  res.json({ ok: true });
});

/* =========================
   TECHNICIANS
========================= */
app.get("/api/technicians", (_req, res) => {
  const rows = db.prepare("SELECT id, name FROM technicians ORDER BY name").all();
  res.json(rows);
});

app.post("/api/technicians", (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ ok: false, msg: "Nome inválido" });

  try {
    db.prepare("INSERT INTO technicians(name) VALUES (?)").run(name);
    res.json({ ok: true });
  } catch {
    res.status(409).json({ ok: false, msg: "Técnico já existe" });
  }
});

app.delete("/api/technicians/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, msg: "ID inválido" });

  const tech = db.prepare("SELECT id, name FROM technicians WHERE id=?").get(id);
  if (!tech) return res.status(404).json({ ok: false, msg: "Técnico não encontrado" });

  const used = db.prepare("SELECT COUNT(*) as c FROM tickets WHERE technician_name=?").get(tech.name).c;
  if (used > 0) {
    return res.status(409).json({
      ok: false,
      msg: "Este técnico já foi usado em chamados. Não é possível remover."
    });
  }

  const info = db.prepare("DELETE FROM technicians WHERE id=?").run(id);
  res.json({ ok: info.changes > 0 });
});

/* =========================
   TICKETS
========================= */
app.post("/api/tickets", (req, res) => {
  const { type, requester_name, room_or_location, subject, technician_name } = req.body;

  if (!type || !requester_name || !room_or_location || !subject || !technician_name) {
    return res.status(400).json({ ok: false, msg: "Preencha tudo" });
  }
  if (type !== "PROFESSOR" && type !== "SECRETARIA") {
    return res.status(400).json({ ok: false, msg: "Tipo inválido" });
  }

  const info = db.prepare(`
    INSERT INTO tickets(type, requester_name, room_or_location, subject, technician_name, status, created_at)
    VALUES(?,?,?,?,?,'ATIVO',?)
  `).run(type, requester_name, room_or_location, subject, technician_name, nowISO());

  const ticket = db.prepare("SELECT * FROM tickets WHERE id=?").get(info.lastInsertRowid);

  io.emit("new_ticket", ticket);
  res.json({ ok: true, id: ticket.id });
});

app.get("/api/tickets/active", (_req, res) => {
  const rows = db.prepare(`
    SELECT * FROM tickets
    WHERE status='ATIVO'
    ORDER BY datetime(created_at) DESC
  `).all();
  res.json(rows);
});

app.get("/api/tickets/closed", (_req, res) => {
  const rows = db.prepare(`
    SELECT * FROM tickets
    WHERE status='ENCERRADO'
    ORDER BY datetime(finished_at) DESC
  `).all();
  res.json(rows);
});

app.post("/api/tickets/:id/start", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false });

  db.prepare(`
    UPDATE tickets
    SET started_at=COALESCE(started_at, ?)
    WHERE id=? AND status='ATIVO'
  `).run(nowISO(), id);

  const ticket = db.prepare("SELECT * FROM tickets WHERE id=?").get(id);
  io.emit("ticket_updated", ticket);
  res.json({ ok: true, ticket });
});

app.post("/api/tickets/:id/finish", (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false });

  db.prepare(`
    UPDATE tickets
    SET status='ENCERRADO', finished_at=?
    WHERE id=? AND status='ATIVO'
  `).run(nowISO(), id);

  const ticket = db.prepare("SELECT * FROM tickets WHERE id=?").get(id);
  io.emit("ticket_updated", ticket);
  res.json({ ok: true, ticket });
});

app.post("/api/tickets/clear-closed", (req, res) => {
  const { root_password } = req.body;
  if (root_password !== ROOT_CLEAR_PASS) {
    return res.status(403).json({ ok: false, msg: "Senha raiz incorreta." });
  }

  const info = db.prepare(`DELETE FROM tickets WHERE status='ENCERRADO'`).run();
  io.emit("history_cleared", { deleted: info.changes });
  res.json({ ok: true, deleted: info.changes });
});

/* =========================
   STATS
========================= */
app.get("/api/stats", (_req, res) => {
  const professor = db.prepare(`SELECT COUNT(*) as c FROM tickets WHERE type='PROFESSOR'`).get().c;
  const secretaria = db.prepare(`SELECT COUNT(*) as c FROM tickets WHERE type='SECRETARIA'`).get().c;
  const ativos = db.prepare(`SELECT COUNT(*) as c FROM tickets WHERE status='ATIVO'`).get().c;
  const encerrados = db.prepare(`SELECT COUNT(*) as c FROM tickets WHERE status='ENCERRADO'`).get().c;
  res.json({ professor, secretaria, ativos, encerrados });
});

app.get("/api/stats/technicians", (_req, res) => {
  const rows = db.prepare(`
    SELECT
      technician_name as technician,
      SUM(CASE WHEN status='ATIVO' THEN 1 ELSE 0 END) as ativos,
      SUM(CASE WHEN status='ENCERRADO' THEN 1 ELSE 0 END) as encerrados,
      COUNT(*) as total
    FROM tickets
    GROUP BY technician_name
    ORDER BY total DESC
  `).all();
  res.json(rows);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Rodando em http://localhost:" + PORT));
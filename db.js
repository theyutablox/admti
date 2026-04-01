const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "data.sqlite"));

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS technicians (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('PROFESSOR','SECRETARIA')),
    requester_name TEXT NOT NULL,
    room_or_location TEXT NOT NULL,
    subject TEXT NOT NULL,
    technician_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ATIVO','ENCERRADO')) DEFAULT 'ATIVO',
    created_at TEXT NOT NULL,
    started_at TEXT,
    finished_at TEXT
  );
`);

function setDefault(key, value) {
  const row = db.prepare("SELECT value FROM settings WHERE key=?").get(key);
  if (!row) db.prepare("INSERT INTO settings(key,value) VALUES(?,?)").run(key, value);
}

// Senhas padrão (alteráveis no painel, exceto raiz)
setDefault("PASS_PROFESSOR", "prof123");
setDefault("PASS_SECRETARIA", "sec123");
setDefault("PASS_ADM", "1998");

// Técnico inicial
db.prepare("INSERT OR IGNORE INTO technicians(name) VALUES (?)").run("Técnico 1");

module.exports = db;
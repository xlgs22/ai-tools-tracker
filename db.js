const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'tracker.db');

let db = null;
let SQL = null;

async function getDB() {
  if (db) return db;
  SQL = await initSqlJs();
  try {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } catch {
    db = new SQL.Database();
  }
  db.run('PRAGMA journal_mode=WAL');
  db.run('PRAGMA foreign_keys=ON');
  createSchema();
  save();
  return db;
}

function createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      path TEXT,
      description TEXT,
      last_active TEXT,
      stars INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  // Add last_active column to existing databases
  try {
    db.run(`ALTER TABLE projects ADD COLUMN last_active TEXT`);
  } catch {}
  // Add stars column to existing databases
  try {
    db.run(`ALTER TABLE projects ADD COLUMN stars INTEGER DEFAULT 0`);
  } catch {}

  db.run(`
    CREATE TABLE IF NOT EXISTS tools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tool_id INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(tool_id, name)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS tool_references (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tool_id INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      command TEXT NOT NULL,
      description TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS plugins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tool_id INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      install_cmd TEXT,
      usage_notes TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS tool_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tool_id INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      config_key TEXT NOT NULL,
      config_value TEXT,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS project_tools (
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      tool_id INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
      PRIMARY KEY (project_id, tool_id)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS usage_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      tool_id INTEGER REFERENCES tools(id) ON DELETE SET NULL,
      model_id INTEGER REFERENCES models(id) ON DELETE SET NULL,
      task TEXT NOT NULL,
      notes TEXT,
      outcome TEXT,
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
}

function save() {
  if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function query(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function run(sql, params = []) {
  db.run(sql, params);
  const rid = db.exec("SELECT last_insert_rowid() AS id");
  const lastId = rid.length > 0 ? rid[0].values[0][0] : 0;
  const changes = db.getRowsModified();
  save();
  return { lastInsertRowid: lastId, changes };
}

function close() {
  if (db) {
    save();
    db.close();
    db = null;
  }
}

module.exports = { getDB, query, run, save, close };

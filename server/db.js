import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn(
    "[PulseWA DB] Warning: DATABASE_URL is not set in server/.env. PostgreSQL queries will fail until configured."
  );
}

export const pool = new Pool({
  connectionString,
  ssl:
    process.env.DATABASE_SSL === "true"
      ? { rejectUnauthorized: false }
      : undefined,
});

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

function mapRow(row) {
  return {
    id: row.id,
    userId: row.user_id || null,
    recipient: row.recipient,
    recipientName: row.recipient_name || "",
    message: row.message || "",
    imagePath: row.image_path || null,
    imageName: row.image_name || null,
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
    sentAt: row.sent_at ? new Date(row.sent_at).toISOString() : null,
    repeat: row.repeat || "none",
    status: row.status,
    error: row.error || null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS scheduled_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      recipient TEXT NOT NULL,
      recipient_name TEXT DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      image_path TEXT,
      image_name TEXT,
      scheduled_at TIMESTAMPTZ NOT NULL,
      sent_at TIMESTAMPTZ,
      repeat TEXT NOT NULL DEFAULT 'none',
      status TEXT NOT NULL DEFAULT 'scheduled',
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE scheduled_messages
      ADD COLUMN IF NOT EXISTS user_id TEXT,
      ADD COLUMN IF NOT EXISTS image_path TEXT,
      ADD COLUMN IF NOT EXISTS image_name TEXT;
  `);
}

// --- Users ---
export async function findUserByEmail(email) {
  const { rows } = await pool.query(
    "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
    [email]
  );
  return rows[0] || null;
}

export async function findUserById(id) {
  const { rows } = await pool.query(
    "SELECT * FROM users WHERE id = $1 LIMIT 1",
    [id]
  );
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function createUser({ id, name, email, passwordHash }) {
  const { rows } = await pool.query(
    `INSERT INTO users (id, name, email, password_hash)
     VALUES ($1, $2, LOWER($3), $4)
     RETURNING *`,
    [id, name, email, passwordHash]
  );
  return mapUser(rows[0]);
}

// --- Messages (scoped by userId) ---
export async function getAllMessages(userId) {
  const { rows } = await pool.query(
    "SELECT * FROM scheduled_messages WHERE user_id = $1 ORDER BY created_at DESC",
    [userId]
  );
  return rows.map(mapRow);
}

export async function getMessageById(id, userId) {
  const { rows } = await pool.query(
    "SELECT * FROM scheduled_messages WHERE id = $1 AND user_id = $2",
    [id, userId]
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function insertMessage(item) {
  const { rows } = await pool.query(
    `INSERT INTO scheduled_messages
      (id, user_id, recipient, recipient_name, message, image_path, image_name, scheduled_at, repeat, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      item.id,
      item.userId,
      item.recipient,
      item.recipientName || "",
      item.message || "",
      item.imagePath || null,
      item.imageName || null,
      item.scheduledAt,
      item.repeat || "none",
      item.status,
      item.createdAt,
    ]
  );
  return mapRow(rows[0]);
}

export async function updateMessageStatus(id, { status, sentAt = null, error = null }) {
  const { rows } = await pool.query(
    `UPDATE scheduled_messages
     SET status = $2, sent_at = $3, error = $4
     WHERE id = $1
     RETURNING *`,
    [id, status, sentAt, error]
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function getDueMessages() {
  const { rows } = await pool.query(
    `SELECT * FROM scheduled_messages
     WHERE status = 'scheduled' AND scheduled_at <= NOW() AND user_id IS NOT NULL
     ORDER BY scheduled_at ASC`
  );
  return rows.map(mapRow);
}

export async function deleteMessageById(id, userId) {
  await pool.query(
    "DELETE FROM scheduled_messages WHERE id = $1 AND user_id = $2",
    [id, userId]
  );
}

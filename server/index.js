import dotenv from "dotenv";
import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import multer from "multer";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pino from "pino";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  Browsers,
} from "@whiskeysockets/baileys";
import {
  initDb,
  findUserByEmail,
  findUserById,
  createUser,
  getAllMessages,
  getMessageById,
  insertMessage,
  updateMessageStatus,
  getDueMessages,
  deleteMessageById,
} from "./db.js";
import { hashPassword, verifyPassword, signToken, verifyToken } from "./auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

const PORT = process.env.PORT || 3001;
const AUTH_BASE_DIR = path.join(__dirname, "auth_info");
const UPLOADS_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(AUTH_BASE_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || ".png");
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 16 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed."));
    }
  },
});

const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(UPLOADS_DIR));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "DELETE"],
  },
});

const logger = pino({ level: "silent" });
let dbReady = false;

// Per-user WhatsApp sessions: Map<userId, { sock, isConnecting, state }>
const sessions = new Map();

function getUserAuthDir(userId) {
  return path.join(AUTH_BASE_DIR, userId);
}

function getUserContactsFile(userId) {
  return path.join(getUserAuthDir(userId), "wa_contacts.json");
}

function loadUserContacts(userId) {
  const map = new Map();
  try {
    const file = getUserContactsFile(userId);
    if (fs.existsSync(file)) {
      const list = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const c of list) {
        if (c?.jid) map.set(c.jid, c);
      }
    }
  } catch {
    // ignore
  }
  return map;
}

function saveUserContacts(userId, map) {
  try {
    const authDir = getUserAuthDir(userId);
    fs.mkdirSync(authDir, { recursive: true });
    fs.writeFileSync(
      getUserContactsFile(userId),
      JSON.stringify(Array.from(map.values()), null, 2)
    );
  } catch {
    // ignore
  }
}

function getOrCreateSession(userId) {
  if (!sessions.has(userId)) {
    sessions.set(userId, {
      sock: null,
      isConnecting: false,
      contacts: loadUserContacts(userId),
      state: {
        status: "disconnected",
        qr: null,
        device: null,
        devices: [],
        lastError: null,
      },
    });
  }
  return sessions.get(userId);
}

function getSortedContacts(session) {
  return Array.from(session.contacts.values()).sort((a, b) =>
    (a.name || a.phone).localeCompare(b.name || b.phone)
  );
}

function broadcastContacts(userId) {
  const session = getOrCreateSession(userId);
  io.to(`user:${userId}`).emit("wa:contacts", getSortedContacts(session));
}

function upsertUserContacts(userId, items) {
  const session = getOrCreateSession(userId);
  let changed = false;
  for (const item of items) {
    const jid = item?.id || item?.jid;
    if (!jid) continue;
    if (jid === "status@broadcast" || jid.endsWith("@lid")) continue;
    const isGroup = jid.endsWith("@g.us");
    if (!isGroup && !jid.endsWith("@s.whatsapp.net")) continue;

    const existing = session.contacts.get(jid);
    const phone = isGroup ? "" : formatPhoneFromJid(jid);
    const name =
      item.name ||
      item.notify ||
      item.verifiedName ||
      item.subject ||
      existing?.name ||
      phone;

    const next = {
      jid,
      name: String(name || phone),
      phone,
      isGroup,
    };

    if (
      !existing ||
      existing.name !== next.name ||
      existing.phone !== next.phone
    ) {
      session.contacts.set(jid, next);
      changed = true;
    }
  }
  if (changed) {
    saveUserContacts(userId, session.contacts);
    broadcastContacts(userId);
  }
}

function broadcastStatus(userId) {
  const session = getOrCreateSession(userId);
  io.to(`user:${userId}`).emit("wa:status", session.state);
}

async function broadcastMessages(userId) {
  if (!dbReady) return;
  try {
    const messages = await getAllMessages(userId);
    io.to(`user:${userId}`).emit("wa:messages", messages);
  } catch (err) {
    console.error("[PulseWA DB] Failed to broadcast messages:", err.message);
  }
}

function normalizePhoneToJid(phone) {
  const raw = String(phone).trim();
  if (raw.endsWith("@s.whatsapp.net") || raw.endsWith("@g.us")) {
    return raw;
  }
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return `${digits}@s.whatsapp.net`;
}

function formatPhoneFromJid(jid) {
  if (!jid) return "Unknown";
  const raw = jid.split(":")[0].split("@")[0];
  return `+${raw}`;
}

async function connectWhatsAppForUser(userId) {
  const session = getOrCreateSession(userId);
  if (session.isConnecting) return;
  session.isConnecting = true;
  session.state = {
    ...session.state,
    status: "connecting",
    lastError: null,
  };
  broadcastStatus(userId);

  try {
    const authDir = getUserAuthDir(userId);
    fs.mkdirSync(authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      version,
      auth: state,
      logger,
      browser: Browsers.ubuntu("PulseWA Scheduler"),
      printQRInTerminal: false,
      syncFullHistory: false,
    });
    session.sock = sock;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("messaging-history.set", ({ contacts = [], chats = [] }) => {
      upsertUserContacts(userId, [...contacts, ...chats]);
    });

    sock.ev.on("contacts.upsert", (contacts) => {
      upsertUserContacts(userId, contacts);
    });

    sock.ev.on("contacts.update", (contacts) => {
      upsertUserContacts(userId, contacts);
    });

    sock.ev.on("chats.upsert", (chats) => {
      upsertUserContacts(userId, chats);
    });

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        session.state = {
          ...session.state,
          status: "qr",
          qr,
          device: null,
          lastError: null,
        };
        broadcastStatus(userId);
      }

      if (connection === "open") {
        session.isConnecting = false;
        const user = sock.user || {};
        const phone = formatPhoneFromJid(user.id);
        const connectedDevice = {
          id: user.id || "primary",
          name: user.name || "WhatsApp Account",
          phone,
          platform: "WhatsApp Linked Device",
          browser: "PulseWA Web (Chrome)",
          connectedAt: new Date().toISOString(),
          status: "Active",
        };

        session.state = {
          status: "connected",
          qr: null,
          device: connectedDevice,
          devices: [connectedDevice],
          lastError: null,
        };
        broadcastStatus(userId);

        sock
          .groupFetchAllParticipating()
          .then((groups) => {
            if (groups && typeof groups === "object") {
              upsertUserContacts(userId, Object.values(groups));
            }
          })
          .catch(() => {});
      }

      if (connection === "close") {
        session.isConnecting = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        if (statusCode === DisconnectReason.loggedOut) {
          fs.rmSync(authDir, { recursive: true, force: true });
          session.sock = null;
          session.state = {
            status: "disconnected",
            qr: null,
            device: null,
            devices: [],
            lastError: "Device logged out from WhatsApp.",
          };
          broadcastStatus(userId);
          setTimeout(() => connectWhatsAppForUser(userId), 800);
        } else if (shouldReconnect) {
          session.state = {
            ...session.state,
            status: "connecting",
            lastError: null,
          };
          broadcastStatus(userId);
          setTimeout(() => connectWhatsAppForUser(userId), 1500);
        } else {
          session.state = {
            status: "disconnected",
            qr: null,
            device: null,
            devices: [],
            lastError: "Connection closed.",
          };
          broadcastStatus(userId);
        }
      }
    });
  } catch (err) {
    session.isConnecting = false;
    session.state = {
      status: "disconnected",
      qr: null,
      device: null,
      devices: [],
      lastError: err?.message || "Failed to initialize WhatsApp socket",
    };
    broadcastStatus(userId);
  }
}

async function dispatchMessage(item) {
  const userId = item.userId;
  const session = userId ? getOrCreateSession(userId) : null;

  if (!session || !session.sock || session.state.status !== "connected") {
    await updateMessageStatus(item.id, {
      status: "failed",
      error: "WhatsApp is not connected for this account",
    });
    if (userId) await broadcastMessages(userId);
    return;
  }

  const jid = normalizePhoneToJid(item.recipient);
  if (!jid) {
    await updateMessageStatus(item.id, {
      status: "failed",
      error: "Invalid phone number",
    });
    await broadcastMessages(userId);
    return;
  }

  try {
    if (item.imagePath) {
      const fileOnDisk = path.join(UPLOADS_DIR, path.basename(item.imagePath));
      if (!fs.existsSync(fileOnDisk)) {
        throw new Error("Attached image file was not found on server.");
      }
      await session.sock.sendMessage(jid, {
        image: fs.readFileSync(fileOnDisk),
        caption: item.message || "",
      });
    } else {
      await session.sock.sendMessage(jid, { text: item.message });
    }
    await updateMessageStatus(item.id, {
      status: "sent",
      sentAt: new Date().toISOString(),
      error: null,
    });

    if (item.repeat && item.repeat !== "none") {
      const nextDate = new Date(item.scheduledAt);
      if (item.repeat === "daily") {
        nextDate.setDate(nextDate.getDate() + 1);
      } else if (item.repeat === "weekly") {
        nextDate.setDate(nextDate.getDate() + 7);
      }
      await insertMessage({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId,
        recipient: item.recipient,
        recipientName: item.recipientName,
        message: item.message,
        imagePath: item.imagePath,
        imageName: item.imageName,
        scheduledAt: nextDate.toISOString(),
        repeat: item.repeat,
        status: "scheduled",
        createdAt: new Date().toISOString(),
      });
    }
  } catch (err) {
    await updateMessageStatus(item.id, {
      status: "failed",
      error: err?.message || "Failed to send message",
    });
  }

  await broadcastMessages(userId);
}

// Check scheduled messages in PostgreSQL every second
setInterval(async () => {
  if (!dbReady) return;
  try {
    const due = await getDueMessages();
    for (const item of due) {
      const session = sessions.get(item.userId);
      if (!session || session.state.status !== "connected") continue;
      await updateMessageStatus(item.id, { status: "sending" });
      await broadcastMessages(item.userId);
      dispatchMessage(item);
    }
  } catch (err) {
    console.error("[PulseWA Scheduler] Tick error:", err.message);
  }
}, 1000);

// Auth Middleware
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload?.sub) {
    return res.status(401).json({ error: "Unauthorized. Please sign in." });
  }
  req.userId = payload.sub;
  next();
}

// Socket.IO per-user room authentication
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const payload = verifyToken(token);
  if (!payload?.sub) {
    return next(new Error("Unauthorized"));
  }
  socket.userId = payload.sub;
  next();
});

io.on("connection", async (socket) => {
  const userId = socket.userId;
  socket.join(`user:${userId}`);

  const session = getOrCreateSession(userId);
  socket.emit("wa:status", session.state);
  socket.emit("wa:contacts", getSortedContacts(session));

  // Start or restore this user's WhatsApp QR/session automatically
  if (session.state.status === "disconnected" && !session.isConnecting) {
    connectWhatsAppForUser(userId);
  }

  if (dbReady) {
    try {
      const messages = await getAllMessages(userId);
      socket.emit("wa:messages", messages);
    } catch {
      socket.emit("wa:messages", []);
    }
  }
});

// --- Auth Routes ---
app.post("/api/auth/signup", async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  const { name, email, password } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  try {
    const existing = await findUserByEmail(email.trim());
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const user = await createUser({
      id: crypto.randomUUID(),
      name: name.trim(),
      email: email.trim(),
      passwordHash: hashPassword(String(password)),
    });

    const token = signToken({ sub: user.id, email: user.email });
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  const { email, password } = req.body || {};

  if (!email?.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    const row = await findUserByEmail(email.trim());
    if (!row || !verifyPassword(String(password), row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      createdAt: row.created_at,
    };
    const token = signToken({ sub: user.id, email: user.email });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  try {
    const user = await findUserById(req.userId);
    if (!user) return res.status(404).json({ error: "User not found." });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- WhatsApp & Messages Routes (isolated per user) ---
app.get("/api/status", requireAuth, (req, res) => {
  const session = getOrCreateSession(req.userId);
  res.json({ ...session.state, dbReady });
});

app.get("/api/contacts", requireAuth, (req, res) => {
  const session = getOrCreateSession(req.userId);
  res.json(getSortedContacts(session));
});

app.post("/api/connect", requireAuth, async (req, res) => {
  await connectWhatsAppForUser(req.userId);
  res.json({ ok: true });
});

app.post("/api/disconnect", requireAuth, async (req, res) => {
  const userId = req.userId;
  const session = getOrCreateSession(userId);
  try {
    if (session.sock) {
      await session.sock.logout().catch(() => {});
      session.sock.end(undefined);
      session.sock = null;
    }
  } finally {
    fs.rmSync(getUserAuthDir(userId), { recursive: true, force: true });
    session.isConnecting = false;
    session.contacts.clear();
    session.state = {
      status: "disconnected",
      qr: null,
      device: null,
      devices: [],
      lastError: null,
    };
    broadcastStatus(userId);
    broadcastContacts(userId);
    setTimeout(() => connectWhatsAppForUser(userId), 500);
  }
  res.json({ ok: true });
});

app.get("/api/messages", requireAuth, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  try {
    const messages = await getAllMessages(req.userId);
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/messages", requireAuth, upload.single("image"), async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  const { recipient, recipientName, message = "", scheduledAt, repeat = "none", sendNow = false } =
    req.body || {};

  const isSendNow = sendNow === true || sendNow === "true";
  const hasImage = Boolean(req.file);

  if (!recipient || (!String(message).trim() && !hasImage)) {
    return res
      .status(400)
      .json({ error: "Recipient and either a message or an image are required." });
  }

  try {
    const newItem = await insertMessage({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: req.userId,
      recipient: String(recipient).trim(),
      recipientName: recipientName ? String(recipientName).trim() : "",
      message: String(message),
      imagePath: req.file ? `/uploads/${req.file.filename}` : null,
      imageName: req.file ? req.file.originalname : null,
      scheduledAt: isSendNow ? new Date().toISOString() : scheduledAt || new Date().toISOString(),
      repeat,
      status: isSendNow ? "sending" : "scheduled",
      createdAt: new Date().toISOString(),
    });

    await broadcastMessages(req.userId);

    if (isSendNow) {
      dispatchMessage(newItem);
    }

    res.status(201).json(newItem);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/messages/:id/send-now", requireAuth, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  try {
    const item = await getMessageById(req.params.id, req.userId);
    if (!item) return res.status(404).json({ error: "Message not found" });
    const updated = await updateMessageStatus(item.id, { status: "sending" });
    await broadcastMessages(req.userId);
    dispatchMessage(updated);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/messages/:id", requireAuth, async (req, res) => {
  if (!dbReady) return res.status(503).json({ error: "PostgreSQL is not connected." });
  try {
    await deleteMessageById(req.params.id, req.userId);
    await broadcastMessages(req.userId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function restoreExistingUserSessions() {
  try {
    const entries = fs.readdirSync(AUTH_BASE_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        // Only restore UUID-like user folders (skip legacy root files if any)
        const userId = entry.name;
        connectWhatsAppForUser(userId);
      }
    }
  } catch {
    // ignore
  }
}

async function start() {
  try {
    await initDb();
    dbReady = true;
    console.log("[PulseWA DB] Connected to PostgreSQL (users & scheduled_messages ready).");
  } catch (err) {
    dbReady = false;
    console.error(
      "[PulseWA DB] Could not connect to PostgreSQL:",
      err.message,
      "\nCheck server/.env DATABASE_URL and ensure PostgreSQL is running."
    );
  }

  server.listen(PORT, () => {
    console.log(`PulseWA backend running on http://localhost:${PORT}`);
    restoreExistingUserSessions();
  });
}

start();

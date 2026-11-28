# PulseWA — WhatsApp Message Scheduler (React + shadcn/ui + PostgreSQL)

## 1. Connect PostgreSQL

You can connect either a **local PostgreSQL**, **Docker PostgreSQL**, or a **cloud PostgreSQL** (Supabase, Neon, Render, Railway).

### Option A: Local PostgreSQL (Windows / pgAdmin / psql)
1. Make sure PostgreSQL is installed and running.
2. Create the database:
   ```sql
   CREATE DATABASE pulsewa;
   ```
3. Edit `server/.env`:
   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/pulsewa
   DATABASE_SSL=false
   PORT=3001
   ```

### Option B: Docker PostgreSQL (Quickest Local Setup)
```bash
docker run --name pulsewa-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=pulsewa -p 5432:5432 -d postgres:16
```
Then `server/.env` works out of the box with:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/pulsewa
DATABASE_SSL=false
PORT=3001
```

### Option C: Cloud PostgreSQL (Neon / Supabase / Render)
Copy your connection string into `server/.env` and set `DATABASE_SSL=true`:
```env
DATABASE_URL=postgresql://user:password@your-host.neon.tech/pulsewa?sslmode=require
DATABASE_SSL=true
PORT=3001
```

> **Note:** On startup, `server/db.js` automatically runs `CREATE TABLE IF NOT EXISTS scheduled_messages (...)`, so you do not need to run manual migrations.

## 2. Run the App

```bash
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:3001

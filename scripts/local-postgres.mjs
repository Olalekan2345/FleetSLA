#!/usr/bin/env node
/**
 * Optional helper: a project-local PostgreSQL cluster for development, using
 * an existing PostgreSQL installation's binaries (no Docker, no changes to a
 * system PostgreSQL service). Data lives in .data/pg, port 5433, trust auth
 * on 127.0.0.1 only. For production use a managed PostgreSQL instead.
 *
 *   node scripts/local-postgres.mjs init|start|stop|status
 *   PG_BIN=/usr/lib/postgresql/17/bin node scripts/local-postgres.mjs init
 */
import { spawnSync, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const DATA = path.resolve(".data/pg");
const PORT = process.env.PG_PORT ?? "5433";

function findBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  if (process.platform === "win32") {
    const root = "C:/Program Files/PostgreSQL";
    if (existsSync(root)) {
      const versions = readdirSync(root).sort((a, b) => Number(b) - Number(a));
      for (const v of versions) if (existsSync(path.join(root, v, "bin/initdb.exe"))) return path.join(root, v, "bin");
    }
  }
  return ""; // rely on PATH
}

const bin = findBin();
const exe = (name) => (bin ? path.join(bin, process.platform === "win32" ? `${name}.exe` : name) : name);
const run = (name, args) => spawnSync(exe(name), args, { stdio: "inherit" });

const cmd = process.argv[2];
if (cmd === "init") {
  if (existsSync(DATA)) {
    console.log("Cluster already exists at", DATA);
  } else {
    const r = run("initdb", ["-D", DATA, "-U", "fleetsla", "--auth=trust", "-E", "UTF8", "--locale=C"]);
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
  const child = spawn(exe("pg_ctl"), ["-D", DATA, "-o", `-p ${PORT} -c listen_addresses=127.0.0.1`, "-l", path.resolve(".data/pg.log"), "start"], { stdio: "ignore", detached: true });
  child.unref();
  await new Promise((r) => setTimeout(r, 3000));
  for (const db of ["fleetsla", "fleetsla_test"]) run("psql", ["-U", "fleetsla", "-h", "127.0.0.1", "-p", PORT, "-d", "postgres", "-c", `create database ${db};`]);
  console.log(`\nDATABASE_URL=postgresql://fleetsla@127.0.0.1:${PORT}/fleetsla`);
} else if (cmd === "start") {
  const child = spawn(exe("pg_ctl"), ["-D", DATA, "-o", `-p ${PORT} -c listen_addresses=127.0.0.1`, "-l", path.resolve(".data/pg.log"), "start"], { stdio: "ignore", detached: true });
  child.unref();
  console.log("Starting PostgreSQL on port", PORT);
} else if (cmd === "stop") {
  process.exit(run("pg_ctl", ["-D", DATA, "stop"]).status ?? 1);
} else if (cmd === "status") {
  process.exit(run("pg_isready", ["-h", "127.0.0.1", "-p", PORT]).status ?? 1);
} else {
  console.log("usage: node scripts/local-postgres.mjs init|start|stop|status");
  process.exit(1);
}

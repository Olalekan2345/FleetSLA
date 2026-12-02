#!/usr/bin/env node
// Runs a command with the project virtualenv's Python (cross-platform).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const win = process.platform === "win32";
const venvPy = path.resolve(".venv", win ? "Scripts/python.exe" : "bin/python");
const py = existsSync(venvPy) ? venvPy : win ? "python" : "python3";
const r = spawnSync(py, process.argv.slice(2), {
  stdio: "inherit",
  env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8", GENVM_VERSION: process.env.GENVM_VERSION ?? "v0.6.0-rc14" },
});
process.exit(r.status ?? 1);

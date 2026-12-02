#!/usr/bin/env node
/**
 * CI gate for `genvm-lint check --json`.
 *
 * genvm-linter 0.11.1rc2 reports E014 ("needs @allow_storage decorator") for
 * dataclasses decorated with `@gl.storage.allow`, because its lint step only
 * knows the legacy decorator name. The official genlayer-dev skill documents
 * this as a false positive for v0.3/v0.4 runner contracts. This gate accepts
 * E014 ONLY; any other lint finding, or a failed SDK validation, fails the build.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const contract = process.argv[2] ?? "contracts/fleet_sla.py";
const win = process.platform === "win32";
const venvPy = path.resolve(".venv", win ? "Scripts/python.exe" : "bin/python");
const py = existsSync(venvPy) ? venvPy : win ? "python" : "python3";
const r = spawnSync(py, ["-c", "from genvm_linter.cli import cli; cli()", "check", contract, "--json"], {
  encoding: "utf8",
  env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
});
const line = (r.stdout ?? "").trim().split(/\r?\n/).filter((l) => l.startsWith("{")).pop();
if (!line) {
  console.error(r.stdout, r.stderr);
  console.error("genvm-lint produced no JSON output");
  process.exit(2);
}
const report = JSON.parse(line);
const findings = [...(report.lint?.errors ?? []), ...(report.lint?.warnings ?? [])];
const accepted = findings.filter((f) => f.code === "E014");
const rejected = findings.filter((f) => f.code !== "E014");
console.log(`genvm-lint: validate ok=${report.validate?.ok} contract=${report.validate?.contract} methods=${report.validate?.methods}`);
for (const f of accepted) console.log(`  accepted known false positive ${f.code} line ${f.line}: ${f.msg}`);
for (const f of rejected) console.error(`  ${f.code} line ${f.line}: ${f.msg}`);
if (!report.validate?.ok || rejected.length > 0) process.exit(1);
console.log("genvm-lint gate passed");

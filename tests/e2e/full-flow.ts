/**
 * End-to-end run of the core FleetSLA flow through the real UI, against a real
 * GenLayer network (default: studionet) and an isolated e2e database.
 *
 *   npm run build
 *   DATABASE_URL=postgresql://fleetsla@127.0.0.1:5433/fleetsla_e2e npm run e2e
 *
 * Everything created here (organizations, SLA, shipment, telemetry) is a TEST
 * FIXTURE that lives only in the e2e database and on the test network.
 * Screenshots are written to docs/screenshots/.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { generatePrivateKey } from "viem/accounts";
import { installTestWallet } from "./test-wallet";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const RPC = process.env.E2E_RPC_URL ?? "https://studio.genlayer.com/api";
const CHAIN_ID = Number(process.env.E2E_CHAIN_ID ?? 61999);
const SHOTS = path.resolve("docs/screenshots");
const TX_TIMEOUT = Number(process.env.E2E_TX_TIMEOUT_MS ?? 12 * 60_000);
/** When set, both browser contexts are video-recorded (1600×900) for the demo video. */
const RECORD = process.env.E2E_RECORD_DIR ? path.resolve(process.env.E2E_RECORD_DIR) : null;
mkdirSync(SHOTS, { recursive: true });

/** Timeline marks (wall-clock ms) used to cut the demo video. */
const marks: { who: "A" | "B"; name: string; t: number }[] = [];
const pageStart: Record<string, number> = {};
const who = (page: Page): "A" | "B" => ((page as unknown as { __who?: "A" | "B" }).__who ?? "A");
function mark(page: Page, name: string) {
  marks.push({ who: who(page), name, t: Date.now() });
}

/** Recording only: pause and scroll gently through the page so viewers can read it. */
async function showcase(page: Page, holdMs = 1500) {
  if (!RECORD) return;
  await page.waitForTimeout(holdMs);
  const h = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  for (let y = 0; y < h; y += 60) {
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(holdMs);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(800);
}

/** Studio networks credit test GEN for fees via sim_fundAccount (no value; test only). */
async function fundTestWallet(address: string) {
  if (!/studio|localhost/.test(RPC)) return;
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sim_fundAccount", params: [address, Number(10n * 10n ** 18n)] }),
  }).catch(() => null);
  log("funded test wallet", address, res?.status ?? "failed");
}

const log = (...a: unknown[]) => console.log(`[e2e ${new Date().toISOString().slice(11, 19)}]`, ...a);

async function shot(page: Page, name: string) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
  log("screenshot", name);
}

/**
 * Click a chain action button and wait until FleetSLA's transaction monitor
 * reports verified execution success with business effects applied. Watches
 * the /api/tx/<hash> responses the UI polls (robust to re-renders).
 */
async function chainAction(page: Page, label: string | RegExp, opts: { nth?: number } = {}) {
  const btn = page.getByRole("button", { name: label }).nth(opts.nth ?? 0);
  await btn.waitFor({ state: "visible", timeout: 60_000 });
  if (RECORD) {
    await btn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
  }
  mark(page, `tx-start:${String(label)}`);
  let failure: string | null = null;
  const done = new Promise<{ hash: string; phase: string }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${String(label)}"`)), TX_TIMEOUT);
    const onResponse = async (res: import("playwright").Response) => {
      if (!/\/api\/tx\/0x/.test(res.url()) || res.request().method() !== "GET") return;
      const body = (await res.json().catch(() => null)) as { hash: string; phase: string; effectsApplied: boolean; lastError?: string } | null;
      if (!body) return;
      if (body.phase === "execution_failed" || body.phase === "undetermined") {
        clearTimeout(timer);
        page.off("response", onResponse);
        reject(new Error(`"${String(label)}" ${body.phase} (${body.hash})`));
      } else if ((body.phase === "execution_succeeded" || body.phase === "finalized") && body.effectsApplied) {
        clearTimeout(timer);
        page.off("response", onResponse);
        resolve({ hash: body.hash, phase: body.phase });
      }
    };
    page.on("response", onResponse);
  });
  const onDialog = (d: import("playwright").Dialog) => d.accept();
  page.on("dialog", onDialog);
  const container = btn.locator("xpath=..");
  // Surface client-side errors (wallet / fee estimation) quickly instead of waiting for the
  // timeout; retry the click when the failure is a transient network/RPC error (nothing was sent).
  for (let attempt = 1; attempt <= 3; attempt++) {
    failure = null;
    await btn.click();
    for (let i = 0; i < 120; i++) {
      const t = (await container.innerText().catch(() => "")) ?? "";
      const status = t.split("\n").slice(1).join(" ");
      if (/Submitted|Processing|Consensus|Execution succeeded|Finalized/i.test(status)) break;
      if (/rejected|no browser wallet|request failed|error|\(\d{3}\)|must |not |unknown/i.test(status) && !/Preparing|Estimating|Awaiting/i.test(status)) {
        failure = status;
        break;
      }
      await page.waitForTimeout(1000);
    }
    if (!failure) break;
    if (!/unknown rpc error|fetch failed|network|timeout|ECONNRESET/i.test(failure) || attempt === 3) break;
    log(`transient error on "${String(label)}" (attempt ${attempt}): ${failure} — retrying`);
    await page.waitForTimeout(5000);
  }
  if (failure) throw new Error(`Chain action "${String(label)}" failed before submission: ${failure}`);
  const r = await done;
  page.off("dialog", onDialog);
  log("✔", String(label), r.hash);
  mark(page, `tx-done:${String(label)}`);
  if (RECORD) await page.waitForTimeout(1500);
  txLog.push({ action: String(label), hash: r.hash, phase: r.phase });
  await page.waitForTimeout(1000);
  await page.reload();
}

const txLog: { action: string; hash: string; phase: string }[] = [];

async function openTab(page: Page, url: string, tab: RegExp) {
  await page.goto(url);
  await page.getByRole("tab", { name: tab }).click();
}

async function signIn(page: Page) {
  await page.goto(`${BASE}/signin`);
  await page.getByRole("button", { name: "Sign in with wallet" }).click();
  await page.waitForURL(/onboarding|overview/, { timeout: 60_000 });
}

async function onboard(page: Page, orgName: string, kind: "SHIPPER" | "CARRIER", shotPrefix?: string) {
  await page.getByLabel("Organization name").fill(orgName);
  await page.getByLabel(/role in agreements/).selectOption(kind);
  if (shotPrefix) await shot(page, `${shotPrefix}-onboarding`);
  await page.getByRole("button", { name: "Create organization" }).click();
  await page.getByRole("button", { name: /Finish setup/ }).waitFor();
  await page.getByRole("button", { name: /Finish setup/ }).click();
  await page.waitForURL(/slas\/new/, { timeout: 60_000 });
}

function startServer(): ChildProcess {
  const child = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], {
    env: { ...process.env, APP_URL: BASE, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (d) => process.env.E2E_VERBOSE && process.stdout.write(`[next] ${d}`));
  child.stderr?.on("data", (d) => process.stderr.write(`[next] ${d}`));
  return child;
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/signin`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Server did not start");
}

/** Synthetic telemetry for the test shipment (fixture, generated at run time). */
function temperatureCsv(fromMs: number, toMs: number, stepMs = 15_000): string {
  const rows = ["timestamp,temperature_c"];
  for (let t = fromMs, i = 0; t <= toMs; t += stepMs, i++) rows.push(`${new Date(t).toISOString()},${(4.2 + 0.6 * Math.sin(i / 5)).toFixed(2)}`);
  return rows.join("\n");
}

async function main() {
  if (!process.env.DATABASE_URL?.includes("e2e")) throw new Error("Refusing to run: DATABASE_URL must point at an *_e2e database");
  const server = startServer();
  const results: Record<string, unknown> = { network: RPC, startedAt: new Date().toISOString() };
  const pages: Page[] = [];
  try {
    await waitForServer();
    const browser = await chromium.launch();
    const viewport = RECORD ? { width: 1600, height: 900 } : { width: 1440, height: 900 };
    const recordVideo = RECORD ? { dir: RECORD, size: viewport } : undefined;
    const shipperCtx = await browser.newContext({ viewport, recordVideo });
    const carrierCtx = await browser.newContext({ viewport, recordVideo });
    const shipperAcct = await installTestWallet(shipperCtx, { privateKey: generatePrivateKey(), rpcUrl: RPC, chainId: CHAIN_ID });
    const carrierAcct = await installTestWallet(carrierCtx, { privateKey: generatePrivateKey(), rpcUrl: RPC, chainId: CHAIN_ID });
    results.shipperWallet = shipperAcct.address;
    results.carrierWallet = carrierAcct.address;
    await fundTestWallet(shipperAcct.address);
    await fundTestWallet(carrierAcct.address);
    const A = await shipperCtx.newPage();
    pageStart.A = Date.now();
    const B = await carrierCtx.newPage();
    pageStart.B = Date.now();
    (A as unknown as { __who: string }).__who = "A";
    (B as unknown as { __who: string }).__who = "B";
    pages.push(A, B);

    // ---- Shipper: sign in, onboard, empty states
    await A.goto(`${BASE}/signin`);
    await shot(A, "01-signin");
    mark(A, "signin");
    await showcase(A, 1200);
    await signIn(A);
    mark(A, "onboarding");
    await onboard(A, "E2E Test Shipper (fixture)", "SHIPPER", "02");
    await A.goto(`${BASE}/overview`);
    await shot(A, "03-overview-empty");
    await A.goto(`${BASE}/slas`);
    await shot(A, "04-slas-empty");

    // ---- Shipper: build SLA
    await A.goto(`${BASE}/slas/new`);
    await A.getByLabel("SLA name").fill("E2E lane — cold chain with route judgment");
    await A.getByLabel("Carrier wallet address").fill(carrierAcct.address);
    await A.getByRole("button", { name: "Measurable condition" }).click();
    const c1 = A.locator('[data-condition-index="0"]');
    await c1.getByLabel("Title").fill("Cargo temperature 2–8 °C");
    await c1.getByLabel("Severity").selectOption("CRITICAL");
    await c1.getByLabel("Metric").selectOption("temperature_milli_c");
    await c1.getByLabel("Rule").selectOption("between");
    await c1.getByLabel(/Lower bound/).fill("2");
    await c1.getByLabel(/Upper bound/).fill("8");
    await c1.getByLabel(/Maximum gap/).fill("30");
    await c1.getByLabel("Temperature readings").check();
    await c1.getByLabel("Consequence if breached").selectOption("PENALTY");
    await c1.getByLabel(/Amount/).fill("1200");
    await c1.getByLabel(/Currency/).fill("USD");
    await A.getByRole("button", { name: "Judgment clause" }).click();
    const c2 = A.locator('[data-condition-index="1"]');
    await c2.getByLabel("Title").fill("Route deviations justified");
    await c2.getByLabel(/^Clause/).fill(
      "Route deviations from the approved corridor are permitted only when required by an emergency, a road closure, a law-enforcement instruction, or an approved safety intervention.",
    );
    await c2.getByLabel("Route trace").check();
    await c2.getByLabel("Carrier statement").check();
    await c2.getByLabel("Approval event").check();
    await c2.getByLabel("I approve this clause for adjudication").check();
    await shot(A, "05-sla-builder");
    mark(A, "sla-builder");
    await showcase(A, 1500);
    await A.getByRole("button", { name: "Save draft" }).click();
    await A.waitForURL(/\/slas\/sla-/, { timeout: 60_000 });
    const slaUrl = A.url().split("#")[0];
    results.slaId = slaUrl.split("/").pop();
    await shot(A, "06-sla-draft");
    mark(A, "sla-draft");
    await showcase(A, 1200);

    // ---- Shipper proposes on GenLayer
    await chainAction(A, "Propose to carrier");

    // ---- Carrier: sign in, onboard, review & accept
    await signIn(B);
    await onboard(B, "E2E Test Carrier (fixture)", "CARRIER");
    await B.goto(`${BASE}/slas`);
    await shot(B, "07-carrier-invitation");
    await B.goto(slaUrl);
    await B.getByRole("tab", { name: /Conditions/ }).click();
    await shot(B, "08-carrier-review-conditions");
    mark(B, "carrier-review");
    await showcase(B, 1500);
    await chainAction(B, "Accept these terms");
    await B.getByRole("tab", { name: "Contract" }).click();
    await shot(B, "09-sla-active-contract");
    mark(B, "sla-active");
    await showcase(B, 1200);

    // ---- Shipper creates shipment and records it on-chain
    await A.goto(`${BASE}/shipments/new?sla=${results.slaId}`);
    await A.getByLabel("Your reference").fill("E2E-LOAD-001");
    await A.getByRole("button", { name: "Create shipment" }).click();
    await A.waitForURL(/\/shipments\/shp-/, { timeout: 60_000 });
    const shpUrl = A.url().split("#")[0];
    results.shipmentId = shpUrl.split("/").pop();
    await chainAction(A, "Record shipment on GenLayer");

    // ---- Carrier starts trip
    await B.goto(shpUrl);
    const tripStartedAt = Date.now();
    await chainAction(B, "Start trip");

    // ---- Evidence: carrier telemetry CSV + statement; shipper route trace
    const csvPath = path.resolve(".data/e2e-temperature.csv");
    mkdirSync(path.dirname(csvPath), { recursive: true });
    // Logger readings from just before the on-chain trip start up to "now" (all before delivery).
    writeFileSync(csvPath, temperatureCsv(tripStartedAt - 30_000, Date.now()));
    await openTab(B, shpUrl, /^Evidence/);
    await B.getByRole("button", { name: "Import telemetry CSV" }).click();
    await B.locator('input[type="file"]').setInputFiles(csvPath);
    await B.getByRole("button", { name: "Add evidence" }).click();
    await B.getByText(/Added 1 evidence record/).waitFor({ timeout: 60_000 });
    await B.getByRole("button", { name: "Written record" }).click();
    await B.getByLabel("Evidence type").selectOption("CARRIER_STATEMENT");
    await B.getByLabel("Statement").fill("Driver left the approved corridor at km 112 to stop at a residential address for personal reasons. No emergency occurred and dispatch was not informed.");
    await B.getByRole("button", { name: "Add evidence" }).click();
    await B.getByText(/Added 1 evidence record/).waitFor({ timeout: 60_000 });
    await openTab(B, shpUrl, /^Evidence/);
    await chainAction(B, "Register on GenLayer", { nth: 0 });
    await openTab(B, shpUrl, /^Evidence/);
    await chainAction(B, "Register on GenLayer", { nth: 0 });

    await openTab(A, shpUrl, /^Evidence/);
    await A.getByRole("button", { name: "Written record" }).click();
    await A.getByLabel("Evidence type").selectOption("ROUTE_TRACE");
    await A.getByLabel("Statement").fill(
      "GPS trace export: vehicle left the approved corridor at km 112, travelled 46 km to a residential address, parked 3 h 10 min, then rejoined the corridor. Dispatch log shows no road closures or incidents on the corridor during the trip.",
    );
    await A.getByRole("button", { name: "Add evidence" }).click();
    await A.getByText(/Added 1 evidence record/).waitFor({ timeout: 60_000 });
    await openTab(A, shpUrl, /^Evidence/);
    await chainAction(A, "Register on GenLayer", { nth: 0 });
    await openTab(A, shpUrl, /^Evidence/);
    await shot(A, "10-shipment-evidence");
    mark(A, "evidence");
    await showcase(A, 1500);

    // ---- Carrier submits delivery (after the telemetry window)
    await openTab(B, shpUrl, /^Delivery/);
    await chainAction(B, "Submit delivery");
    await openTab(B, shpUrl, /^Telemetry/);
    await shot(B, "11-shipment-telemetry");
    mark(B, "telemetry");
    await showcase(B, 1500);

    // ---- Both parties seal evidence
    await chainAction(B, "Seal my evidence");
    await A.goto(shpUrl);
    await chainAction(A, "Seal my evidence");

    // ---- Deterministic evaluation (contract rule) and GenLayer adjudication
    await openTab(A, shpUrl, /^Conditions/);
    await shot(A, "12-conditions-preview");
    mark(A, "conditions-preview");
    await showcase(A, 1200);
    await chainAction(A, "Record measurement");
    await openTab(A, shpUrl, /^Conditions/);
    await chainAction(A, "Request adjudication");
    await openTab(A, shpUrl, /^Conditions/);
    await shot(A, "13-conditions-evaluated");
    mark(A, "conditions-evaluated");
    await showcase(A, 2000);

    // ---- Finalize
    await chainAction(A, "Finalize SLA result");
    await openTab(A, shpUrl, /^Settlement/);
    await shot(A, "14-settlement");
    mark(A, "settlement");
    await showcase(A, 1500);

    // ---- Adjudication showcase page
    await A.goto(`${BASE}/adjudications`);
    await A.locator("a[href^='/adjudications/']").first().click();
    await A.waitForURL(/adjudications\//);
    await shot(A, "15-adjudication-detail");
    mark(A, "adjudication-detail");
    await showcase(A, 2500);
    results.adjudicationUrl = A.url();
    results.decisionText = await A.locator("main").innerText();

    await A.goto(`${BASE}/overview`);
    await shot(A, "16-overview-populated");
    mark(A, "overview");
    await showcase(A, 1500);
    await openTab(A, shpUrl, /^Activity/);
    await shot(A, "17-audit-trail");
    mark(A, "audit");
    await showcase(A, 1500);

    results.transactions = txLog;
    results.finishedAt = new Date().toISOString();
    results.ok = true;
    if (RECORD) {
      results.video = { A: await A.video()?.path(), B: await B.video()?.path(), pageStart, marks };
      await shipperCtx.close();
      await carrierCtx.close();
    }
    await browser.close();
  } catch (err) {
    results.ok = false;
    for (const [i, p] of pages.entries()) await p.screenshot({ path: path.resolve(`.data/e2e-failure-${i ? "carrier" : "shipper"}.png`), fullPage: true }).catch(() => undefined);
    results.transactions = txLog;
    if (RECORD) results.video = { A: await pages[0]?.video()?.path().catch(() => null), B: await pages[1]?.video()?.path().catch(() => null), pageStart, marks };
    results.error = String((err as Error)?.stack ?? err);
    throw err;
  } finally {
    writeFileSync(path.resolve(".data/e2e-result.json"), JSON.stringify(results, null, 2));
    server.kill();
  }
}

main().then(
  () => {
    log("E2E flow completed");
    process.exit(0);
  },
  (e) => {
    console.error(e);
    process.exit(1);
  },
);

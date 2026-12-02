/**
 * Vercel build entry (`npm run vercel-build`, picked up automatically by Vercel).
 * Production builds apply pending Prisma migrations first, over the direct
 * (unpooled) connection; if a migration fails the build fails and the previous
 * deployment stays live. Preview builds never touch the database schema.
 * Migrations only create schema and the append-only audit triggers; they insert no rows.
 */
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL_UNPOOLED && !process.env.DATABASE_URL) {
    console.log("[vercel-build] No database configured; skipping migrations.");
  } else {
    console.log("[vercel-build] Applying database migrations…");
    run("npx prisma migrate deploy");
  }
} else {
  console.log(`[vercel-build] ${process.env.VERCEL_ENV ?? "local"} build: skipping migrations.`);
}

run("npm run build");

import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // `prisma generate` (run in every build) needs no database; migrate commands
    // fail clearly when no URL is set. Hosted Postgres (Neon on Vercel) exposes a
    // pooled DATABASE_URL for the app and a direct DATABASE_URL_UNPOOLED, which
    // migrations need.
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
  },
});

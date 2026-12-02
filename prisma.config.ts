import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // `prisma generate` (run in every build) needs no database; migrate commands
    // fail clearly when DATABASE_URL is empty.
    url: process.env.DATABASE_URL ?? "",
  },
});

import { execSync } from "node:child_process";

/** Apply migrations to the isolated test database before the suite runs. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://fleetsla@127.0.0.1:5433/fleetsla_test";
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}

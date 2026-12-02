/**
 * Unit-test environment. Uses an isolated test database (TEST_DATABASE_URL);
 * never the development or production database.
 */
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://fleetsla@127.0.0.1:5433/fleetsla_test";
process.env.SESSION_SECRET ??= Buffer.alloc(32, 7).toString("base64");
process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 9).toString("base64");
process.env.GENLAYER_NETWORK ??= "studionet";

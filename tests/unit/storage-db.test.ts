/**
 * DatabaseStorage (EVIDENCE_STORAGE=database) against the isolated fleetsla_test DB.
 * Rows written here are TEST FIXTURES.
 */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sha256Hex } from "@/lib/hashing";
import { DatabaseStorage } from "@/lib/storage";

const orgId = `teststore${randomBytes(6).toString("hex")}`;

describe("DatabaseStorage", () => {
  const store = new DatabaseStorage();

  it("stores content-addressed bytes and reads them back", async () => {
    const bytes = new TextEncoder().encode(`proof of delivery ${orgId}`);
    const put = await store.put({ orgId, bytes, contentType: "text/plain" });
    expect(put.storageReference).toBe(`db://${orgId}/${sha256Hex(bytes)}`);
    expect(put.contentHash).toBe(sha256Hex(bytes));
    expect(put.sizeBytes).toBe(bytes.byteLength);
    expect(Buffer.from(await store.get(put.storageReference)).equals(Buffer.from(bytes))).toBe(true);
    expect(await store.verify(put.storageReference, put.contentHash)).toBe(true);
    expect(await store.verify(put.storageReference, "0".repeat(64))).toBe(false);
  });

  it("collapses duplicate uploads to one row", async () => {
    const bytes = randomBytes(64);
    const a = await store.put({ orgId, bytes, contentType: "application/octet-stream" });
    const b = await store.put({ orgId, bytes, contentType: "application/octet-stream" });
    expect(a.storageReference).toBe(b.storageReference);
    expect(await db.evidenceObject.count({ where: { key: a.storageReference.slice("db://".length) } })).toBe(1);
  });

  it("refuses to modify stored bytes (immutability trigger)", async () => {
    const put = await store.put({ orgId, bytes: randomBytes(32), contentType: "application/octet-stream" });
    const key = put.storageReference.slice("db://".length);
    await expect(db.evidenceObject.update({ where: { key }, data: { bytes: new Uint8Array([1, 2, 3]) } })).rejects.toThrow(/immutable/);
    expect(await store.verify(put.storageReference, put.contentHash)).toBe(true);
  });

  it("rejects foreign references and unknown keys", async () => {
    await expect(store.get("s3://bucket/x/y")).rejects.toThrow(/Not a database storage reference/);
    await expect(store.get(`db://${orgId}/${"f".repeat(64)}`)).rejects.toThrow(/not found/);
  });
});

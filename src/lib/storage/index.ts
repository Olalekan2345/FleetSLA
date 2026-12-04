/**
 * Pluggable evidence object storage.
 *
 *  - LocalFsStorage: development; files under EVIDENCE_LOCAL_DIR.
 *  - S3CompatibleStorage: AWS S3, Cloudflare R2, MinIO, Backblaze B2, Ceph,
 *    Azure (via an S3 gateway) ... anything speaking the S3 API.
 *  - DatabaseStorage: the application's PostgreSQL (EVIDENCE_STORAGE=database),
 *    for serverless hosts without object storage.
 *
 * Objects are content-addressed (`<orgId>/<sha256>`), so the storage key
 * itself proves integrity and duplicate uploads collapse to one object.
 */
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { sha256Hex } from "@/lib/hashing";
import { db } from "@/lib/db";

export interface StoredObject {
  storageReference: string; // e.g. local://org/abc..., s3://bucket/org/abc...
  contentHash: string;
  sizeBytes: number;
}

export interface StorageAdapter {
  readonly id: "local" | "s3" | "database";
  put(params: { orgId: string; bytes: Uint8Array; contentType: string }): Promise<StoredObject>;
  get(storageReference: string): Promise<Uint8Array>;
  /** Re-hash stored bytes and compare with the recorded content hash. */
  verify(storageReference: string, expectedHash: string): Promise<boolean>;
}

function objectKey(orgId: string, hash: string) {
  if (!/^[a-z0-9]+$/i.test(orgId)) throw new Error("Invalid org id for storage key");
  return `${orgId}/${hash}`;
}

export class LocalFsStorage implements StorageAdapter {
  readonly id = "local" as const;
  constructor(private root: string) {}

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Path traversal blocked");
    return full;
  }

  async put({ orgId, bytes }: { orgId: string; bytes: Uint8Array; contentType: string }): Promise<StoredObject> {
    const hash = sha256Hex(bytes);
    const key = objectKey(orgId, hash);
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    const exists = await stat(full).then(() => true, () => false);
    if (!exists) await writeFile(full, bytes, { flag: "wx" }).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "EEXIST") throw e;
    });
    return { storageReference: `local://${key}`, contentHash: hash, sizeBytes: bytes.byteLength };
  }

  async get(ref: string): Promise<Uint8Array> {
    if (!ref.startsWith("local://")) throw new Error("Not a local storage reference");
    return new Uint8Array(await readFile(this.resolve(ref.slice("local://".length))));
  }

  async verify(ref: string, expectedHash: string) {
    return sha256Hex(await this.get(ref)) === expectedHash;
  }
}

export class S3CompatibleStorage implements StorageAdapter {
  readonly id = "s3" as const;
  constructor(
    private cfg: { endpoint?: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string; forcePathStyle: boolean },
  ) {}

  private async client() {
    const { S3Client } = await import("@aws-sdk/client-s3");
    return new S3Client({
      region: this.cfg.region,
      endpoint: this.cfg.endpoint || undefined,
      forcePathStyle: this.cfg.forcePathStyle,
      credentials: { accessKeyId: this.cfg.accessKeyId, secretAccessKey: this.cfg.secretAccessKey },
    });
  }

  async put({ orgId, bytes, contentType }: { orgId: string; bytes: Uint8Array; contentType: string }): Promise<StoredObject> {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const hash = sha256Hex(bytes);
    const key = objectKey(orgId, hash);
    const s3 = await this.client();
    await s3.send(
      new PutObjectCommand({
        Bucket: this.cfg.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
        Metadata: { sha256: hash },
      }),
    );
    return { storageReference: `s3://${this.cfg.bucket}/${key}`, contentHash: hash, sizeBytes: bytes.byteLength };
  }

  async get(ref: string): Promise<Uint8Array> {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const prefix = `s3://${this.cfg.bucket}/`;
    if (!ref.startsWith(prefix)) throw new Error("Reference is not in the configured bucket");
    const s3 = await this.client();
    const out = await s3.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: ref.slice(prefix.length) }));
    return new Uint8Array(await out.Body!.transformToByteArray());
  }

  async verify(ref: string, expectedHash: string) {
    return sha256Hex(await this.get(ref)) === expectedHash;
  }
}

/**
 * Evidence bytes in the application's PostgreSQL database (EvidenceObject table).
 * For hosts without a persistent disk or object storage. Private by construction
 * (no public URLs); rows are immutable (database trigger). Keep uploads small —
 * object storage is the better fit for large volumes.
 */
export class DatabaseStorage implements StorageAdapter {
  readonly id = "database" as const;

  async put({ orgId, bytes, contentType }: { orgId: string; bytes: Uint8Array; contentType: string }): Promise<StoredObject> {
    const hash = sha256Hex(bytes);
    const key = objectKey(orgId, hash);
    // Same key ⇒ same bytes (content-addressed), so an existing row is kept as is.
    await db.evidenceObject.createMany({
      data: [{ key, orgId, sha256: hash, contentType, sizeBytes: bytes.byteLength, bytes: new Uint8Array(bytes) }],
      skipDuplicates: true,
    });
    return { storageReference: `db://${key}`, contentHash: hash, sizeBytes: bytes.byteLength };
  }

  async get(ref: string): Promise<Uint8Array> {
    if (!ref.startsWith("db://")) throw new Error("Not a database storage reference");
    const row = await db.evidenceObject.findUnique({ where: { key: ref.slice("db://".length) }, select: { bytes: true } });
    if (!row) throw new Error("Evidence object not found");
    return new Uint8Array(row.bytes);
  }

  async verify(ref: string, expectedHash: string) {
    return sha256Hex(await this.get(ref)) === expectedHash;
  }
}

let cached: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (cached) return cached;
  const kind = (process.env.EVIDENCE_STORAGE ?? "local").toLowerCase();
  if (kind === "s3") {
    const required = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const;
    for (const k of required) if (!process.env[k]) throw new Error(`${k} is required when EVIDENCE_STORAGE=s3`);
    cached = new S3CompatibleStorage({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || "auto",
      bucket: process.env.S3_BUCKET!,
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true",
    });
  } else if (kind === "database") {
    cached = new DatabaseStorage();
  } else {
    // Serverless hosts (Vercel) have a read-only, non-persistent filesystem: refuse
    // rather than accept evidence that would silently disappear.
    if (process.env.VERCEL) throw new Error("Evidence storage is not configured: set EVIDENCE_STORAGE=database or EVIDENCE_STORAGE=s3 on this host");
    cached = new LocalFsStorage(path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.EVIDENCE_LOCAL_DIR || ".data/evidence"));
  }
  return cached;
}

export function storageStatus(): { provider: string; configured: boolean; detail: string } {
  const kind = (process.env.EVIDENCE_STORAGE ?? "local").toLowerCase();
  if (kind === "s3") {
    const ok = !!(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY);
    return { provider: "S3-compatible", configured: ok, detail: ok ? `Bucket ${process.env.S3_BUCKET}` : "Missing S3 credentials" };
  }
  if (kind === "database") {
    const ok = !!process.env.DATABASE_URL;
    return { provider: "PostgreSQL (application database)", configured: ok, detail: ok ? "Files are stored privately in the FleetSLA database" : "DATABASE_URL is not set" };
  }
  if (process.env.VERCEL) {
    return { provider: "Not configured", configured: false, detail: "This host has no persistent disk; set EVIDENCE_STORAGE=database or EVIDENCE_STORAGE=s3" };
  }
  return { provider: "Local filesystem (development)", configured: true, detail: process.env.EVIDENCE_LOCAL_DIR || ".data/evidence" };
}

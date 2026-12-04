-- CreateTable
CREATE TABLE "EvidenceObject" (
    "key" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvidenceObject_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "EvidenceObject_orgId_idx" ON "EvidenceObject"("orgId");

-- Stored evidence bytes are immutable: the key is the content hash, so a row
-- must never change after insert.
CREATE OR REPLACE FUNCTION fleetsla_evidence_object_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'EvidenceObject rows are immutable (attempted %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER evidence_object_no_update
  BEFORE UPDATE ON "EvidenceObject"
  FOR EACH ROW EXECUTE FUNCTION fleetsla_evidence_object_immutable();

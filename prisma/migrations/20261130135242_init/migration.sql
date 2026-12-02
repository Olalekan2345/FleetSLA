-- CreateEnum
CREATE TYPE "OrganizationKind" AS ENUM ('SHIPPER', 'CARRIER', 'SHIPPER_AND_CARRIER');

-- CreateEnum
CREATE TYPE "MemberRole" AS ENUM ('ADMIN', 'OPERATIONS_MANAGER', 'FLEET_OPERATOR', 'REVIEWER');

-- CreateEnum
CREATE TYPE "SlaStatus" AS ENUM ('DRAFT', 'PROPOSED', 'ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ConditionType" AS ENUM ('DETERMINISTIC', 'JUDGMENT');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('DRAFT', 'CREATED', 'IN_TRANSIT', 'DELIVERED', 'EVIDENCE_LOCKED', 'FINALIZED', 'DISPUTED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "EvidenceType" AS ENUM ('GPS_POINT', 'ROUTE_TRACE', 'TEMPERATURE_READING', 'DELIVERY_TIMESTAMP', 'PICKUP_TIMESTAMP', 'EPOD', 'PHOTO', 'DOCUMENT', 'SEAL_EVENT', 'DRIVER_EVENT', 'VEHICLE_EVENT', 'EXCEPTION_EVENT', 'APPROVAL_EVENT', 'TELEMETRY_SUMMARY', 'WEB_SOURCE', 'CARRIER_STATEMENT');

-- CreateEnum
CREATE TYPE "DataClassification" AS ENUM ('PUBLIC', 'HASH_ONLY', 'PRIVATE_OFFCHAIN');

-- CreateEnum
CREATE TYPE "VerificationState" AS ENUM ('RECEIVED', 'HASH_VERIFIED', 'REGISTERED_ON_CHAIN', 'REJECTED');

-- CreateEnum
CREATE TYPE "EvaluationStatus" AS ENUM ('NOT_EVALUATED', 'PASS', 'FAIL', 'PENDING_ADJUDICATION', 'INSUFFICIENT_EVIDENCE');

-- CreateEnum
CREATE TYPE "AdjudicationStatus" AS ENUM ('REQUESTED', 'CONSENSUS_PENDING', 'DECIDED', 'FINALIZED', 'FAILED', 'UNDETERMINED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('NOT_CONFIGURED', 'PENDING', 'READY', 'SETTLED', 'FAILED');

-- CreateEnum
CREATE TYPE "ChainTxStatus" AS ENUM ('SUBMITTED', 'PROCESSING', 'CONSENSUS_PENDING', 'ACCEPTED', 'FINALIZED', 'UNDETERMINED', 'CANCELED', 'NOT_FOUND');

-- CreateEnum
CREATE TYPE "ExecutionOutcome" AS ENUM ('UNKNOWN', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "AuditEventType" AS ENUM ('ORG_CREATED', 'MEMBER_ADDED', 'SLA_CREATED', 'SLA_PROPOSED', 'SLA_ACCEPTED', 'SLA_CANCELLED', 'SHIPMENT_CREATED', 'TRIP_STARTED', 'EVIDENCE_ADDED', 'EVIDENCE_REGISTERED', 'DELIVERY_SUBMITTED', 'EVIDENCE_LOCKED', 'MEASUREMENT_RECORDED', 'ADJUDICATION_REQUESTED', 'ADJUDICATION_FINALIZED', 'SHIPMENT_FINALIZED', 'DISPUTE_OPENED', 'DISPUTE_RESOLUTION_PROPOSED', 'APPEAL_SUBMITTED', 'SETTLEMENT_COMPLETED', 'TRANSACTION_FAILED', 'INTEGRATION_CHANGED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "displayName" TEXT,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthNonce" (
    "nonce" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthNonce_pkey" PRIMARY KEY ("nonce")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "OrganizationKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "onboardingDoneAt" TIMESTAMP(3),
    "storageProvider" TEXT NOT NULL DEFAULT 'local',
    "storageConfigured" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "role" "MemberRole" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "label" TEXT,
    "vehicleType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Driver" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sla" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "shipperOrgId" TEXT NOT NULL,
    "carrierOrgId" TEXT,
    "shipperWallet" TEXT NOT NULL,
    "carrierWallet" TEXT NOT NULL,
    "status" "SlaStatus" NOT NULL DEFAULT 'DRAFT',
    "effectiveFrom" TIMESTAMP(3),
    "effectiveTo" TIMESTAMP(3),
    "cargoRequirements" TEXT,
    "origin" TEXT,
    "destination" TEXT,
    "destinationLat" DOUBLE PRECISION,
    "destinationLng" DOUBLE PRECISION,
    "destinationRadiusM" INTEGER,
    "approvedRoute" JSONB,
    "corridorWidthM" INTEGER,
    "deliveryWindowStart" TIMESTAMP(3),
    "deliveryWindowEnd" TIMESTAMP(3),
    "evidenceWindowHours" INTEGER NOT NULL DEFAULT 24,
    "disputeWindowHours" INTEGER NOT NULL DEFAULT 72,
    "breachSeverities" TEXT[] DEFAULT ARRAY['CRITICAL']::TEXT[],
    "insufficientPolicy" TEXT NOT NULL DEFAULT 'INSUFFICIENT_EVIDENCE',
    "notes" TEXT,
    "termsJson" JSONB,
    "termsHash" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "chainNetwork" TEXT,
    "chainContract" TEXT,
    "chainCreateTx" TEXT,
    "chainAcceptTx" TEXT,
    "chainStatus" TEXT,
    "chainSyncedAt" TIMESTAMP(3),

    CONSTRAINT "Sla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlaCondition" (
    "id" TEXT NOT NULL,
    "slaId" TEXT NOT NULL,
    "conditionKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "conditionType" "ConditionType" NOT NULL,
    "evidenceRequirements" TEXT[],
    "evaluationMethod" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "consequence" TEXT NOT NULL,
    "consequenceAmount" TEXT,
    "consequenceCurrency" TEXT,
    "metric" TEXT,
    "operator" TEXT,
    "thresholdA" TEXT,
    "thresholdB" TEXT,
    "displayUnit" TEXT,
    "maxGapMinutes" INTEGER,
    "clause" TEXT,
    "allowedDomains" TEXT[],
    "clauseApprovedAt" TIMESTAMP(3),
    "clauseApprovedById" TEXT,

    CONSTRAINT "SlaCondition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "id" TEXT NOT NULL,
    "slaId" TEXT NOT NULL,
    "reference" TEXT,
    "origin" TEXT,
    "destination" TEXT,
    "scheduledPickup" TIMESTAMP(3),
    "scheduledDelivery" TIMESTAMP(3),
    "vehicleId" TEXT,
    "driverId" TEXT,
    "cargoDescription" TEXT,
    "manifestJson" JSONB,
    "manifestHash" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'DRAFT',
    "startedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "finalizedAt" TIMESTAMP(3),
    "finalOutcome" TEXT,
    "consequences" JSONB,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "chainStatus" TEXT,
    "chainSyncedAt" TIMESTAMP(3),

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "evidenceKey" TEXT NOT NULL,
    "type" "EvidenceType" NOT NULL,
    "source" TEXT NOT NULL,
    "sourceReference" TEXT,
    "capturedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentHash" TEXT NOT NULL,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "metadata" JSONB,
    "verificationState" "VerificationState" NOT NULL DEFAULT 'RECEIVED',
    "classification" "DataClassification" NOT NULL DEFAULT 'HASH_ONLY',
    "submitterUserId" TEXT NOT NULL,
    "submitterWallet" TEXT NOT NULL,
    "storageReference" TEXT,
    "publicUri" TEXT,
    "summary" TEXT NOT NULL DEFAULT '',
    "chainTxHash" TEXT,
    "registeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryReading" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,
    "temperature" DOUBLE PRECISION,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,

    CONSTRAINT "TelemetryReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConditionEvaluation" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "conditionId" TEXT NOT NULL,
    "status" "EvaluationStatus" NOT NULL DEFAULT 'NOT_EVALUATED',
    "method" TEXT NOT NULL,
    "observedLow" TEXT,
    "observedHigh" TEXT,
    "sampleCount" INTEGER,
    "inputHash" TEXT,
    "inputDetail" JSONB,
    "reasonCode" TEXT,
    "summary" TEXT,
    "evidenceUsed" TEXT[],
    "confidenceBp" INTEGER,
    "webFacts" JSONB,
    "evaluatedAt" TIMESTAMP(3),
    "chainTxHash" TEXT,
    "source" TEXT NOT NULL DEFAULT 'CHAIN',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConditionEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Adjudication" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "conditionId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "clause" TEXT NOT NULL,
    "evidenceSnapshot" JSONB NOT NULL,
    "status" "AdjudicationStatus" NOT NULL DEFAULT 'REQUESTED',
    "network" TEXT NOT NULL,
    "txHash" TEXT,
    "outcome" TEXT,
    "reasonCode" TEXT,
    "summary" TEXT,
    "evidenceUsed" TEXT[],
    "confidenceBp" INTEGER,
    "webFacts" JSONB,
    "consensusStatus" TEXT,
    "executionResult" TEXT,
    "decidedAt" TIMESTAMP(3),
    "appealTxHash" TEXT,
    "appealStatus" TEXT,
    "requestedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Adjudication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "openedByWallet" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "statementHash" TEXT NOT NULL,
    "references" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "txHash" TEXT,
    "resolutionOutcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settlement" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "conditionId" TEXT,
    "consequence" TEXT NOT NULL,
    "adapter" TEXT NOT NULL DEFAULT 'none',
    "status" "SettlementStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "amount" TEXT,
    "asset" TEXT,
    "network" TEXT,
    "txHash" TEXT,
    "settledAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainTransaction" (
    "hash" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "contractAddress" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedWallet" TEXT NOT NULL,
    "status" "ChainTxStatus" NOT NULL DEFAULT 'SUBMITTED',
    "statusName" TEXT,
    "executionResult" "ExecutionOutcome" NOT NULL DEFAULT 'UNKNOWN',
    "executionDetail" TEXT,
    "effectsAppliedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainTransaction_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "secretEncrypted" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookDelivery" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyRecord" (
    "key" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT,
    "type" "AuditEventType" NOT NULL,
    "actorUserId" TEXT,
    "actorWallet" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "reference" TEXT,
    "txHash" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_walletAddress_key" ON "User"("walletAddress");

-- CreateIndex
CREATE INDEX "AuthNonce_walletAddress_idx" ON "AuthNonce"("walletAddress");

-- CreateIndex
CREATE INDEX "Membership_orgId_idx" ON "Membership"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_orgId_key" ON "Membership"("userId", "orgId");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_orgId_registration_key" ON "Vehicle"("orgId", "registration");

-- CreateIndex
CREATE INDEX "Sla_shipperOrgId_idx" ON "Sla"("shipperOrgId");

-- CreateIndex
CREATE INDEX "Sla_carrierOrgId_idx" ON "Sla"("carrierOrgId");

-- CreateIndex
CREATE INDEX "Sla_carrierWallet_idx" ON "Sla"("carrierWallet");

-- CreateIndex
CREATE UNIQUE INDEX "SlaCondition_slaId_conditionKey_key" ON "SlaCondition"("slaId", "conditionKey");

-- CreateIndex
CREATE INDEX "Shipment_slaId_idx" ON "Shipment"("slaId");

-- CreateIndex
CREATE UNIQUE INDEX "Evidence_shipmentId_evidenceKey_key" ON "Evidence"("shipmentId", "evidenceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Evidence_shipmentId_contentHash_key" ON "Evidence"("shipmentId", "contentHash");

-- CreateIndex
CREATE INDEX "TelemetryReading_shipmentId_kind_recordedAt_idx" ON "TelemetryReading"("shipmentId", "kind", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ConditionEvaluation_shipmentId_conditionId_key" ON "ConditionEvaluation"("shipmentId", "conditionId");

-- CreateIndex
CREATE UNIQUE INDEX "Adjudication_txHash_key" ON "Adjudication"("txHash");

-- CreateIndex
CREATE UNIQUE INDEX "ChainTransaction_idempotencyKey_key" ON "ChainTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ChainTransaction_status_idx" ON "ChainTransaction"("status");

-- CreateIndex
CREATE INDEX "ChainTransaction_entityType_entityId_idx" ON "ChainTransaction"("entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookDelivery_integrationId_deliveryId_key" ON "WebhookDelivery"("integrationId", "deliveryId");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_idx" ON "AuditEvent"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditEvent_orgId_createdAt_idx" ON "AuditEvent"("orgId", "createdAt");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlaCondition" ADD CONSTRAINT "SlaCondition_slaId_fkey" FOREIGN KEY ("slaId") REFERENCES "Sla"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_slaId_fkey" FOREIGN KEY ("slaId") REFERENCES "Sla"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryReading" ADD CONSTRAINT "TelemetryReading_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryReading" ADD CONSTRAINT "TelemetryReading_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConditionEvaluation" ADD CONSTRAINT "ConditionEvaluation_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConditionEvaluation" ADD CONSTRAINT "ConditionEvaluation_conditionId_fkey" FOREIGN KEY ("conditionId") REFERENCES "SlaCondition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Adjudication" ADD CONSTRAINT "Adjudication_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Adjudication" ADD CONSTRAINT "Adjudication_conditionId_fkey" FOREIGN KEY ("conditionId") REFERENCES "SlaCondition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Integration" ADD CONSTRAINT "Integration_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

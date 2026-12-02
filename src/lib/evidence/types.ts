import type { DataClassification, EvidenceType } from "@/generated/prisma/client";

export const EVIDENCE_TYPES = [
  "GPS_POINT",
  "ROUTE_TRACE",
  "TEMPERATURE_READING",
  "DELIVERY_TIMESTAMP",
  "PICKUP_TIMESTAMP",
  "EPOD",
  "PHOTO",
  "DOCUMENT",
  "SEAL_EVENT",
  "DRIVER_EVENT",
  "VEHICLE_EVENT",
  "EXCEPTION_EVENT",
  "APPROVAL_EVENT",
  "TELEMETRY_SUMMARY",
  "WEB_SOURCE",
  "CARRIER_STATEMENT",
] as const satisfies readonly EvidenceType[];

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  GPS_POINT: "GPS point",
  ROUTE_TRACE: "Route trace",
  TEMPERATURE_READING: "Temperature readings",
  DELIVERY_TIMESTAMP: "Delivery timestamp",
  PICKUP_TIMESTAMP: "Pickup timestamp",
  EPOD: "Electronic proof of delivery",
  PHOTO: "Photo",
  DOCUMENT: "Document",
  SEAL_EVENT: "Seal event",
  DRIVER_EVENT: "Driver event",
  VEHICLE_EVENT: "Vehicle event",
  EXCEPTION_EVENT: "Exception event",
  APPROVAL_EVENT: "Approval event",
  TELEMETRY_SUMMARY: "Telemetry summary",
  WEB_SOURCE: "Web source",
  CARRIER_STATEMENT: "Carrier statement",
};

/**
 * Default privacy classification per evidence type (docs/PRIVACY.md).
 *  PUBLIC            — summary and URI may go on-chain and be fetched by validators.
 *  HASH_ONLY         — only content hash + a party-written summary go on-chain.
 *  PRIVATE_OFFCHAIN  — never referenced on-chain beyond its hash.
 */
export const DEFAULT_CLASSIFICATION: Record<EvidenceType, DataClassification> = {
  GPS_POINT: "HASH_ONLY",
  ROUTE_TRACE: "HASH_ONLY",
  TEMPERATURE_READING: "HASH_ONLY",
  DELIVERY_TIMESTAMP: "HASH_ONLY",
  PICKUP_TIMESTAMP: "HASH_ONLY",
  EPOD: "HASH_ONLY",
  PHOTO: "HASH_ONLY",
  DOCUMENT: "HASH_ONLY",
  SEAL_EVENT: "HASH_ONLY",
  DRIVER_EVENT: "PRIVATE_OFFCHAIN",
  VEHICLE_EVENT: "HASH_ONLY",
  EXCEPTION_EVENT: "HASH_ONLY",
  APPROVAL_EVENT: "HASH_ONLY",
  TELEMETRY_SUMMARY: "HASH_ONLY",
  WEB_SOURCE: "PUBLIC",
  CARRIER_STATEMENT: "HASH_ONLY",
};

/** Evidence types whose files the adjudicator may view as images (if PUBLIC). */
export const IMAGE_EVIDENCE_TYPES: EvidenceType[] = ["PHOTO", "EPOD", "DOCUMENT"];

export const MAX_SUMMARY_CHARS = 1500;

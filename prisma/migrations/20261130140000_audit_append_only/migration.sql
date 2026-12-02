-- Audit events are append-only. Block UPDATE and DELETE at the database level
-- so that application bugs or compromised app credentials cannot rewrite history.
-- (A superuser can still drop the trigger; that action itself is visible in
-- PostgreSQL logs and is an explicit, documented administrative operation.)

CREATE OR REPLACE FUNCTION fleetsla_audit_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditEvent is append-only (attempted %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_event_no_update
  BEFORE UPDATE ON "AuditEvent"
  FOR EACH ROW EXECUTE FUNCTION fleetsla_audit_immutable();

CREATE TRIGGER audit_event_no_delete
  BEFORE DELETE ON "AuditEvent"
  FOR EACH ROW EXECUTE FUNCTION fleetsla_audit_immutable();

-- Office staff can record approval for an estimate that was delivered outside the app.
CREATE OR REPLACE FUNCTION prevent_estimate_version_mutation_after_send()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Estimate version % cannot be deleted after it has been sent; create a new version', OLD.id
        USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'accepted' THEN
    RAISE EXCEPTION 'Accepted estimate version % is immutable', OLD.id
      USING ERRCODE = '55000';
  END IF;

  IF (OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'sent')
      AND NOT (NEW.status = 'accepted' AND NEW.acceptance_method IS NOT DISTINCT FROM 'internal_office_approval'))
    OR (OLD.status = 'sent' AND NEW.status NOT IN ('sent', 'viewed', 'accepted', 'declined', 'expired', 'superseded', 'revoked'))
    OR (OLD.status = 'viewed' AND NEW.status NOT IN ('viewed', 'accepted', 'declined', 'expired', 'superseded', 'revoked'))
    OR (OLD.status IN ('declined', 'expired', 'superseded', 'revoked') AND NEW.status <> OLD.status) THEN
    RAISE EXCEPTION 'Invalid estimate version status transition: % -> %', OLD.status, NEW.status
      USING ERRCODE = '55000';
  END IF;

  IF OLD.status IN ('sent', 'viewed', 'declined', 'expired', 'superseded', 'revoked')
    AND (to_jsonb(NEW) - ARRAY[
      'status', 'viewed_at', 'accepted_at', 'accepted_by_name', 'accepted_by_email',
      'acceptance_method', 'acceptance_terms_snapshot', 'declined_at', 'declined_by_name', 'decline_reason', 'updated_at'
    ]) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY[
      'status', 'viewed_at', 'accepted_at', 'accepted_by_name', 'accepted_by_email',
      'acceptance_method', 'acceptance_terms_snapshot', 'declined_at', 'declined_by_name', 'decline_reason', 'updated_at'
    ]) THEN
    RAISE EXCEPTION 'Estimate version % content is immutable after it has been sent; create a new version', OLD.id
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$$;

-- SoloStone core customer, property, job, and fixed-price estimate tables.
-- Drizzle migration runner: pnpm --filter @workspace/db exec drizzle-kit migrate
-- Amounts are stored in minor currency units (cents) to avoid floating-point rounding.

CREATE TYPE service_type AS ENUM (
  'lawn_care',
  'landscaping',
  'handyman',
  'construction'
);
--> statement-breakpoint


CREATE TYPE job_status AS ENUM (
  'lead',
  'estimate_draft',
  'awaiting_approval',
  'approved',
  'scheduled',
  'in_progress',
  'completed',
  'invoiced',
  'cancelled'
);
--> statement-breakpoint


CREATE TYPE estimate_status AS ENUM (
  'draft',
  'sent',
  'viewed',
  'accepted',
  'declined',
  'expired',
  'superseded',
  'revoked'
);
--> statement-breakpoint


CREATE TYPE estimate_version_status AS ENUM (
  'draft',
  'sent',
  'viewed',
  'accepted',
  'declined',
  'expired',
  'superseded',
  'revoked'
);
--> statement-breakpoint


CREATE TYPE estimate_pricing_method AS ENUM (
  'fixed_price',
  'hourly'
);
--> statement-breakpoint


CREATE TYPE deposit_type AS ENUM (
  'none',
  'fixed',
  'percent'
);
--> statement-breakpoint


CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_name_not_blank CHECK (length(btrim(name)) > 0)
);
--> statement-breakpoint


CREATE INDEX customers_name_idx ON customers (name);
--> statement-breakpoint

CREATE INDEX customers_email_idx ON customers (lower(email)) WHERE email IS NOT NULL;
--> statement-breakpoint

CREATE INDEX customers_phone_idx ON customers (phone) WHERE phone IS NOT NULL;
--> statement-breakpoint


CREATE TABLE properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  label text NOT NULL DEFAULT 'Primary property',
  address_line1 text NOT NULL,
  address_line2 text,
  city text,
  region text,
  postal_code text,
  country_code char(2) NOT NULL DEFAULT 'US',
  access_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT properties_label_not_blank CHECK (length(btrim(label)) > 0),
  CONSTRAINT properties_address_line1_not_blank CHECK (length(btrim(address_line1)) > 0),
  CONSTRAINT properties_customer_id_id_unique UNIQUE (customer_id, id)
);
--> statement-breakpoint


CREATE INDEX properties_customer_id_idx ON properties (customer_id);
--> statement-breakpoint

CREATE INDEX properties_postal_code_idx ON properties (postal_code);
--> statement-breakpoint


CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  property_id uuid NOT NULL,
  job_number text NOT NULL UNIQUE,
  service_type service_type NOT NULL,
  title text NOT NULL,
  description text,
  status job_status NOT NULL DEFAULT 'lead',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  completed_at timestamptz,
  assigned_crew text,
  dispatch_notes text,
  internal_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jobs_job_number_not_blank CHECK (length(btrim(job_number)) > 0),
  CONSTRAINT jobs_title_not_blank CHECK (length(btrim(title)) > 0),
  CONSTRAINT jobs_schedule_order CHECK (
    scheduled_end IS NULL OR scheduled_start IS NULL OR scheduled_end >= scheduled_start
  ),
  CONSTRAINT jobs_property_belongs_to_customer_fk
    FOREIGN KEY (customer_id, property_id)
    REFERENCES properties (customer_id, id)
    ON DELETE RESTRICT
);
--> statement-breakpoint


CREATE INDEX jobs_customer_id_idx ON jobs (customer_id);
--> statement-breakpoint

CREATE INDEX jobs_property_id_idx ON jobs (property_id);
--> statement-breakpoint

CREATE INDEX jobs_status_idx ON jobs (status);
--> statement-breakpoint

CREATE INDEX jobs_service_type_idx ON jobs (service_type);
--> statement-breakpoint

CREATE INDEX jobs_scheduled_start_idx ON jobs (scheduled_start) WHERE scheduled_start IS NOT NULL;
--> statement-breakpoint


CREATE TABLE estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE RESTRICT,
  estimate_number text NOT NULL UNIQUE,
  status estimate_status NOT NULL DEFAULT 'draft',
  current_version_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estimates_estimate_number_not_blank CHECK (length(btrim(estimate_number)) > 0)
);
--> statement-breakpoint


CREATE INDEX estimates_job_id_idx ON estimates (job_id);
--> statement-breakpoint

CREATE INDEX estimates_status_idx ON estimates (status);
--> statement-breakpoint


CREATE TABLE estimate_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES estimates(id) ON DELETE RESTRICT,
  version_number integer NOT NULL,
  status estimate_version_status NOT NULL DEFAULT 'draft',
  pricing_method estimate_pricing_method NOT NULL DEFAULT 'fixed_price',
  currency char(3) NOT NULL DEFAULT 'USD',
  scope_summary text NOT NULL,
  exclusions text,
  assumptions text,
  payment_terms text,
  schedule_terms text,
  expiration_date date,
  -- Keeping line items in the version snapshot ensures a later edit cannot
  -- change the item descriptions or prices shown on an already-sent estimate.
  -- The API should validate each item's shape and recalculate all totals.
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal_cents bigint NOT NULL DEFAULT 0,
  discount_cents bigint NOT NULL DEFAULT 0,
  tax_cents bigint NOT NULL DEFAULT 0,
  tax_rate_percent numeric(7, 4) NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL DEFAULT 0,
  deposit_type deposit_type NOT NULL DEFAULT 'none',
  deposit_value numeric(7, 4),
  deposit_due_cents bigint NOT NULL DEFAULT 0,
  fixed_price_statement text NOT NULL DEFAULT
    'This is the total price for the scope listed in this estimate. It is not calculated from the number of hours worked. Additional work or a change in scope requires a separately approved change order.',
  sent_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  accepted_by_name text,
  accepted_by_email text,
  acceptance_method text,
  acceptance_terms_snapshot text,
  public_token text,
  declined_at timestamptz,
  declined_by_name text,
  decline_reason text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estimate_versions_version_positive CHECK (version_number > 0),
  CONSTRAINT estimate_versions_scope_not_blank CHECK (length(btrim(scope_summary)) > 0),
  CONSTRAINT estimate_versions_fixed_price_statement_not_blank CHECK (length(btrim(fixed_price_statement)) > 0),
  CONSTRAINT estimate_versions_line_items_array CHECK (jsonb_typeof(line_items) = 'array'),
  CONSTRAINT estimate_versions_amounts_nonnegative CHECK (
    subtotal_cents >= 0 AND discount_cents >= 0 AND tax_cents >= 0
    AND total_cents >= 0 AND deposit_due_cents >= 0
  ),
  CONSTRAINT estimate_versions_total_consistent CHECK (
    total_cents = subtotal_cents - discount_cents + tax_cents
  ),
  CONSTRAINT estimate_versions_tax_rate_valid CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 100),
  CONSTRAINT estimate_versions_discount_not_above_subtotal CHECK (discount_cents <= subtotal_cents),
  CONSTRAINT estimate_versions_deposit_not_above_total CHECK (deposit_due_cents <= total_cents),
  CONSTRAINT estimate_versions_deposit_value_valid CHECK (
    (deposit_type = 'none' AND deposit_value IS NULL AND deposit_due_cents = 0)
    OR (deposit_type = 'fixed' AND deposit_value IS NOT NULL AND deposit_value >= 0)
    OR (deposit_type = 'percent' AND deposit_value IS NOT NULL AND deposit_value >= 0 AND deposit_value <= 100)
  ),
  CONSTRAINT estimate_versions_acceptance_complete CHECK (
    status <> 'accepted' OR (
      accepted_at IS NOT NULL
      AND accepted_by_name IS NOT NULL
      AND length(btrim(accepted_by_name)) > 0
      AND acceptance_terms_snapshot IS NOT NULL
      AND length(btrim(acceptance_terms_snapshot)) > 0
    )
  ),
  CONSTRAINT estimate_versions_unique_version UNIQUE (estimate_id, version_number),
  -- Composite key allows estimates.current_version_id to reference only one of its own versions.
  CONSTRAINT estimate_versions_estimate_id_id_unique UNIQUE (estimate_id, id)
);
--> statement-breakpoint


CREATE INDEX estimate_versions_estimate_id_idx ON estimate_versions (estimate_id);
--> statement-breakpoint

CREATE INDEX estimate_versions_status_idx ON estimate_versions (status);
--> statement-breakpoint

CREATE INDEX estimate_versions_expiration_date_idx
  ON estimate_versions (expiration_date)
  WHERE expiration_date IS NOT NULL;
--> statement-breakpoint

CREATE INDEX estimate_versions_accepted_at_idx
  ON estimate_versions (accepted_at)
  WHERE accepted_at IS NOT NULL;
--> statement-breakpoint

CREATE UNIQUE INDEX estimate_versions_public_token_idx
  ON estimate_versions (public_token)
  WHERE public_token IS NOT NULL;
--> statement-breakpoint


-- A sent version's quoted content is immutable, while lifecycle fields can record
-- viewing and acceptance. An accepted version cannot be changed or deleted.
-- To change sent/accepted quote content, create a new estimate_versions row.
CREATE FUNCTION prevent_estimate_version_mutation_after_send()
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

  IF (OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'sent'))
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
--> statement-breakpoint


CREATE TRIGGER estimate_versions_immutable_after_send
  BEFORE UPDATE OR DELETE ON estimate_versions
  FOR EACH ROW
  EXECUTE FUNCTION prevent_estimate_version_mutation_after_send();
--> statement-breakpoint


-- Keep updated_at current on mutable core records. Estimate versions become immutable
-- after sending, so updates before sending retain the standard timestamp behavior.
CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint


CREATE TRIGGER customers_set_updated_at
  BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint


CREATE TRIGGER properties_set_updated_at
  BEFORE UPDATE ON properties
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint


CREATE TRIGGER jobs_set_updated_at
  BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint


CREATE TRIGGER estimates_set_updated_at
  BEFORE UPDATE ON estimates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint


CREATE TRIGGER estimate_versions_set_updated_at
  BEFORE UPDATE ON estimate_versions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

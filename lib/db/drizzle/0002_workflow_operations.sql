-- Operational workflow records for service plans, crews, job execution, private photos,
-- completion invoices, manual payments, and public fixed-price change-order approval.
-- Amounts are stored in minor currency units (cents).

CREATE TYPE service_plan_cadence AS ENUM (
  'weekly',
  'biweekly',
  'monthly',
  'seasonal',
  'custom'
);
--> statement-breakpoint

CREATE TYPE service_plan_status AS ENUM (
  'active',
  'paused',
  'cancelled'
);
--> statement-breakpoint

CREATE TYPE team_member_status AS ENUM ('active', 'inactive');
--> statement-breakpoint

CREATE TYPE job_task_status AS ENUM (
  'pending',
  'in_progress',
  'completed',
  'skipped'
);
--> statement-breakpoint

CREATE TYPE job_photo_phase AS ENUM ('before', 'progress', 'after');
--> statement-breakpoint

CREATE TYPE invoice_status AS ENUM (
  'draft',
  'issued',
  'partially_paid',
  'paid',
  'void'
);
--> statement-breakpoint

CREATE TYPE manual_payment_method AS ENUM (
  'cash',
  'check',
  'bank_transfer',
  'card_manual',
  'other'
);
--> statement-breakpoint

CREATE TYPE change_order_status AS ENUM (
  'draft',
  'sent',
  'viewed',
  'accepted',
  'declined',
  'superseded'
);
--> statement-breakpoint

CREATE TABLE service_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  property_id uuid NOT NULL,
  service_type service_type NOT NULL,
  title text NOT NULL,
  description text,
  cadence service_plan_cadence NOT NULL,
  custom_interval_days integer,
  seasonal_start_month integer,
  seasonal_end_month integer,
  fixed_price_cents bigint NOT NULL,
  currency char(3) NOT NULL DEFAULT 'USD',
  next_service_date date NOT NULL,
  status service_plan_status NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_plans_title_not_blank CHECK (length(btrim(title)) > 0),
  CONSTRAINT service_plans_lawn_or_landscaping CHECK (service_type IN ('lawn_care', 'landscaping')),
  CONSTRAINT service_plans_fixed_price_nonnegative CHECK (fixed_price_cents >= 0),
  CONSTRAINT service_plans_custom_interval_valid CHECK (
    (cadence = 'custom' AND custom_interval_days IS NOT NULL AND custom_interval_days > 0)
    OR (cadence <> 'custom' AND custom_interval_days IS NULL)
  ),
  CONSTRAINT service_plans_season_months_valid CHECK (
    (cadence = 'seasonal' AND seasonal_start_month BETWEEN 1 AND 12 AND seasonal_end_month BETWEEN 1 AND 12)
    OR (cadence <> 'seasonal' AND seasonal_start_month IS NULL AND seasonal_end_month IS NULL)
  ),
  CONSTRAINT service_plans_property_belongs_to_customer_fk
    FOREIGN KEY (customer_id, property_id)
    REFERENCES properties (customer_id, id)
    ON DELETE RESTRICT
);
--> statement-breakpoint

CREATE INDEX service_plans_customer_id_idx ON service_plans (customer_id);
--> statement-breakpoint
CREATE INDEX service_plans_property_id_idx ON service_plans (property_id);
--> statement-breakpoint
CREATE INDEX service_plans_status_next_service_date_idx ON service_plans (status, next_service_date);
--> statement-breakpoint

ALTER TABLE jobs ADD COLUMN service_plan_id uuid;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN service_date date;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN fixed_price_cents bigint;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN currency char(3) NOT NULL DEFAULT 'USD';
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN weather_delayed boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN weather_delay_reason text;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN weather_delayed_at timestamptz;
--> statement-breakpoint
ALTER TABLE jobs ADD CONSTRAINT jobs_service_plan_id_fk
  FOREIGN KEY (service_plan_id) REFERENCES service_plans(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE jobs ADD CONSTRAINT jobs_fixed_price_nonnegative
  CHECK (fixed_price_cents IS NULL OR fixed_price_cents >= 0);
--> statement-breakpoint
ALTER TABLE jobs ADD CONSTRAINT jobs_weather_delay_complete CHECK (
  (NOT weather_delayed AND weather_delay_reason IS NULL AND weather_delayed_at IS NULL)
  OR (weather_delayed AND weather_delay_reason IS NOT NULL
    AND length(btrim(weather_delay_reason)) > 0 AND weather_delayed_at IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX jobs_service_plan_id_idx ON jobs (service_plan_id) WHERE service_plan_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX jobs_service_date_idx ON jobs (service_date) WHERE service_date IS NOT NULL;
--> statement-breakpoint

CREATE TABLE job_schedule_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  old_scheduled_start timestamptz,
  old_scheduled_end timestamptz,
  new_scheduled_start timestamptz NOT NULL,
  new_scheduled_end timestamptz NOT NULL,
  weather_delay_reason text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_schedule_history_reason_not_blank CHECK (length(btrim(weather_delay_reason)) > 0),
  CONSTRAINT job_schedule_history_old_schedule_pair CHECK (
    (old_scheduled_start IS NULL AND old_scheduled_end IS NULL)
    OR (old_scheduled_start IS NOT NULL AND old_scheduled_end IS NOT NULL
      AND old_scheduled_end >= old_scheduled_start)
  ),
  CONSTRAINT job_schedule_history_new_schedule_order CHECK (
    new_scheduled_end >= new_scheduled_start
  )
);
--> statement-breakpoint
CREATE INDEX job_schedule_history_job_changed_idx ON job_schedule_history (job_id, changed_at);
--> statement-breakpoint

CREATE TABLE team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  phone text,
  role text,
  status team_member_status NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_members_name_not_blank CHECK (length(btrim(name)) > 0)
);
--> statement-breakpoint
CREATE INDEX team_members_status_idx ON team_members (status);
--> statement-breakpoint
CREATE INDEX team_members_name_idx ON team_members (name);
--> statement-breakpoint

CREATE TABLE team_member_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_member_id uuid NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  start_time time,
  end_time time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_member_availability_day_range CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT team_member_availability_window_valid CHECK (
    (is_available AND start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
    OR (NOT is_available AND start_time IS NULL AND end_time IS NULL)
  ),
  CONSTRAINT team_member_availability_member_day_unique UNIQUE (team_member_id, day_of_week)
);
--> statement-breakpoint
CREATE INDEX team_member_availability_member_idx ON team_member_availability (team_member_id);
--> statement-breakpoint

CREATE TABLE job_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  team_member_id uuid NOT NULL REFERENCES team_members(id) ON DELETE RESTRICT,
  role text,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_team_members_job_member_unique UNIQUE (job_id, team_member_id)
);
--> statement-breakpoint
CREATE INDEX job_team_members_job_id_idx ON job_team_members (job_id);
--> statement-breakpoint
CREATE INDEX job_team_members_team_member_id_idx ON job_team_members (team_member_id);
--> statement-breakpoint

CREATE TABLE job_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  status job_task_status NOT NULL DEFAULT 'pending',
  completed_at timestamptz,
  completed_by_team_member_id uuid REFERENCES team_members(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_tasks_title_not_blank CHECK (length(btrim(title)) > 0),
  CONSTRAINT job_tasks_sort_order_nonnegative CHECK (sort_order >= 0),
  CONSTRAINT job_tasks_completion_consistent CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL AND completed_by_team_member_id IS NULL)
  )
);
--> statement-breakpoint
CREATE INDEX job_tasks_job_sort_idx ON job_tasks (job_id, sort_order);
--> statement-breakpoint
CREATE INDEX job_tasks_status_idx ON job_tasks (status);
--> statement-breakpoint

CREATE TABLE job_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  phase job_photo_phase NOT NULL,
  file_name text NOT NULL,
  content_type text NOT NULL,
  byte_size integer NOT NULL,
  image_data bytea NOT NULL,
  caption text,
  captured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_photos_file_name_not_blank CHECK (length(btrim(file_name)) > 0),
  CONSTRAINT job_photos_content_type_allowed CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT job_photos_byte_size_valid CHECK (byte_size > 0 AND byte_size <= 5242880),
  CONSTRAINT job_photos_byte_size_matches_data CHECK (byte_size = octet_length(image_data)),
  CONSTRAINT job_photos_image_data_max_5mb CHECK (octet_length(image_data) <= 5242880)
);
--> statement-breakpoint
CREATE INDEX job_photos_job_phase_idx ON job_photos (job_id, phase);
--> statement-breakpoint

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL UNIQUE REFERENCES jobs(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE,
  status invoice_status NOT NULL DEFAULT 'draft',
  currency char(3) NOT NULL DEFAULT 'USD',
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal_cents bigint NOT NULL,
  tax_cents bigint NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL,
  amount_paid_cents bigint NOT NULL DEFAULT 0,
  notes text,
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoices_number_not_blank CHECK (length(btrim(invoice_number)) > 0),
  CONSTRAINT invoices_line_items_array CHECK (jsonb_typeof(line_items) = 'array'),
  CONSTRAINT invoices_amounts_nonnegative CHECK (
    subtotal_cents >= 0 AND tax_cents >= 0 AND total_cents >= 0 AND amount_paid_cents >= 0
  ),
  CONSTRAINT invoices_total_consistent CHECK (total_cents = subtotal_cents + tax_cents),
  CONSTRAINT invoices_paid_not_above_total CHECK (amount_paid_cents <= total_cents),
  CONSTRAINT invoices_partial_status_consistent CHECK (
    status <> 'partially_paid' OR (amount_paid_cents > 0 AND amount_paid_cents < total_cents)
  ),
  CONSTRAINT invoices_payment_status_consistent CHECK (
    (status = 'paid' AND paid_at IS NOT NULL AND amount_paid_cents = total_cents)
    OR (status <> 'paid' AND paid_at IS NULL)
  ),
  CONSTRAINT invoices_issuance_status_consistent CHECK (
    (status = 'draft' AND issued_at IS NULL AND amount_paid_cents = 0)
    OR (status IN ('issued', 'partially_paid', 'paid') AND issued_at IS NOT NULL)
    OR status = 'void'
  )
);
--> statement-breakpoint
CREATE INDEX invoices_status_idx ON invoices (status);
--> statement-breakpoint
CREATE INDEX invoices_job_id_idx ON invoices (job_id);
--> statement-breakpoint

CREATE TABLE invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount_cents bigint NOT NULL,
  method manual_payment_method NOT NULL,
  reference text,
  notes text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_payments_amount_positive CHECK (amount_cents > 0)
);
--> statement-breakpoint
CREATE INDEX invoice_payments_invoice_recorded_idx ON invoice_payments (invoice_id, recorded_at);
--> statement-breakpoint

CREATE TABLE change_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE RESTRICT,
  change_order_number text NOT NULL UNIQUE,
  status change_order_status NOT NULL DEFAULT 'draft',
  title text NOT NULL,
  description text NOT NULL,
  fixed_price_cents bigint NOT NULL,
  currency char(3) NOT NULL DEFAULT 'USD',
  public_token text,
  sent_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  accepted_by_name text,
  acceptance_method text,
  acceptance_terms_snapshot text,
  declined_at timestamptz,
  declined_by_name text,
  decline_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT change_orders_number_not_blank CHECK (length(btrim(change_order_number)) > 0),
  CONSTRAINT change_orders_title_not_blank CHECK (length(btrim(title)) > 0),
  CONSTRAINT change_orders_description_not_blank CHECK (length(btrim(description)) > 0),
  CONSTRAINT change_orders_fixed_price_nonnegative CHECK (fixed_price_cents >= 0),
  CONSTRAINT change_orders_acceptance_complete CHECK (
    status <> 'accepted' OR (
      accepted_at IS NOT NULL
      AND accepted_by_name IS NOT NULL
      AND length(btrim(accepted_by_name)) > 0
      AND acceptance_method = 'typed_signature'
      AND acceptance_terms_snapshot IS NOT NULL
      AND length(btrim(acceptance_terms_snapshot)) > 0
    )
  ),
  CONSTRAINT change_orders_decline_complete CHECK (status <> 'declined' OR declined_at IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX change_orders_job_id_idx ON change_orders (job_id);
--> statement-breakpoint
CREATE INDEX change_orders_status_idx ON change_orders (status);
--> statement-breakpoint
CREATE UNIQUE INDEX change_orders_public_token_idx
  ON change_orders (public_token)
  WHERE public_token IS NOT NULL;
--> statement-breakpoint

-- Sent change orders are a customer-facing fixed-price record. Content becomes
-- immutable; only the review and approval/decline lifecycle fields may change.
CREATE FUNCTION prevent_change_order_mutation_after_send()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Change order % cannot be deleted after it has been sent', OLD.id
        USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'accepted' THEN
    RAISE EXCEPTION 'Accepted change order % is immutable', OLD.id
      USING ERRCODE = '55000';
  END IF;

  IF (OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'sent', 'superseded'))
    OR (OLD.status = 'sent' AND NEW.status NOT IN ('sent', 'viewed', 'accepted', 'declined', 'superseded'))
    OR (OLD.status = 'viewed' AND NEW.status NOT IN ('viewed', 'accepted', 'declined', 'superseded'))
    OR (OLD.status IN ('declined', 'superseded') AND NEW.status <> OLD.status) THEN
    RAISE EXCEPTION 'Invalid change order status transition: % -> %', OLD.status, NEW.status
      USING ERRCODE = '55000';
  END IF;

  IF OLD.status IN ('sent', 'viewed', 'declined', 'superseded')
    AND (to_jsonb(NEW) - ARRAY[
      'status', 'viewed_at', 'accepted_at', 'accepted_by_name', 'acceptance_method',
      'acceptance_terms_snapshot', 'declined_at', 'declined_by_name', 'decline_reason', 'updated_at'
    ]) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY[
      'status', 'viewed_at', 'accepted_at', 'accepted_by_name', 'acceptance_method',
      'acceptance_terms_snapshot', 'declined_at', 'declined_by_name', 'decline_reason', 'updated_at'
    ]) THEN
    RAISE EXCEPTION 'Change order % content is immutable after it has been sent', OLD.id
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER change_orders_immutable_after_send
  BEFORE UPDATE OR DELETE ON change_orders
  FOR EACH ROW EXECUTE FUNCTION prevent_change_order_mutation_after_send();
--> statement-breakpoint

CREATE TRIGGER service_plans_set_updated_at
  BEFORE UPDATE ON service_plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER team_members_set_updated_at
  BEFORE UPDATE ON team_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER team_member_availability_set_updated_at
  BEFORE UPDATE ON team_member_availability
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER job_tasks_set_updated_at
  BEFORE UPDATE ON job_tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER invoices_set_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER change_orders_set_updated_at
  BEFORE UPDATE ON change_orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

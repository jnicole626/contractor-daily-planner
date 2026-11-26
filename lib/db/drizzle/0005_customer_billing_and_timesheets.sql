ALTER TABLE customers ADD COLUMN IF NOT EXISTS billing_rate_type text, ADD COLUMN IF NOT EXISTS billing_rate_cents bigint;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS hourly_rate_cents bigint;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS workdesk_time_entries (
  id uuid PRIMARY KEY, job_id uuid NOT NULL REFERENCES jobs(id), entry_date date NOT NULL,
  worker text NOT NULL, role text NOT NULL, start_time text NOT NULL, end_time text NOT NULL,
  break_minutes integer NOT NULL, billable_minutes integer NOT NULL, notes text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS workdesk_time_entries_job_idx ON workdesk_time_entries(job_id);

import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const serviceTypeEnum = pgEnum("service_type", [
  "lawn_care",
  "landscaping",
  "handyman",
  "construction",
]);

export const jobStatusEnum = pgEnum("job_status", [
  "lead",
  "estimate_draft",
  "awaiting_approval",
  "approved",
  "scheduled",
  "in_progress",
  "completed",
  "invoiced",
  "cancelled",
]);

export const estimateStatusEnum = pgEnum("estimate_status", [
  "draft",
  "sent",
  "viewed",
  "accepted",
  "declined",
  "expired",
  "superseded",
  "revoked",
]);

export const estimateVersionStatusEnum = pgEnum("estimate_version_status", [
  "draft",
  "sent",
  "viewed",
  "accepted",
  "declined",
  "expired",
  "superseded",
  "revoked",
]);

export const estimatePricingMethodEnum = pgEnum("estimate_pricing_method", [
  "fixed_price",
  "hourly",
]);

export const depositTypeEnum = pgEnum("deposit_type", ["none", "fixed", "percent"]);

export const servicePlanCadenceEnum = pgEnum("service_plan_cadence", [
  "weekly",
  "biweekly",
  "monthly",
  "seasonal",
  "custom",
]);

export const servicePlanStatusEnum = pgEnum("service_plan_status", [
  "active",
  "paused",
  "cancelled",
]);

export const teamMemberStatusEnum = pgEnum("team_member_status", ["active", "inactive"]);

export const jobTaskStatusEnum = pgEnum("job_task_status", [
  "pending",
  "in_progress",
  "completed",
  "skipped",
]);

export const jobPhotoPhaseEnum = pgEnum("job_photo_phase", ["before", "progress", "after"]);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "draft",
  "issued",
  "partially_paid",
  "paid",
  "void",
]);

export const manualPaymentMethodEnum = pgEnum("manual_payment_method", [
  "cash",
  "check",
  "bank_transfer",
  "card_manual",
  "other",
]);

export const changeOrderStatusEnum = pgEnum("change_order_status", [
  "draft",
  "sent",
  "viewed",
  "accepted",
  "declined",
  "superseded",
]);

export interface EstimateLineItemRecord {
  id: string;
  category: "labor" | "materials" | "equipment" | "disposal" | "travel" | "other";
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface InvoiceLineItemRecord {
  description: string;
  amountCents: number;
  source: "job_fixed_price" | "accepted_estimate" | "accepted_change_order";
  changeOrderId?: string;
}

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    notes: text("notes"),
    billingRateType: text("billing_rate_type"),
    billingRateCents: bigint("billing_rate_cents", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("customers_name_not_blank", sql`length(btrim(${table.name})) > 0`),
    index("customers_name_idx").on(table.name),
    index("customers_email_idx").on(sql`lower(${table.email})`).where(sql`${table.email} IS NOT NULL`),
    index("customers_phone_idx").on(table.phone).where(sql`${table.phone} IS NOT NULL`),
  ],
);

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    label: text("label").notNull().default("Primary property"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city"),
    region: text("region"),
    postalCode: text("postal_code"),
    countryCode: char("country_code", { length: 2 }).notNull().default("US"),
    accessNotes: text("access_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("properties_label_not_blank", sql`length(btrim(${table.label})) > 0`),
    check("properties_address_line1_not_blank", sql`length(btrim(${table.addressLine1})) > 0`),
    unique("properties_customer_id_id_unique").on(table.customerId, table.id),
    index("properties_customer_id_idx").on(table.customerId),
    index("properties_postal_code_idx").on(table.postalCode),
  ],
);

export const servicePlans = pgTable(
  "service_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").notNull(),
    serviceType: serviceTypeEnum("service_type").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    cadence: servicePlanCadenceEnum("cadence").notNull(),
    customIntervalDays: integer("custom_interval_days"),
    seasonalStartMonth: integer("seasonal_start_month"),
    seasonalEndMonth: integer("seasonal_end_month"),
    fixedPriceCents: bigint("fixed_price_cents", { mode: "number" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    nextServiceDate: date("next_service_date", { mode: "string" }).notNull(),
    status: servicePlanStatusEnum("status").notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("service_plans_title_not_blank", sql`length(btrim(${table.title})) > 0`),
    check("service_plans_lawn_or_landscaping", sql`${table.serviceType} IN ('lawn_care', 'landscaping')`),
    check("service_plans_fixed_price_nonnegative", sql`${table.fixedPriceCents} >= 0`),
    check(
      "service_plans_custom_interval_valid",
      sql`(${table.cadence} = 'custom' AND ${table.customIntervalDays} IS NOT NULL AND ${table.customIntervalDays} > 0) OR (${table.cadence} <> 'custom' AND ${table.customIntervalDays} IS NULL)`,
    ),
    check(
      "service_plans_season_months_valid",
      sql`(${table.cadence} = 'seasonal' AND ${table.seasonalStartMonth} BETWEEN 1 AND 12 AND ${table.seasonalEndMonth} BETWEEN 1 AND 12) OR (${table.cadence} <> 'seasonal' AND ${table.seasonalStartMonth} IS NULL AND ${table.seasonalEndMonth} IS NULL)`,
    ),
    foreignKey({
      name: "service_plans_property_belongs_to_customer_fk",
      columns: [table.customerId, table.propertyId],
      foreignColumns: [properties.customerId, properties.id],
    }).onDelete("restrict"),
    index("service_plans_customer_id_idx").on(table.customerId),
    index("service_plans_property_id_idx").on(table.propertyId),
    index("service_plans_status_next_service_date_idx").on(table.status, table.nextServiceDate),
  ],
);

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").notNull(),
    servicePlanId: uuid("service_plan_id").references(() => servicePlans.id, { onDelete: "set null" }),
    serviceDate: date("service_date", { mode: "string" }),
    jobNumber: text("job_number").notNull().unique(),
    serviceType: serviceTypeEnum("service_type").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    fixedPriceCents: bigint("fixed_price_cents", { mode: "number" }),
    hourlyRateCents: bigint("hourly_rate_cents", { mode: "number" }),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    status: jobStatusEnum("status").notNull().default("lead"),
    scheduledStart: timestamp("scheduled_start", { withTimezone: true }),
    scheduledEnd: timestamp("scheduled_end", { withTimezone: true }),
    weatherDelayed: boolean("weather_delayed").notNull().default(false),
    weatherDelayReason: text("weather_delay_reason"),
    weatherDelayedAt: timestamp("weather_delayed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    assignedCrew: text("assigned_crew"),
    dispatchNotes: text("dispatch_notes"),
    internalNotes: text("internal_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("jobs_job_number_not_blank", sql`length(btrim(${table.jobNumber})) > 0`),
    check("jobs_title_not_blank", sql`length(btrim(${table.title})) > 0`),
    check("jobs_fixed_price_nonnegative", sql`${table.fixedPriceCents} IS NULL OR ${table.fixedPriceCents} >= 0`),
    foreignKey({
      name: "jobs_property_belongs_to_customer_fk",
      columns: [table.customerId, table.propertyId],
      foreignColumns: [properties.customerId, properties.id],
    }).onDelete("restrict"),
    check(
      "jobs_schedule_order",
      sql`${table.scheduledEnd} IS NULL OR ${table.scheduledStart} IS NULL OR ${table.scheduledEnd} >= ${table.scheduledStart}`,
    ),
    check(
      "jobs_weather_delay_complete",
      sql`(NOT ${table.weatherDelayed} AND ${table.weatherDelayReason} IS NULL AND ${table.weatherDelayedAt} IS NULL) OR (${table.weatherDelayed} AND ${table.weatherDelayReason} IS NOT NULL AND length(btrim(${table.weatherDelayReason})) > 0 AND ${table.weatherDelayedAt} IS NOT NULL)`,
    ),
    index("jobs_customer_id_idx").on(table.customerId),
    index("jobs_property_id_idx").on(table.propertyId),
    index("jobs_service_plan_id_idx").on(table.servicePlanId).where(sql`${table.servicePlanId} IS NOT NULL`),
    index("jobs_service_date_idx").on(table.serviceDate).where(sql`${table.serviceDate} IS NOT NULL`),
    index("jobs_status_idx").on(table.status),
    index("jobs_service_type_idx").on(table.serviceType),
    index("jobs_scheduled_start_idx").on(table.scheduledStart).where(sql`${table.scheduledStart} IS NOT NULL`),
  ],
);

export const jobScheduleHistory = pgTable(
  "job_schedule_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    oldScheduledStart: timestamp("old_scheduled_start", { withTimezone: true }),
    oldScheduledEnd: timestamp("old_scheduled_end", { withTimezone: true }),
    newScheduledStart: timestamp("new_scheduled_start", { withTimezone: true }).notNull(),
    newScheduledEnd: timestamp("new_scheduled_end", { withTimezone: true }).notNull(),
    weatherDelayReason: text("weather_delay_reason").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("job_schedule_history_reason_not_blank", sql`length(btrim(${table.weatherDelayReason})) > 0`),
    check(
      "job_schedule_history_old_schedule_pair",
      sql`(${table.oldScheduledStart} IS NULL AND ${table.oldScheduledEnd} IS NULL) OR (${table.oldScheduledStart} IS NOT NULL AND ${table.oldScheduledEnd} IS NOT NULL AND ${table.oldScheduledEnd} >= ${table.oldScheduledStart})`,
    ),
    check("job_schedule_history_new_schedule_order", sql`${table.newScheduledEnd} >= ${table.newScheduledStart}`),
    index("job_schedule_history_job_changed_idx").on(table.jobId, table.changedAt),
  ],
);

export const estimates = pgTable(
  "estimates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "restrict" }),
    estimateNumber: text("estimate_number").notNull().unique(),
    status: estimateStatusEnum("status").notNull().default("draft"),
    currentVersionId: uuid("current_version_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("estimates_estimate_number_not_blank", sql`length(btrim(${table.estimateNumber})) > 0`),
    index("estimates_job_id_idx").on(table.jobId),
    index("estimates_status_idx").on(table.status),
  ],
);

export const estimateVersions = pgTable(
  "estimate_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    estimateId: uuid("estimate_id").notNull().references(() => estimates.id, { onDelete: "restrict" }),
    versionNumber: integer("version_number").notNull(),
    status: estimateVersionStatusEnum("status").notNull().default("draft"),
    pricingMethod: estimatePricingMethodEnum("pricing_method").notNull().default("fixed_price"),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    scopeSummary: text("scope_summary").notNull(),
    exclusions: text("exclusions"),
    assumptions: text("assumptions"),
    paymentTerms: text("payment_terms"),
    scheduleTerms: text("schedule_terms"),
    expirationDate: date("expiration_date", { mode: "string" }),
    lineItems: jsonb("line_items").$type<EstimateLineItemRecord[]>().notNull().default([]),
    subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull().default(0),
    discountCents: bigint("discount_cents", { mode: "number" }).notNull().default(0),
    taxCents: bigint("tax_cents", { mode: "number" }).notNull().default(0),
    taxRatePercent: numeric("tax_rate_percent", { precision: 7, scale: 4 }).notNull().default("0"),
    totalCents: bigint("total_cents", { mode: "number" }).notNull().default(0),
    depositType: depositTypeEnum("deposit_type").notNull().default("none"),
    depositValue: numeric("deposit_value", { precision: 7, scale: 4 }),
    depositDueCents: bigint("deposit_due_cents", { mode: "number" }).notNull().default(0),
    fixedPriceStatement: text("fixed_price_statement")
      .notNull()
      .default(
        "This is the total price for the scope listed in this estimate. It is not calculated from the number of hours worked. Additional work or a change in scope requires a separately approved change order.",
      ),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedByName: text("accepted_by_name"),
    acceptedByEmail: text("accepted_by_email"),
    acceptanceMethod: text("acceptance_method"),
    acceptanceTermsSnapshot: text("acceptance_terms_snapshot"),
    publicToken: text("public_token"),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declinedByName: text("declined_by_name"),
    declineReason: text("decline_reason"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("estimate_versions_version_positive", sql`${table.versionNumber} > 0`),
    check("estimate_versions_scope_not_blank", sql`length(btrim(${table.scopeSummary})) > 0`),
    check("estimate_versions_line_items_array", sql`jsonb_typeof(${table.lineItems}) = 'array'`),
    check(
      "estimate_versions_amounts_nonnegative",
      sql`${table.subtotalCents} >= 0 AND ${table.discountCents} >= 0 AND ${table.taxCents} >= 0 AND ${table.totalCents} >= 0 AND ${table.depositDueCents} >= 0`,
    ),
    check(
      "estimate_versions_total_consistent",
      sql`${table.totalCents} = ${table.subtotalCents} - ${table.discountCents} + ${table.taxCents}`,
    ),
    check("estimate_versions_tax_rate_valid", sql`${table.taxRatePercent} >= 0 AND ${table.taxRatePercent} <= 100`),
    check("estimate_versions_discount_not_above_subtotal", sql`${table.discountCents} <= ${table.subtotalCents}`),
    check("estimate_versions_deposit_not_above_total", sql`${table.depositDueCents} <= ${table.totalCents}`),
    check(
      "estimate_versions_deposit_value_valid",
      sql`(${table.depositType} = 'none' AND ${table.depositValue} IS NULL AND ${table.depositDueCents} = 0) OR (${table.depositType} = 'fixed' AND ${table.depositValue} IS NOT NULL AND ${table.depositValue} >= 0) OR (${table.depositType} = 'percent' AND ${table.depositValue} IS NOT NULL AND ${table.depositValue} >= 0 AND ${table.depositValue} <= 100)`,
    ),
    check(
      "estimate_versions_acceptance_complete",
      sql`${table.status} <> 'accepted' OR (${table.acceptedAt} IS NOT NULL AND ${table.acceptedByName} IS NOT NULL AND length(btrim(${table.acceptedByName})) > 0 AND ${table.acceptanceTermsSnapshot} IS NOT NULL AND length(btrim(${table.acceptanceTermsSnapshot})) > 0)`,
    ),
    unique("estimate_versions_unique_version").on(table.estimateId, table.versionNumber),
    unique("estimate_versions_estimate_id_id_unique").on(table.estimateId, table.id),
    index("estimate_versions_estimate_id_idx").on(table.estimateId),
    index("estimate_versions_status_idx").on(table.status),
    index("estimate_versions_expiration_date_idx").on(table.expirationDate).where(sql`${table.expirationDate} IS NOT NULL`),
    index("estimate_versions_accepted_at_idx").on(table.acceptedAt).where(sql`${table.acceptedAt} IS NOT NULL`),
    uniqueIndex("estimate_versions_public_token_idx").on(table.publicToken).where(sql`${table.publicToken} IS NOT NULL`),
  ],
);

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    role: text("role"),
    startDate: date("start_date"),
    status: teamMemberStatusEnum("status").notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("team_members_name_not_blank", sql`length(btrim(${table.name})) > 0`),
    index("team_members_status_idx").on(table.status),
    index("team_members_name_idx").on(table.name),
  ],
);

export const teamMemberAvailability = pgTable(
  "team_member_availability",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamMemberId: uuid("team_member_id").notNull().references(() => teamMembers.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(),
    isAvailable: boolean("is_available").notNull().default(true),
    startTime: time("start_time"),
    endTime: time("end_time"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("team_member_availability_day_range", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check(
      "team_member_availability_window_valid",
      sql`(${table.isAvailable} AND ${table.startTime} IS NOT NULL AND ${table.endTime} IS NOT NULL AND ${table.endTime} > ${table.startTime}) OR (NOT ${table.isAvailable} AND ${table.startTime} IS NULL AND ${table.endTime} IS NULL)`,
    ),
    unique("team_member_availability_member_day_unique").on(table.teamMemberId, table.dayOfWeek),
    index("team_member_availability_member_idx").on(table.teamMemberId),
  ],
);

export const jobTeamMembers = pgTable(
  "job_team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    teamMemberId: uuid("team_member_id").notNull().references(() => teamMembers.id, { onDelete: "restrict" }),
    role: text("role"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("job_team_members_job_member_unique").on(table.jobId, table.teamMemberId),
    index("job_team_members_job_id_idx").on(table.jobId),
    index("job_team_members_team_member_id_idx").on(table.teamMemberId),
  ],
);

export const jobTasks = pgTable(
  "job_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    isRequired: boolean("is_required").notNull().default(true),
    status: jobTaskStatusEnum("status").notNull().default("pending"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedByTeamMemberId: uuid("completed_by_team_member_id").references(() => teamMembers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("job_tasks_title_not_blank", sql`length(btrim(${table.title})) > 0`),
    check("job_tasks_sort_order_nonnegative", sql`${table.sortOrder} >= 0`),
    check(
      "job_tasks_completion_consistent",
      sql`(${table.status} = 'completed' AND ${table.completedAt} IS NOT NULL) OR (${table.status} <> 'completed' AND ${table.completedAt} IS NULL AND ${table.completedByTeamMemberId} IS NULL)`,
    ),
    index("job_tasks_job_sort_idx").on(table.jobId, table.sortOrder),
    index("job_tasks_status_idx").on(table.status),
  ],
);

export const jobPhotos = pgTable(
  "job_photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    phase: jobPhotoPhaseEnum("phase").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    imageData: bytea("image_data").notNull(),
    caption: text("caption"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("job_photos_file_name_not_blank", sql`length(btrim(${table.fileName})) > 0`),
    check("job_photos_content_type_allowed", sql`${table.contentType} IN ('image/jpeg', 'image/png', 'image/webp')`),
    check("job_photos_byte_size_valid", sql`${table.byteSize} > 0 AND ${table.byteSize} <= 5242880`),
    check("job_photos_byte_size_matches_data", sql`${table.byteSize} = octet_length(${table.imageData})`),
    check("job_photos_image_data_max_5mb", sql`octet_length(${table.imageData}) <= 5242880`),
    index("job_photos_job_phase_idx").on(table.jobId, table.phase),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().unique().references(() => jobs.id, { onDelete: "restrict" }),
    invoiceNumber: text("invoice_number").notNull().unique(),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    lineItems: jsonb("line_items").$type<InvoiceLineItemRecord[]>().notNull().default([]),
    subtotalCents: bigint("subtotal_cents", { mode: "number" }).notNull(),
    taxCents: bigint("tax_cents", { mode: "number" }).notNull().default(0),
    totalCents: bigint("total_cents", { mode: "number" }).notNull(),
    amountPaidCents: bigint("amount_paid_cents", { mode: "number" }).notNull().default(0),
    notes: text("notes"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("invoices_number_not_blank", sql`length(btrim(${table.invoiceNumber})) > 0`),
    check("invoices_line_items_array", sql`jsonb_typeof(${table.lineItems}) = 'array'`),
    check("invoices_amounts_nonnegative", sql`${table.subtotalCents} >= 0 AND ${table.taxCents} >= 0 AND ${table.totalCents} >= 0 AND ${table.amountPaidCents} >= 0`),
    check("invoices_total_consistent", sql`${table.totalCents} = ${table.subtotalCents} + ${table.taxCents}`),
    check("invoices_paid_not_above_total", sql`${table.amountPaidCents} <= ${table.totalCents}`),
    check(
      "invoices_partial_status_consistent",
      sql`${table.status} <> 'partially_paid' OR (${table.amountPaidCents} > 0 AND ${table.amountPaidCents} < ${table.totalCents})`,
    ),
    check(
      "invoices_payment_status_consistent",
      sql`(${table.status} = 'paid' AND ${table.paidAt} IS NOT NULL AND ${table.amountPaidCents} = ${table.totalCents}) OR (${table.status} <> 'paid' AND ${table.paidAt} IS NULL)`,
    ),
    check(
      "invoices_issuance_status_consistent",
      sql`(${table.status} = 'draft' AND ${table.issuedAt} IS NULL AND ${table.amountPaidCents} = 0) OR (${table.status} IN ('issued', 'partially_paid', 'paid') AND ${table.issuedAt} IS NOT NULL) OR ${table.status} = 'void'`,
    ),
    index("invoices_status_idx").on(table.status),
    index("invoices_job_id_idx").on(table.jobId),
  ],
);

export const invoicePayments = pgTable(
  "invoice_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    method: manualPaymentMethodEnum("method").notNull(),
    reference: text("reference"),
    notes: text("notes"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("invoice_payments_amount_positive", sql`${table.amountCents} > 0`),
    index("invoice_payments_invoice_recorded_idx").on(table.invoiceId, table.recordedAt),
  ],
);

export const changeOrders = pgTable(
  "change_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "restrict" }),
    changeOrderNumber: text("change_order_number").notNull().unique(),
    status: changeOrderStatusEnum("status").notNull().default("draft"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    fixedPriceCents: bigint("fixed_price_cents", { mode: "number" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    publicToken: text("public_token"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedByName: text("accepted_by_name"),
    acceptanceMethod: text("acceptance_method"),
    acceptanceTermsSnapshot: text("acceptance_terms_snapshot"),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declinedByName: text("declined_by_name"),
    declineReason: text("decline_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("change_orders_number_not_blank", sql`length(btrim(${table.changeOrderNumber})) > 0`),
    check("change_orders_title_not_blank", sql`length(btrim(${table.title})) > 0`),
    check("change_orders_description_not_blank", sql`length(btrim(${table.description})) > 0`),
    check("change_orders_fixed_price_nonnegative", sql`${table.fixedPriceCents} >= 0`),
    check(
      "change_orders_acceptance_complete",
      sql`${table.status} <> 'accepted' OR (${table.acceptedAt} IS NOT NULL AND ${table.acceptedByName} IS NOT NULL AND length(btrim(${table.acceptedByName})) > 0 AND ${table.acceptanceMethod} = 'typed_signature' AND ${table.acceptanceTermsSnapshot} IS NOT NULL AND length(btrim(${table.acceptanceTermsSnapshot})) > 0)`,
    ),
    check("change_orders_decline_complete", sql`${table.status} <> 'declined' OR ${table.declinedAt} IS NOT NULL`),
    index("change_orders_job_id_idx").on(table.jobId),
    index("change_orders_status_idx").on(table.status),
    uniqueIndex("change_orders_public_token_idx").on(table.publicToken).where(sql`${table.publicToken} IS NOT NULL`),
  ],
);

export const workdeskTimeEntries = pgTable("workdesk_time_entries", {
  id: uuid("id").primaryKey(),
  jobId: uuid("job_id").notNull().references(() => jobs.id),
  entryDate: date("entry_date").notNull(),
  worker: text("worker").notNull(),
  role: text("role").notNull(),
  start: text("start_time").notNull(),
  end: text("end_time").notNull(),
  breakMinutes: integer("break_minutes").notNull(),
  billableMinutes: integer("billable_minutes").notNull(),
  notes: text("notes").notNull(),
}, (table) => [index("workdesk_time_entries_job_idx").on(table.jobId)]);

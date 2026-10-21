import { randomBytes } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod/v4";
import { requirePrivateAuth } from "../lib/private-auth";
import { sendEstimateApprovalEmail } from "../lib/mailer";
import { createEstimateAttachments } from "../lib/estimate-documents";
import {
  customers,
  db,
  estimateVersions,
  estimates,
  jobTeamMembers,
  jobs,
  properties,
  teamMemberAvailability,
  teamMembers,
} from "@workspace/db";

const router: IRouter = Router();

const FIXED_PRICE_STATEMENT =
  "This is the total price for the scope listed in this estimate. It is not calculated from the number of hours worked. Additional work or a change in scope requires a separately approved change order.";

const lineItemSchema = z.object({
  id: z.string().min(1).max(100),
  category: z.enum(["labor", "materials", "equipment", "disposal", "travel", "other"]),
  description: z.string().trim().min(1).max(300),
  quantity: z.number().positive().max(10_000),
  unit: z.string().trim().min(1).max(40),
  unitPriceCents: z.number().int().nonnegative().max(1_000_000_000),
});

const estimateInputSchema = z.object({
  intent: z.enum(["draft", "send"]).default("draft"),
  pricingMethod: z.literal("fixed_price"),
  customerName: z.string().trim().min(1).max(180),
  customerEmail: z.union([z.string().trim().email().max(254), z.literal("")]).default(""),
  propertyAddress: z.string().trim().min(1).max(500),
  addressLine1: z.string().trim().min(1).max(200).optional(),
  addressLine2: z.string().trim().max(200).default(""),
  city: z.string().trim().max(150).default(""),
  region: z.string().trim().max(100).default(""),
  postalCode: z.string().trim().max(32).default(""),
  accessNotes: z.string().max(5_000).default(""),
  serviceType: z.enum(["lawn_care", "landscaping", "handyman", "construction"]),
  jobTitle: z.string().trim().min(1).max(180),
  scopeSummary: z.string().trim().min(1).max(10_000),
  exclusions: z.string().max(10_000).default(""),
  assumptions: z.string().max(10_000).default(""),
  lineItems: z.array(lineItemSchema).min(1).max(100),
  discountCents: z.number().int().nonnegative().max(100_000_000_000).default(0),
  taxRatePercent: z.number().min(0).max(100).default(0),
  depositType: z.enum(["none", "fixed", "percent"]).default("none"),
  depositValue: z.number().nonnegative().max(1_000_000_000).nullable().default(null),
  paymentTerms: z.string().max(2_000).default(""),
  scheduleTerms: z.string().max(2_000).default(""),
  expirationDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]).default(""),
});

const acceptanceSchema = z.object({
  signatureName: z.string().trim().min(2).max(180),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).default(""),
  agreed: z.literal(true),
});

const declineSchema = z.object({
  name: z.string().trim().max(180).optional().default(""),
  reason: z.string().trim().max(2_000).optional().default(""),
});

const scheduleSchema = z.object({
  scheduledStart: z.string().datetime({ offset: true }),
  scheduledEnd: z.string().datetime({ offset: true }),
  assignedCrew: z.string().trim().max(180).default(""),
  teamMemberIds: z.array(z.string().uuid()).max(20).default([]),
  dispatchNotes: z.string().max(2_000).default(""),
}).refine((value) => new Date(value.scheduledEnd) > new Date(value.scheduledStart), {
  path: ["scheduledEnd"],
  message: "The scheduled end must be after the start.",
});

function businessTimeParts(value: Date) {
  const timeZone = process.env.BUSINESS_TIME_ZONE?.trim() || "America/Chicago";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = weekdays[byType.weekday ?? ""];
  if (weekday === undefined || !byType.hour || !byType.minute) throw new Error("Could not interpret the selected time in the business time zone.");
  return {
    weekday,
    minutes: Number(byType.hour) * 60 + Number(byType.minute),
    dateKey: `${byType.year}-${byType.month}-${byType.day}`,
    timeZone,
  };
}

type EstimateInput = z.infer<typeof estimateInputSchema>;

function sendError(res: Response, status: number, message: string) {
  return res.status(status).json({ error: message });
}

function calculateTotals(input: EstimateInput) {
  const lineItems = input.lineItems.map((item) => ({
    ...item,
    lineTotalCents: Math.round(item.quantity * item.unitPriceCents),
  }));
  const subtotalCents = lineItems.reduce((sum, item) => sum + item.lineTotalCents, 0);
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) {
    throw new Error("Estimate subtotal is outside the supported range or is zero.");
  }
  const discountCents = Math.min(subtotalCents, input.discountCents);
  const taxCents = Math.round(((subtotalCents - discountCents) * input.taxRatePercent) / 100);
  const totalCents = subtotalCents - discountCents + taxCents;
  const depositValue = input.depositType === "none" ? null : input.depositValue ?? 0;
  const depositDueCents =
    input.depositType === "fixed"
      ? Math.min(totalCents, Math.round((depositValue ?? 0) * 100))
      : input.depositType === "percent"
        ? Math.min(totalCents, Math.round((totalCents * Math.min(100, depositValue ?? 0)) / 100))
        : 0;

  return { lineItems, subtotalCents, discountCents, taxCents, totalCents, depositValue, depositDueCents };
}

function newPublicToken() {
  return randomBytes(32).toString("base64url");
}

function makeJobNumber() {
  return `SS-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function makeEstimateNumber() {
  return `EST-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function getApprovalPath(token: string) {
  return `/approval/${encodeURIComponent(token)}`;
}

async function createEstimate(input: EstimateInput, res: Response) {
  const totals = calculateTotals(input);
  const now = new Date();
  const isSending = input.intent === "send";
  const publicToken = isSending ? newPublicToken() : null;

  const result = await db.transaction(async (tx) => {
    let customerId: string | undefined;
    if (input.customerEmail) {
      const [existing] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(sql`lower(${customers.email}) = ${input.customerEmail.toLowerCase()}`)
        .limit(1);
      customerId = existing?.id;
    }

    if (customerId) {
      await tx.update(customers)
        .set({ name: input.customerName, email: input.customerEmail || null })
        .where(eq(customers.id, customerId));
    } else {
      const [customer] = await tx.insert(customers).values({
        name: input.customerName,
        email: input.customerEmail || null,
      }).returning({ id: customers.id });
      customerId = customer.id;
    }

    const addressLine1 = input.addressLine1 || input.propertyAddress;
    const [existingProperty] = await tx.select({ id: properties.id }).from(properties).where(and(
      eq(properties.customerId, customerId!),
      sql`lower(btrim(${properties.addressLine1})) = ${addressLine1.toLowerCase()}`,
      sql`lower(coalesce(${properties.addressLine2}, '')) = ${input.addressLine2.toLowerCase()}`,
      sql`lower(coalesce(${properties.city}, '')) = ${input.city.toLowerCase()}`,
      sql`lower(coalesce(${properties.region}, '')) = ${input.region.toLowerCase()}`,
      sql`lower(coalesce(${properties.postalCode}, '')) = ${input.postalCode.toLowerCase()}`,
    )).limit(1);
    let propertyId = existingProperty?.id;
    if (propertyId) {
      if (input.accessNotes) {
        await tx.update(properties).set({ accessNotes: input.accessNotes }).where(eq(properties.id, propertyId));
      }
    } else {
      const [property] = await tx.insert(properties).values({
        customerId,
        label: "Service property",
        addressLine1,
        addressLine2: input.addressLine2 || null,
        city: input.city || null,
        region: input.region || null,
        postalCode: input.postalCode || null,
        accessNotes: input.accessNotes || null,
        countryCode: "US",
      }).returning({ id: properties.id });
      propertyId = property.id;
    }

    const [job] = await tx.insert(jobs).values({
      customerId,
      propertyId,
      jobNumber: makeJobNumber(),
      serviceType: input.serviceType,
      title: input.jobTitle,
      description: input.scopeSummary,
      status: isSending ? "awaiting_approval" : "estimate_draft",
    }).returning({ id: jobs.id, jobNumber: jobs.jobNumber });

    const [estimate] = await tx.insert(estimates).values({
      jobId: job.id,
      estimateNumber: makeEstimateNumber(),
      status: isSending ? "sent" : "draft",
    }).returning({ id: estimates.id, estimateNumber: estimates.estimateNumber });

    const [version] = await tx.insert(estimateVersions).values({
      estimateId: estimate.id,
      versionNumber: 1,
      status: isSending ? "sent" : "draft",
      pricingMethod: "fixed_price",
      currency: "USD",
      scopeSummary: input.scopeSummary,
      exclusions: input.exclusions || null,
      assumptions: input.assumptions || null,
      paymentTerms: input.paymentTerms || null,
      scheduleTerms: input.scheduleTerms || null,
      expirationDate: input.expirationDate || null,
      lineItems: totals.lineItems,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      taxRatePercent: input.taxRatePercent.toFixed(4),
      totalCents: totals.totalCents,
      depositType: input.depositType,
      depositValue: totals.depositValue === null ? null : totals.depositValue.toFixed(4),
      depositDueCents: totals.depositDueCents,
      fixedPriceStatement: FIXED_PRICE_STATEMENT,
      sentAt: isSending ? now : null,
      publicToken,
    }).returning({ id: estimateVersions.id });

    await tx.update(estimates).set({ currentVersionId: version.id }).where(eq(estimates.id, estimate.id));
    return {
      estimateId: estimate.id,
      versionId: version.id,
      jobId: job.id,
      estimateNumber: estimate.estimateNumber,
      jobNumber: job.jobNumber,
      status: isSending ? "sent" : "draft",
      totalCents: totals.totalCents,
      approvalPath: publicToken ? getApprovalPath(publicToken) : null,
    };
  });

  return res.status(201).json(result);
}

async function updateDraftEstimate(estimateId: string, input: EstimateInput, res: Response) {
  const totals = calculateTotals(input);
  const [existing] = await db.select().from(estimates).where(eq(estimates.id, estimateId)).limit(1);
  if (!existing) return sendError(res, 404, "Estimate not found.");
  if (!existing.currentVersionId) return sendError(res, 409, "Estimate has no editable draft version.");

  const [version] = await db.select().from(estimateVersions)
    .where(and(eq(estimateVersions.id, existing.currentVersionId), eq(estimateVersions.estimateId, existing.id)))
    .limit(1);
  if (!version || version.status !== "draft") {
    return sendError(res, 409, "This estimate version has been sent and cannot be edited. Create a new version instead.");
  }

  const now = new Date();
  const isSending = input.intent === "send";
  const publicToken = isSending ? newPublicToken() : null;
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${estimateId} FOR UPDATE`);
    const [lockedEstimate] = await tx.select({ id: estimates.id, currentVersionId: estimates.currentVersionId })
      .from(estimates).where(eq(estimates.id, estimateId)).limit(1);
    if (!lockedEstimate || lockedEstimate.currentVersionId !== version.id) throw new Error("ESTIMATE_VERSION_CHANGED");
    await tx.execute(sql`SELECT ${estimateVersions.id} FROM ${estimateVersions} WHERE ${estimateVersions.id} = ${version.id} FOR UPDATE`);
    const [lockedVersion] = await tx.select({ status: estimateVersions.status }).from(estimateVersions)
      .where(eq(estimateVersions.id, version.id)).limit(1);
    if (!lockedVersion || lockedVersion.status !== "draft") throw new Error("ESTIMATE_VERSION_CHANGED");

    const [job] = await tx.select({ id: jobs.id, customerId: jobs.customerId, propertyId: jobs.propertyId, jobNumber: jobs.jobNumber })
      .from(jobs).where(eq(jobs.id, existing.jobId)).limit(1);
    if (!job) throw new Error("The estimate's job record could not be found.");

    await tx.update(customers).set({
      name: input.customerName,
      email: input.customerEmail || null,
    }).where(eq(customers.id, job.customerId));

    const addressLine1 = input.addressLine1 || input.propertyAddress;
    const [matchingProperty] = await tx.select({ id: properties.id }).from(properties).where(and(
      eq(properties.customerId, job.customerId),
      sql`lower(btrim(${properties.addressLine1})) = ${addressLine1.toLowerCase()}`,
      sql`lower(coalesce(${properties.addressLine2}, '')) = ${input.addressLine2.toLowerCase()}`,
      sql`lower(coalesce(${properties.city}, '')) = ${input.city.toLowerCase()}`,
      sql`lower(coalesce(${properties.region}, '')) = ${input.region.toLowerCase()}`,
      sql`lower(coalesce(${properties.postalCode}, '')) = ${input.postalCode.toLowerCase()}`,
    )).limit(1);
    let propertyId = matchingProperty?.id;
    if (propertyId) {
      if (input.accessNotes) {
        await tx.update(properties).set({ accessNotes: input.accessNotes }).where(eq(properties.id, propertyId));
      }
    } else {
      const [property] = await tx.insert(properties).values({
        customerId: job.customerId,
        label: "Service property",
        addressLine1,
        addressLine2: input.addressLine2 || null,
        city: input.city || null,
        region: input.region || null,
        postalCode: input.postalCode || null,
        accessNotes: input.accessNotes || null,
        countryCode: "US",
      }).returning({ id: properties.id });
      propertyId = property.id;
    }

    await tx.update(jobs).set({
      propertyId,
      serviceType: input.serviceType,
      title: input.jobTitle,
      description: input.scopeSummary,
      status: isSending ? "awaiting_approval" : "estimate_draft",
    }).where(eq(jobs.id, job.id));

    const [updatedVersion] = await tx.update(estimateVersions).set({
      status: isSending ? "sent" : "draft",
      pricingMethod: "fixed_price",
      scopeSummary: input.scopeSummary,
      exclusions: input.exclusions || null,
      assumptions: input.assumptions || null,
      paymentTerms: input.paymentTerms || null,
      scheduleTerms: input.scheduleTerms || null,
      expirationDate: input.expirationDate || null,
      lineItems: totals.lineItems,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      taxRatePercent: input.taxRatePercent.toFixed(4),
      totalCents: totals.totalCents,
      depositType: input.depositType,
      depositValue: totals.depositValue === null ? null : totals.depositValue.toFixed(4),
      depositDueCents: totals.depositDueCents,
      fixedPriceStatement: FIXED_PRICE_STATEMENT,
      sentAt: isSending ? now : null,
      publicToken,
    }).where(and(eq(estimateVersions.id, version.id), eq(estimateVersions.status, "draft")))
      .returning({ id: estimateVersions.id });
    if (!updatedVersion) throw new Error("ESTIMATE_VERSION_CHANGED");
    await tx.update(estimates).set({ status: isSending ? "sent" : "draft" }).where(eq(estimates.id, existing.id));

    return {
      estimateId: existing.id,
      versionId: version.id,
      jobId: existing.jobId,
      jobNumber: job.jobNumber,
      estimateNumber: existing.estimateNumber,
      status: isSending ? "sent" : "draft",
      totalCents: totals.totalCents,
      approvalPath: publicToken ? getApprovalPath(publicToken) : null,
    };
  });

  return res.json(result);
}

router.get("/estimates", requirePrivateAuth, async (req: Request, res: Response) => {
  try {
    const rows = await db.select({
      estimateId: estimates.id,
      estimateNumber: estimates.estimateNumber,
      estimateStatus: estimates.status,
      versionId: estimateVersions.id,
      versionNumber: estimateVersions.versionNumber,
      versionStatus: estimateVersions.status,
      jobId: jobs.id,
      jobNumber: jobs.jobNumber,
      jobTitle: jobs.title,
      customerName: customers.name,
      customerEmail: customers.email,
      totalCents: estimateVersions.totalCents,
      currency: estimateVersions.currency,
      sentAt: estimateVersions.sentAt,
      acceptedAt: estimateVersions.acceptedAt,
      updatedAt: estimates.updatedAt,
    }).from(estimates)
      .innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
      .innerJoin(jobs, eq(jobs.id, estimates.jobId))
      .innerJoin(customers, eq(customers.id, jobs.customerId))
      .orderBy(sql`${estimates.updatedAt} DESC`);
    return res.json({ estimates: rows });
  } catch (error) {
    req.log?.error({ error }, "Failed to load estimate list");
    return sendError(res, 500, "Could not load estimates.");
  }
});

router.get("/estimates/:estimateId", requirePrivateAuth, async (req: Request, res: Response) => {
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");
  try {
    const [row] = await db.select({
      estimateId: estimates.id, estimateNumber: estimates.estimateNumber, estimateStatus: estimates.status,
      versionId: estimateVersions.id, versionNumber: estimateVersions.versionNumber, versionStatus: estimateVersions.status,
      jobId: jobs.id, jobNumber: jobs.jobNumber, jobTitle: jobs.title, serviceType: jobs.serviceType,
      customerName: customers.name, customerEmail: customers.email,
      addressLine1: properties.addressLine1, addressLine2: properties.addressLine2, city: properties.city,
      region: properties.region, postalCode: properties.postalCode, accessNotes: properties.accessNotes,
      scopeSummary: estimateVersions.scopeSummary, exclusions: estimateVersions.exclusions, assumptions: estimateVersions.assumptions,
      lineItems: estimateVersions.lineItems, subtotalCents: estimateVersions.subtotalCents,
      discountCents: estimateVersions.discountCents, taxCents: estimateVersions.taxCents,
      taxRatePercent: estimateVersions.taxRatePercent,
      totalCents: estimateVersions.totalCents, depositType: estimateVersions.depositType,
      depositValue: estimateVersions.depositValue, depositDueCents: estimateVersions.depositDueCents,
      paymentTerms: estimateVersions.paymentTerms, scheduleTerms: estimateVersions.scheduleTerms,
      expirationDate: estimateVersions.expirationDate,
    }).from(estimates)
      .innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
      .innerJoin(jobs, eq(jobs.id, estimates.jobId))
      .innerJoin(customers, eq(customers.id, jobs.customerId))
      .innerJoin(properties, eq(properties.id, jobs.propertyId))
      .where(eq(estimates.id, estimateId)).limit(1);
    if (!row) return sendError(res, 404, "Estimate not found.");
    const taxRatePercent = Number(row.taxRatePercent);
    const propertyAddress = [row.addressLine1, row.addressLine2, row.city, [row.region, row.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    return res.json({
      estimateId: row.estimateId, estimateNumber: row.estimateNumber, estimateStatus: row.estimateStatus,
      versionId: row.versionId, versionNumber: row.versionNumber, versionStatus: row.versionStatus,
      jobId: row.jobId, jobNumber: row.jobNumber,
      draft: {
        pricingMethod: "fixed_price", customerName: row.customerName, customerEmail: row.customerEmail ?? "",
        propertyAddress, addressLine1: row.addressLine1, addressLine2: row.addressLine2 ?? "", city: row.city ?? "",
        region: row.region ?? "", postalCode: row.postalCode ?? "", accessNotes: row.accessNotes ?? "",
        serviceType: row.serviceType, jobTitle: row.jobTitle, scopeSummary: row.scopeSummary,
        exclusions: row.exclusions ?? "", assumptions: row.assumptions ?? "", lineItems: row.lineItems,
        subtotalCents: row.subtotalCents, discountCents: row.discountCents,
        taxRatePercent, taxCents: row.taxCents, totalCents: row.totalCents,
        depositType: row.depositType, depositValue: row.depositValue === null ? null : Number(row.depositValue),
        depositDueCents: row.depositDueCents, paymentTerms: row.paymentTerms ?? "",
        scheduleTerms: row.scheduleTerms ?? "", expirationDate: row.expirationDate ?? "",
        fixedPriceStatement: FIXED_PRICE_STATEMENT,
      },
    });
  } catch (error) {
    req.log?.error({ error }, "Failed to load saved estimate");
    return sendError(res, 500, "Could not load this estimate.");
  }
});

router.get("/estimates/:estimateId/versions", requirePrivateAuth, async (req: Request, res: Response) => {
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");
  try {
    const [estimate] = await db.select({ id: estimates.id }).from(estimates).where(eq(estimates.id, estimateId)).limit(1);
    if (!estimate) return sendError(res, 404, "Estimate not found.");
    const versions = await db.select({
      id: estimateVersions.id,
      versionNumber: estimateVersions.versionNumber,
      status: estimateVersions.status,
      totalCents: estimateVersions.totalCents,
      currency: estimateVersions.currency,
      sentAt: estimateVersions.sentAt,
      acceptedAt: estimateVersions.acceptedAt,
      acceptedByName: estimateVersions.acceptedByName,
      declinedAt: estimateVersions.declinedAt,
      declinedByName: estimateVersions.declinedByName,
      declineReason: estimateVersions.declineReason,
      createdAt: estimateVersions.createdAt,
      expirationDate: estimateVersions.expirationDate,
    }).from(estimateVersions).where(eq(estimateVersions.estimateId, estimateId))
      .orderBy(sql`${estimateVersions.versionNumber} DESC`);
    return res.json({ versions });
  } catch (error) {
    req.log?.error({ error }, "Failed to load estimate versions");
    return sendError(res, 500, "Could not load estimate history.");
  }
});

router.post("/estimates", requirePrivateAuth, async (req: Request, res: Response) => {
  const parsed = estimateInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid estimate data.", details: parsed.error.flatten() });
  if (parsed.data.intent !== "draft") return sendError(res, 400, "Save the estimate as a draft before using the email action.");
  try {
    return await createEstimate(parsed.data, res);
  } catch (error) {
    req.log?.error({ error }, "Failed to create estimate");
    return sendError(res, 500, error instanceof Error ? error.message : "Could not save estimate.");
  }
});

router.put("/estimates/:estimateId", requirePrivateAuth, async (req: Request, res: Response) => {
  const parsed = estimateInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid estimate data.", details: parsed.error.flatten() });
  if (parsed.data.intent !== "draft") return sendError(res, 400, "Save the estimate as a draft before using the email action.");
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");
  try {
    return await updateDraftEstimate(estimateId, parsed.data, res);
  } catch (error) {
    if (error instanceof Error && error.message === "ESTIMATE_VERSION_CHANGED") {
      return sendError(res, 409, "This estimate changed in another session. Reload it before editing or sending.");
    }
    req.log?.error({ error }, "Failed to update estimate draft");
    return sendError(res, 500, error instanceof Error ? error.message : "Could not update estimate.");
  }
});

router.post("/estimates/:estimateId/revise", requirePrivateAuth, async (req: Request, res: Response) => {
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");
  const parsed = estimateInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid estimate data.", details: parsed.error.flatten() });
  if (parsed.data.intent !== "draft") return sendError(res, 400, "A revision must be saved as a draft before email delivery.");
  try {
    const input = parsed.data;
    const totals = calculateTotals(input);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${estimateId} FOR UPDATE`);
      const [existing] = await tx.select({
        estimateId: estimates.id, estimateNumber: estimates.estimateNumber, jobId: estimates.jobId,
        versionId: estimateVersions.id, versionNumber: estimateVersions.versionNumber, versionStatus: estimateVersions.status,
      }).from(estimates).innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
        .where(eq(estimates.id, estimateId)).limit(1);
      if (!existing) throw new Error("ESTIMATE_NOT_FOUND");
      if (existing.versionStatus === "draft") throw new Error("USE_DRAFT_UPDATE");
      if (existing.versionStatus === "accepted") throw new Error("USE_CHANGE_ORDER");

      const [job] = await tx.select({ id: jobs.id, customerId: jobs.customerId, jobNumber: jobs.jobNumber })
        .from(jobs).where(eq(jobs.id, existing.jobId)).limit(1);
      if (!job) throw new Error("JOB_NOT_FOUND");
      await tx.update(customers).set({ name: input.customerName, email: input.customerEmail || null }).where(eq(customers.id, job.customerId));

      const addressLine1 = input.addressLine1 || input.propertyAddress;
      const [matchingProperty] = await tx.select({ id: properties.id }).from(properties).where(and(
        eq(properties.customerId, job.customerId),
        sql`lower(btrim(${properties.addressLine1})) = ${addressLine1.toLowerCase()}`,
        sql`lower(coalesce(${properties.addressLine2}, '')) = ${input.addressLine2.toLowerCase()}`,
        sql`lower(coalesce(${properties.city}, '')) = ${input.city.toLowerCase()}`,
        sql`lower(coalesce(${properties.region}, '')) = ${input.region.toLowerCase()}`,
        sql`lower(coalesce(${properties.postalCode}, '')) = ${input.postalCode.toLowerCase()}`,
      )).limit(1);
      let propertyId = matchingProperty?.id;
      if (propertyId) {
        if (input.accessNotes) await tx.update(properties).set({ accessNotes: input.accessNotes }).where(eq(properties.id, propertyId));
      } else {
        const [property] = await tx.insert(properties).values({
          customerId: job.customerId, label: "Service property", addressLine1,
          addressLine2: input.addressLine2 || null, city: input.city || null, region: input.region || null,
          postalCode: input.postalCode || null, accessNotes: input.accessNotes || null, countryCode: "US",
        }).returning({ id: properties.id });
        propertyId = property.id;
      }

      if (existing.versionStatus === "sent" || existing.versionStatus === "viewed") {
        await tx.update(estimateVersions).set({ status: "superseded" }).where(eq(estimateVersions.id, existing.versionId));
      }
      const versionNumber = existing.versionNumber + 1;
      const [version] = await tx.insert(estimateVersions).values({
        estimateId, versionNumber, status: "draft", pricingMethod: "fixed_price", currency: "USD",
        scopeSummary: input.scopeSummary, exclusions: input.exclusions || null, assumptions: input.assumptions || null,
        paymentTerms: input.paymentTerms || null, scheduleTerms: input.scheduleTerms || null,
        expirationDate: input.expirationDate || null, lineItems: totals.lineItems,
        subtotalCents: totals.subtotalCents, discountCents: totals.discountCents, taxCents: totals.taxCents,
        taxRatePercent: input.taxRatePercent.toFixed(4),
        totalCents: totals.totalCents, depositType: input.depositType,
        depositValue: totals.depositValue === null ? null : totals.depositValue.toFixed(4),
        depositDueCents: totals.depositDueCents, fixedPriceStatement: FIXED_PRICE_STATEMENT,
      }).returning({ id: estimateVersions.id });
      await tx.update(jobs).set({
        propertyId, serviceType: input.serviceType, title: input.jobTitle, description: input.scopeSummary, status: "estimate_draft",
      }).where(eq(jobs.id, job.id));
      await tx.update(estimates).set({ currentVersionId: version.id, status: "draft" }).where(eq(estimates.id, estimateId));
      return { estimateId, estimateNumber: existing.estimateNumber, versionId: version.id, versionNumber, jobId: job.id, jobNumber: job.jobNumber, status: "draft" as const, totalCents: totals.totalCents, approvalPath: null };
    });
    return res.status(201).json(result);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ESTIMATE_NOT_FOUND") return sendError(res, 404, "Estimate not found.");
      if (error.message === "USE_DRAFT_UPDATE") return sendError(res, 409, "This estimate is still a draft; edit the existing draft instead.");
      if (error.message === "USE_CHANGE_ORDER") return sendError(res, 409, "An accepted estimate is locked. Use a fixed-price change order for additional work.");
      if (error.message === "JOB_NOT_FOUND") return sendError(res, 404, "The estimate's job could not be found.");
    }
    req.log?.error({ error }, "Failed to create estimate revision");
    return sendError(res, 500, "Could not create estimate revision.");
  }
});

router.post("/estimates/:estimateId/send", requirePrivateAuth, async (req: Request, res: Response) => {
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");

  try {
    const [row] = await db.select({
      estimateId: estimates.id,
      estimateNumber: estimates.estimateNumber,
      versionId: estimateVersions.id,
      versionStatus: estimateVersions.status,
      versionNumber: estimateVersions.versionNumber,
      publicToken: estimateVersions.publicToken,
      sentAt: estimateVersions.sentAt,
      totalCents: estimateVersions.totalCents,
      currency: estimateVersions.currency,
      scopeSummary: estimateVersions.scopeSummary,
      fixedPriceStatement: estimateVersions.fixedPriceStatement,
      jobId: jobs.id,
      jobNumber: jobs.jobNumber,
      jobTitle: jobs.title,
      customerName: customers.name,
      customerEmail: customers.email,
    }).from(estimates)
      .innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
      .innerJoin(jobs, eq(jobs.id, estimates.jobId))
      .innerJoin(customers, eq(customers.id, jobs.customerId))
      .where(eq(estimates.id, estimateId))
      .limit(1);

    if (!row) return sendError(res, 404, "Estimate not found.");
    if (!["draft", "sent", "viewed"].includes(row.versionStatus)) return sendError(res, 409, "This estimate version is no longer open for email delivery.");
    if (!row.customerEmail) return sendError(res, 400, "Add a customer email address before sending this estimate.");

    const delivery = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${estimateId} FOR UPDATE`);
      const [head] = await tx.select({ versionId: estimates.currentVersionId }).from(estimates)
        .where(eq(estimates.id, estimateId)).limit(1);
      if (!head?.versionId) return { error: "Estimate not found.", status: 404 as const };
      await tx.execute(sql`SELECT ${estimateVersions.id} FROM ${estimateVersions} WHERE ${estimateVersions.id} = ${head.versionId} FOR UPDATE`);

      const [current] = await tx.select({
        estimateId: estimates.id,
        estimateNumber: estimates.estimateNumber,
        versionId: estimateVersions.id,
        versionStatus: estimateVersions.status,
        publicToken: estimateVersions.publicToken,
        sentAt: estimateVersions.sentAt,
        totalCents: estimateVersions.totalCents,
        currency: estimateVersions.currency,
        scopeSummary: estimateVersions.scopeSummary,
        fixedPriceStatement: estimateVersions.fixedPriceStatement,
        lineItems: estimateVersions.lineItems,
        subtotalCents: estimateVersions.subtotalCents,
        discountCents: estimateVersions.discountCents,
        taxCents: estimateVersions.taxCents,
        depositDueCents: estimateVersions.depositDueCents,
        exclusions: estimateVersions.exclusions,
        paymentTerms: estimateVersions.paymentTerms,
        scheduleTerms: estimateVersions.scheduleTerms,
        jobId: jobs.id,
        jobNumber: jobs.jobNumber,
        jobTitle: jobs.title,
        customerName: customers.name,
        customerEmail: customers.email,
        propertyAddressLine1: properties.addressLine1,
        propertyAddressLine2: properties.addressLine2,
        propertyCity: properties.city,
        propertyRegion: properties.region,
        propertyPostalCode: properties.postalCode,
      }).from(estimates)
        .innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
        .innerJoin(jobs, eq(jobs.id, estimates.jobId))
        .innerJoin(customers, eq(customers.id, jobs.customerId))
        .innerJoin(properties, and(eq(properties.id, jobs.propertyId), eq(properties.customerId, customers.id)))
        .where(eq(estimates.id, estimateId)).limit(1);
      if (!current) return { error: "Estimate not found.", status: 404 as const };
      if (!["draft", "sent", "viewed"].includes(current.versionStatus)) {
        return { error: "This estimate version is no longer open for email delivery.", status: 409 as const };
      }
      if (!current.customerEmail) return { error: "Add a customer email address before sending this estimate.", status: 400 as const };

      const propertyAddress = [current.propertyAddressLine1, current.propertyAddressLine2, current.propertyCity, current.propertyRegion, current.propertyPostalCode].filter(Boolean).join(", ");
      const attachments = await createEstimateAttachments({
        companyName: "Solo Stone Services",
        estimateNumber: current.estimateNumber,
        customerName: current.customerName,
        customerEmail: current.customerEmail,
        propertyAddress,
        jobTitle: current.jobTitle,
        scopeSummary: current.scopeSummary,
        lineItems: current.lineItems,
        subtotalCents: Number(current.subtotalCents),
        discountCents: Number(current.discountCents),
        taxCents: Number(current.taxCents),
        totalCents: Number(current.totalCents),
        depositDueCents: Number(current.depositDueCents),
        fixedPriceStatement: current.fixedPriceStatement,
        exclusions: current.exclusions,
        paymentTerms: current.paymentTerms,
        scheduleTerms: current.scheduleTerms,
      });
      const emailResult = await sendEstimateApprovalEmail({
        to: current.customerEmail,
        customerName: current.customerName,
        estimateNumber: current.estimateNumber,
        jobTitle: current.jobTitle,
        totalCents: Number(current.totalCents),
        currency: current.currency.trim(),
        scopeSummary: current.scopeSummary,
        fixedPriceStatement: current.fixedPriceStatement,
        attachments,
      });

      if (emailResult.rejected?.some((email) => email.toLowerCase() === current.customerEmail!.toLowerCase())
        || (emailResult.accepted && !emailResult.accepted.some((email) => email.toLowerCase() === current.customerEmail!.toLowerCase()))) {
        return { error: "The email provider did not accept the customer's address. Check the address and try again.", status: 502 as const };
      }

      const sentAt = new Date();
      if (current.versionStatus === "draft") {
        const [updated] = await tx.update(estimateVersions).set({ status: "sent", sentAt })
          .where(and(eq(estimateVersions.id, current.versionId), eq(estimateVersions.status, "draft")))
          .returning({ id: estimateVersions.id });
        if (!updated) throw new Error("ESTIMATE_SEND_STATE_CHANGED");
        await tx.update(estimates).set({ status: "sent" }).where(eq(estimates.id, current.estimateId));
        await tx.update(jobs).set({ status: "awaiting_approval" }).where(eq(jobs.id, current.jobId));
      }

      return {
        estimateId: current.estimateId,
        estimateNumber: current.estimateNumber,
        jobNumber: current.jobNumber,
        status: "sent" as const,
        sentTo: emailResult.to,
        sentAt: (current.versionStatus === "draft" ? sentAt : current.sentAt ?? sentAt).toISOString(),
        messageId: emailResult.messageId ?? null,
      };
    });

    if (typeof delivery.error === "string") return sendError(res, typeof delivery.status === "number" ? delivery.status : 502, delivery.error);
    return res.json(delivery);
  } catch (error) {
    req.log?.error({ error }, "Failed to email estimate approval request");
    const message = error instanceof Error ? error.message : "Could not send the estimate email.";
    const status = error instanceof Error && error.name === "MailerConfigurationError" ? 503
      : error instanceof Error && error.message === "ESTIMATE_SEND_STATE_CHANGED" ? 409
        : 502;
    return sendError(res, status, message);
  }
});

router.post("/estimates/:estimateId/revoke", requirePrivateAuth, async (req: Request, res: Response) => {
  const estimateId = Array.isArray(req.params.estimateId) ? req.params.estimateId[0] : req.params.estimateId;
  if (!estimateId) return sendError(res, 400, "An estimate ID is required.");
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${estimateId} FOR UPDATE`);
      const [estimate] = await tx.select({ estimateId: estimates.id, jobId: estimates.jobId, versionId: estimateVersions.id, status: estimateVersions.status })
        .from(estimates).innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
        .where(eq(estimates.id, estimateId)).limit(1);
      if (!estimate) throw new Error("ESTIMATE_NOT_FOUND");
      if (estimate.status !== "sent" && estimate.status !== "viewed") throw new Error("ESTIMATE_NOT_OPEN");
      const [version] = await tx.update(estimateVersions).set({ status: "revoked" })
        .where(and(eq(estimateVersions.id, estimate.versionId), inArray(estimateVersions.status, ["sent", "viewed"]))).returning({ id: estimateVersions.id });
      if (!version) throw new Error("ESTIMATE_NOT_OPEN");
      await tx.update(estimates).set({ status: "revoked" }).where(eq(estimates.id, estimate.estimateId));
      await tx.update(jobs).set({ status: "estimate_draft" }).where(eq(jobs.id, estimate.jobId));
      return { revoked: true, estimateId: estimate.estimateId };
    });
    return res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "ESTIMATE_NOT_FOUND") return sendError(res, 404, "Estimate not found.");
    if (error instanceof Error && error.message === "ESTIMATE_NOT_OPEN") return sendError(res, 409, "Only an estimate awaiting customer approval can be revoked.");
    req.log?.error({ error }, "Failed to revoke estimate approval");
    return sendError(res, 500, "Could not revoke this estimate.");
  }
});

router.get("/estimates/public/:token", async (req: Request, res: Response) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
  if (!token) return sendError(res, 400, "An estimate approval token is required.");
  try {
    const [row] = await db.select({
      estimateId: estimates.id,
      estimateNumber: estimates.estimateNumber,
      estimateStatus: estimates.status,
      versionId: estimateVersions.id,
      versionNumber: estimateVersions.versionNumber,
      versionStatus: estimateVersions.status,
      pricingMethod: estimateVersions.pricingMethod,
      serviceType: jobs.serviceType,
      jobTitle: jobs.title,
      jobNumber: jobs.jobNumber,
      customerName: customers.name,
      propertyAddress: sql<string>`concat_ws(', ', ${properties.addressLine1}, nullif(${properties.addressLine2}, ''), nullif(${properties.city}, ''), nullif(concat_ws(' ', ${properties.region}, ${properties.postalCode}), ''))`,
      scopeSummary: estimateVersions.scopeSummary,
      exclusions: estimateVersions.exclusions,
      assumptions: estimateVersions.assumptions,
      lineItems: estimateVersions.lineItems,
      currency: estimateVersions.currency,
      subtotalCents: estimateVersions.subtotalCents,
      discountCents: estimateVersions.discountCents,
      taxCents: estimateVersions.taxCents,
      totalCents: estimateVersions.totalCents,
      depositDueCents: estimateVersions.depositDueCents,
      paymentTerms: estimateVersions.paymentTerms,
      scheduleTerms: estimateVersions.scheduleTerms,
      fixedPriceStatement: estimateVersions.fixedPriceStatement,
      expirationDate: estimateVersions.expirationDate,
      sentAt: estimateVersions.sentAt,
      acceptedAt: estimateVersions.acceptedAt,
      acceptedByName: estimateVersions.acceptedByName,
      declinedAt: estimateVersions.declinedAt,
      declinedByName: estimateVersions.declinedByName,
      declineReason: estimateVersions.declineReason,
    }).from(estimateVersions)
      .innerJoin(estimates, eq(estimates.id, estimateVersions.estimateId))
      .innerJoin(jobs, eq(jobs.id, estimates.jobId))
      .innerJoin(customers, eq(customers.id, jobs.customerId))
      .innerJoin(properties, eq(properties.id, jobs.propertyId))
      .where(eq(estimateVersions.publicToken, token))
      .limit(1);

    if (!row) return sendError(res, 404, "This estimate link is invalid or no longer available.");
    const currentState = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${row.estimateId} FOR UPDATE`);
      await tx.execute(sql`SELECT ${estimateVersions.id} FROM ${estimateVersions} WHERE ${estimateVersions.id} = ${row.versionId} FOR UPDATE`);
      const [latest] = await tx.select({ status: estimateVersions.status, expirationDate: estimateVersions.expirationDate })
        .from(estimateVersions).where(eq(estimateVersions.id, row.versionId)).limit(1);
      if (!latest) return null;

      if (["sent", "viewed"].includes(latest.status)) {
        const expired = latest.expirationDate && latest.expirationDate < new Date().toISOString().slice(0, 10);
        if (expired) {
          const [updated] = await tx.update(estimateVersions).set({ status: "expired" })
            .where(and(eq(estimateVersions.id, row.versionId), inArray(estimateVersions.status, ["sent", "viewed"])))
            .returning({ id: estimateVersions.id });
          if (updated) await tx.update(estimates).set({ status: "expired" })
            .where(and(eq(estimates.id, row.estimateId), inArray(estimates.status, ["sent", "viewed"])));
        } else if (latest.status === "sent") {
          const [updated] = await tx.update(estimateVersions).set({ status: "viewed", viewedAt: new Date() })
            .where(and(eq(estimateVersions.id, row.versionId), eq(estimateVersions.status, "sent")))
            .returning({ id: estimateVersions.id });
          if (updated) await tx.update(estimates).set({ status: "viewed" })
            .where(and(eq(estimates.id, row.estimateId), inArray(estimates.status, ["sent", "viewed"])));
        }
      }

      const [parent] = await tx.select({ status: estimates.status }).from(estimates)
        .where(eq(estimates.id, row.estimateId)).limit(1);
      const [finalVersion] = await tx.select({ status: estimateVersions.status }).from(estimateVersions)
        .where(eq(estimateVersions.id, row.versionId)).limit(1);
      return finalVersion && parent ? { versionStatus: finalVersion.status, estimateStatus: parent.status } : null;
    });
    if (!currentState || ["draft", "revoked", "superseded"].includes(currentState.versionStatus)) {
      return sendError(res, 404, "This estimate link is invalid or no longer available.");
    }
    row.versionStatus = currentState.versionStatus;
    row.estimateStatus = currentState.estimateStatus;

    return res.json(row);
  } catch (error) {
    req.log?.error({ error }, "Failed to load customer estimate approval view");
    return sendError(res, 500, "Could not load this estimate.");
  }
});

router.post("/estimates/public/:token/accept", async (req: Request, res: Response) => {
  const parsed = acceptanceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your name and confirm acceptance of the estimate." });
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
  if (!token) return sendError(res, 400, "An estimate approval token is required.");

  try {
    const result = await db.transaction(async (tx) => {
      const [head] = await tx.select({ estimateId: estimateVersions.estimateId }).from(estimateVersions)
        .where(eq(estimateVersions.publicToken, token)).limit(1);
      if (!head) return { error: "Estimate not found.", status: 404 as const };
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${head.estimateId} FOR UPDATE`);
      await tx.execute(sql`SELECT ${estimateVersions.id} FROM ${estimateVersions} WHERE ${estimateVersions.publicToken} = ${token} FOR UPDATE`);
      const [version] = await tx.select().from(estimateVersions)
        .where(eq(estimateVersions.publicToken, token)).limit(1);
      if (!version) return { error: "Estimate not found.", status: 404 as const };
      if (version.status === "accepted") return { error: "This estimate has already been approved.", status: 409 as const };
      if (!["sent", "viewed"].includes(version.status)) {
        return { error: "This estimate is not open for approval.", status: 409 as const };
      }
      if (version.expirationDate && version.expirationDate < new Date().toISOString().slice(0, 10)) {
        await tx.update(estimateVersions).set({ status: "expired" }).where(eq(estimateVersions.id, version.id));
        await tx.update(estimates).set({ status: "expired" }).where(eq(estimates.id, version.estimateId));
        return { error: "This estimate has expired. Please contact SoloStone for an updated estimate.", status: 410 as const };
      }

      const acceptanceTermsSnapshot = JSON.stringify({
        statement: version.fixedPriceStatement,
        scope: version.scopeSummary,
        totalCents: version.totalCents,
        currency: version.currency,
        version: version.versionNumber,
      });
      const acceptedAt = new Date();
      const [updated] = await tx.update(estimateVersions).set({
        status: "accepted",
        acceptedAt,
        acceptedByName: parsed.data.signatureName,
        acceptedByEmail: parsed.data.email || null,
        acceptanceMethod: "typed_signature",
        acceptanceTermsSnapshot,
      }).where(and(
        eq(estimateVersions.id, version.id),
        inArray(estimateVersions.status, ["sent", "viewed"]),
      )).returning({ id: estimateVersions.id });
      if (!updated) return { error: "This estimate has already been processed.", status: 409 as const };

      await tx.update(estimates).set({ status: "accepted" }).where(eq(estimates.id, version.estimateId));
      const [estimate] = await tx.select({ jobId: estimates.jobId }).from(estimates).where(eq(estimates.id, version.estimateId)).limit(1);
      if (estimate) await tx.update(jobs).set({ status: "approved" }).where(eq(jobs.id, estimate.jobId));
      return { accepted: true, acceptedAt: acceptedAt.toISOString(), signatureName: parsed.data.signatureName };
    });

    if ("error" in result) {
      const status = typeof result.status === "number" ? result.status : 500;
      const message = typeof result.error === "string" ? result.error : "Could not process approval.";
      return sendError(res, status, message);
    }
    return res.json(result);
  } catch (error) {
    req.log?.error({ error }, "Failed to record estimate acceptance");
    return sendError(res, 500, "Could not record approval. Please try again.");
  }
});

router.get("/dispatch/approved", requirePrivateAuth, async (req: Request, res: Response) => {
  try {
    const [rows, assignedMembers] = await Promise.all([db.select({
      jobId: jobs.id,
      jobNumber: jobs.jobNumber,
      jobTitle: jobs.title,
      serviceType: jobs.serviceType,
      jobStatus: jobs.status,
      serviceDate: jobs.serviceDate,
      servicePlanId: jobs.servicePlanId,
      scheduledStart: jobs.scheduledStart,
      scheduledEnd: jobs.scheduledEnd,
      assignedCrew: jobs.assignedCrew,
      dispatchNotes: jobs.dispatchNotes,
      customerName: customers.name,
      customerPhone: customers.phone,
      propertyAddress: sql<string>`concat_ws(', ', ${properties.addressLine1}, nullif(${properties.addressLine2}, ''), nullif(${properties.city}, ''), nullif(concat_ws(' ', ${properties.region}, ${properties.postalCode}), ''))`,
      propertyAccessNotes: properties.accessNotes,
      estimateId: estimates.id,
      estimateNumber: estimates.estimateNumber,
      totalCents: sql<number>`coalesce(${estimateVersions.totalCents}, ${jobs.fixedPriceCents}, 0)::double precision`,
      currency: sql<string>`coalesce(${estimateVersions.currency}, ${jobs.currency})`,
      acceptedAt: estimateVersions.acceptedAt,
    }).from(jobs)
      .leftJoin(estimates, and(eq(estimates.jobId, jobs.id), eq(estimates.status, "accepted")))
      .leftJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
      .innerJoin(customers, eq(customers.id, jobs.customerId))
      .innerJoin(properties, eq(properties.id, jobs.propertyId))
      .where(and(or(eq(jobs.status, "approved"), eq(jobs.status, "scheduled")), or(eq(estimates.status, "accepted"), sql`${jobs.servicePlanId} IS NOT NULL`)))
      .orderBy(sql`case when ${jobs.scheduledStart} is null then 0 else 1 end`, jobs.serviceDate, jobs.scheduledStart),
      db.select({ jobId: jobTeamMembers.jobId, teamMemberId: teamMembers.id, teamMemberName: teamMembers.name })
        .from(jobTeamMembers).innerJoin(teamMembers, eq(teamMembers.id, jobTeamMembers.teamMemberId)),
    ]);

    return res.json({ jobs: rows.map((job) => {
      const members = assignedMembers.filter((item) => item.jobId === job.jobId);
      return { ...job, teamMemberIds: members.map((member) => member.teamMemberId), teamMemberNames: members.map((member) => member.teamMemberName) };
    }) });
  } catch (error) {
    req.log?.error({ error }, "Failed to load dispatch board");
    return sendError(res, 500, "Could not load the dispatch board.");
  }
});

router.post("/dispatch/jobs/:jobId/schedule", requirePrivateAuth, async (req: Request, res: Response) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose a valid start and end time.", details: parsed.error.flatten() });
  const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
  if (!jobId) return sendError(res, 400, "A job ID is required.");
  if (new Set(parsed.data.teamMemberIds).size !== parsed.data.teamMemberIds.length) return sendError(res, 400, "Choose each team member only once.");

  try {
    const scheduledStart = new Date(parsed.data.scheduledStart);
    const scheduledEnd = new Date(parsed.data.scheduledEnd);
    const localStart = businessTimeParts(scheduledStart);
    const localEnd = businessTimeParts(scheduledEnd);
    if (localStart.dateKey !== localEnd.dateKey) return sendError(res, 400, "A scheduled job must start and end on the same business day.");

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${jobs.id} FROM ${jobs} WHERE ${jobs.id} = ${jobId} FOR UPDATE`);
      if (parsed.data.teamMemberIds.length) {
        await tx.execute(sql`SELECT ${teamMembers.id} FROM ${teamMembers} WHERE ${inArray(teamMembers.id, parsed.data.teamMemberIds)} FOR UPDATE`);
      }
      const [job] = await tx.select({ id: jobs.id, status: jobs.status, servicePlanId: jobs.servicePlanId }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
      if (!job) throw new Error("JOB_NOT_FOUND");
      if (!["approved", "scheduled"].includes(job.status)) throw new Error("JOB_NOT_APPROVED");
      const [acceptedEstimate] = await tx.select({ id: estimates.id }).from(estimates)
        .where(and(eq(estimates.jobId, job.id), eq(estimates.status, "accepted"))).limit(1);
      if (!acceptedEstimate && !job.servicePlanId) throw new Error("ESTIMATE_NOT_ACCEPTED");

      const members = parsed.data.teamMemberIds.length
        ? await tx.select({ id: teamMembers.id, name: teamMembers.name, status: teamMembers.status }).from(teamMembers)
          .where(inArray(teamMembers.id, parsed.data.teamMemberIds))
        : [];
      if (members.length !== parsed.data.teamMemberIds.length || members.some((member) => member.status !== "active")) {
        throw new Error("TEAM_MEMBER_INACTIVE");
      }

      for (const member of members) {
        const [availability] = await tx.select().from(teamMemberAvailability).where(and(
          eq(teamMemberAvailability.teamMemberId, member.id), eq(teamMemberAvailability.dayOfWeek, localStart.weekday),
        )).limit(1);
        if (availability) {
          if (!availability.isAvailable) throw new Error(`TEAM_UNAVAILABLE:${member.name}`);
          const toMinutes = (value: string | null) => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null;
          const shiftStart = toMinutes(availability.startTime);
          const shiftEnd = toMinutes(availability.endTime);
          if (shiftStart === null || shiftEnd === null || localStart.minutes < shiftStart || localEnd.minutes > shiftEnd) {
            throw new Error(`TEAM_OUTSIDE_HOURS:${member.name}`);
          }
        }

        const assignedJobs = await tx.select({ jobNumber: jobs.jobNumber, scheduledStart: jobs.scheduledStart, scheduledEnd: jobs.scheduledEnd })
          .from(jobTeamMembers).innerJoin(jobs, eq(jobs.id, jobTeamMembers.jobId))
          .where(and(
            eq(jobTeamMembers.teamMemberId, member.id),
            sql`${jobs.id} <> ${jobId}`,
            inArray(jobs.status, ["scheduled", "in_progress"]),
            sql`${jobs.scheduledStart} IS NOT NULL`,
            sql`${jobs.scheduledEnd} IS NOT NULL`,
          ));
        const bufferMs = 30 * 60 * 1000;
        const conflict = assignedJobs.find((assigned) => assigned.scheduledStart && assigned.scheduledEnd
          && scheduledStart.getTime() < assigned.scheduledEnd.getTime() + bufferMs
          && scheduledEnd.getTime() > assigned.scheduledStart.getTime() - bufferMs);
        if (conflict) throw new Error(`TEAM_SCHEDULE_CONFLICT:${member.name}:${conflict.jobNumber}`);
      }

      const assignedCrew = members.length ? members.map((member) => member.name).join(", ") : (parsed.data.assignedCrew || null);
      const [updated] = await tx.update(jobs).set({
        status: "scheduled", scheduledStart, scheduledEnd, assignedCrew,
        dispatchNotes: parsed.data.dispatchNotes || null,
      }).where(eq(jobs.id, job.id)).returning({
        jobId: jobs.id, jobNumber: jobs.jobNumber, scheduledStart: jobs.scheduledStart,
        scheduledEnd: jobs.scheduledEnd, assignedCrew: jobs.assignedCrew,
      });
      await tx.delete(jobTeamMembers).where(eq(jobTeamMembers.jobId, job.id));
      if (members.length) await tx.insert(jobTeamMembers).values(members.map((member) => ({ jobId: job.id, teamMemberId: member.id })));
      return { job: updated, teamMembers: members.map((member) => ({ id: member.id, name: member.name })), travelBufferMinutes: 30, businessTimeZone: localStart.timeZone };
    });
    return res.json(result);
  } catch (error) {
    req.log?.error({ error }, "Failed to schedule approved job");
    if (error instanceof Error) {
      if (error.message === "JOB_NOT_FOUND") return sendError(res, 404, "Job not found.");
      if (error.message === "JOB_NOT_APPROVED") return sendError(res, 409, "Only a job with an approved estimate can be scheduled.");
      if (error.message === "ESTIMATE_NOT_ACCEPTED") return sendError(res, 409, "This job needs an accepted estimate or must be a generated recurring-service visit.");
      if (error.message === "TEAM_MEMBER_INACTIVE") return sendError(res, 409, "Assign only active team members.");
      if (error.message.startsWith("TEAM_UNAVAILABLE:")) return sendError(res, 409, `${error.message.slice(17)} is unavailable on that day.`);
      if (error.message.startsWith("TEAM_OUTSIDE_HOURS:")) return sendError(res, 409, `${error.message.slice(19)} is outside that team member's working hours.`);
      if (error.message.startsWith("TEAM_SCHEDULE_CONFLICT:")) {
        const [, memberName, jobNumber] = error.message.split(":");
        return sendError(res, 409, `${memberName} is already assigned to ${jobNumber} or within the 30-minute travel buffer.`);
      }
    }
    return sendError(res, 500, "Could not schedule this job.");
  }
});

router.post("/estimates/public/:token/decline", async (req: Request, res: Response) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
  if (!token) return sendError(res, 400, "An estimate response token is required.");
  const parsed = declineSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, "Invalid decline response.");

  try {
    const result = await db.transaction(async (tx) => {
      const [head] = await tx.select({ estimateId: estimateVersions.estimateId }).from(estimateVersions)
        .where(eq(estimateVersions.publicToken, token)).limit(1);
      if (!head) return { error: "Estimate not found.", status: 404 as const };
      await tx.execute(sql`SELECT ${estimates.id} FROM ${estimates} WHERE ${estimates.id} = ${head.estimateId} FOR UPDATE`);
      await tx.execute(sql`SELECT ${estimateVersions.id} FROM ${estimateVersions} WHERE ${estimateVersions.publicToken} = ${token} FOR UPDATE`);
      const [version] = await tx.select().from(estimateVersions).where(eq(estimateVersions.publicToken, token)).limit(1);
      if (!version) return { error: "Estimate not found.", status: 404 as const };
      if (!(["sent", "viewed"] as string[]).includes(version.status)) return { error: "This estimate is not open for a response.", status: 409 as const };
      if (version.expirationDate && version.expirationDate < new Date().toISOString().slice(0, 10)) {
        await tx.update(estimateVersions).set({ status: "expired" }).where(eq(estimateVersions.id, version.id));
        await tx.update(estimates).set({ status: "expired" }).where(eq(estimates.id, version.estimateId));
        return { error: "This estimate has expired.", status: 410 as const };
      }
      const declinedAt = new Date();
      const [updated] = await tx.update(estimateVersions).set({
        status: "declined",
        declinedAt,
        declinedByName: parsed.data.name || null,
        declineReason: parsed.data.reason || null,
      }).where(and(eq(estimateVersions.id, version.id), inArray(estimateVersions.status, ["sent", "viewed"]))).returning({ id: estimateVersions.id });
      if (!updated) return { error: "This estimate has already been processed.", status: 409 as const };
      await tx.update(estimates).set({ status: "declined" }).where(eq(estimates.id, version.estimateId));
      const [estimate] = await tx.select({ jobId: estimates.jobId }).from(estimates).where(eq(estimates.id, version.estimateId)).limit(1);
      if (estimate) await tx.update(jobs).set({ status: "estimate_draft" }).where(eq(jobs.id, estimate.jobId));
      return { declined: true, declinedAt: declinedAt.toISOString() };
    });
    if ("error" in result) return sendError(res, typeof result.status === "number" ? result.status : 500, typeof result.error === "string" ? result.error : "Could not process decline.");
    return res.json(result);
  } catch (error) {
    req.log?.error({ error }, "Failed to record estimate decline");
    return sendError(res, 500, "Could not record the response. Please try again.");
  }
});

export default router;

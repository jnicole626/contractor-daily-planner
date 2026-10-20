import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod/v4";
import { requirePrivateAuth } from "../lib/private-auth";
import {
  changeOrders,
  customers,
  db,
  estimates,
  estimateVersions,
  invoicePayments,
  invoices,
  jobPhotos,
  jobScheduleHistory,
  jobTasks,
  jobTeamMembers,
  jobs,
  properties,
  servicePlans,
  teamMemberAvailability,
  teamMembers,
  type InvoiceLineItemRecord,
} from "@workspace/db";

const router: IRouter = Router();
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const imageContentTypes = ["image/jpeg", "image/png", "image/webp"] as const;
const idSchema = z.string().uuid();
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Use a valid YYYY-MM-DD date.");
const currencySchema = z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase());
const nullableText = z.union([z.string().trim().max(10_000), z.null()]).optional();

class RouteError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ error });
}

function handleError(req: Request, res: Response, error: unknown, fallback: string) {
  if (error instanceof RouteError) return fail(res, error.status, error.message);
  req.log?.error({ error }, fallback);
  return fail(res, 500, fallback);
}

function param(req: Request, res: Response, name: string): string | null {
  const raw = req.params[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !idSchema.safeParse(value).success) {
    fail(res, 400, `A valid ${name} is required.`);
    return null;
  }
  return value;
}

function makeNumber(prefix: string) {
  return `${prefix}-${new Date().getUTCFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
}

function newPublicToken() {
  return randomBytes(32).toString("base64url");
}

function publicChangeOrderPath(token: string) {
  return `/change-order/${encodeURIComponent(token)}`;
}

function utcDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!));
}

function businessTimeParts(value: Date) {
  const timeZone = process.env.BUSINESS_TIME_ZONE?.trim() || "America/Chicago";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(value);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = weekdays[byType.weekday ?? ""];
  if (weekday === undefined || !byType.hour || !byType.minute) throw new RouteError(400, "Could not interpret the selected time in the business time zone.");
  return { weekday, minutes: Number(byType.hour) * 60 + Number(byType.minute), dateKey: `${byType.year}-${byType.month}-${byType.day}`, timeZone };
}

function nextPlanDate(plan: {
  cadence: "weekly" | "biweekly" | "monthly" | "seasonal" | "custom";
  nextServiceDate: string;
  customIntervalDays: number | null;
  seasonalStartMonth: number | null;
  seasonalEndMonth: number | null;
}) {
  const date = utcDate(plan.nextServiceDate);
  if (plan.cadence === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  else if (plan.cadence === "biweekly") date.setUTCDate(date.getUTCDate() + 14);
  else if (plan.cadence === "custom") {
    if (!plan.customIntervalDays) throw new RouteError(409, "The custom plan has no interval configured.");
    date.setUTCDate(date.getUTCDate() + plan.customIntervalDays);
  } else {
    date.setUTCMonth(date.getUTCMonth() + 1);
    if (plan.cadence === "seasonal") {
      if (!plan.seasonalStartMonth || !plan.seasonalEndMonth) throw new RouteError(409, "The seasonal plan has no season configured.");
      const inSeason = (month: number) => plan.seasonalStartMonth! <= plan.seasonalEndMonth!
        ? month >= plan.seasonalStartMonth! && month <= plan.seasonalEndMonth!
        : month >= plan.seasonalStartMonth! || month <= plan.seasonalEndMonth!;
      for (let attempts = 0; attempts < 24 && !inSeason(date.getUTCMonth() + 1); attempts += 1) {
        date.setUTCMonth(date.getUTCMonth() + 1);
      }
    }
  }
  return date.toISOString().slice(0, 10);
}

async function assertProperty(customerId: string, propertyId: string) {
  const [property] = await db.select({ id: properties.id }).from(properties)
    .where(and(eq(properties.id, propertyId), eq(properties.customerId, customerId))).limit(1);
  if (!property) throw new RouteError(400, "The property does not belong to the selected customer.");
}

const planSchema = z.object({
  customerId: idSchema,
  propertyId: idSchema,
  serviceType: z.enum(["lawn_care", "landscaping"]),
  title: z.string().trim().min(1).max(180),
  description: nullableText,
  cadence: z.enum(["weekly", "biweekly", "monthly", "seasonal", "custom"]),
  customIntervalDays: z.number().int().min(1).max(3660).nullable().optional().default(null),
  seasonalStartMonth: z.number().int().min(1).max(12).nullable().optional().default(null),
  seasonalEndMonth: z.number().int().min(1).max(12).nullable().optional().default(null),
  fixedPriceCents: z.number().int().positive().max(1_000_000_000),
  currency: currencySchema.default("USD"),
  nextServiceDate: dateOnlySchema,
  status: z.enum(["active", "paused", "cancelled"]).default("active"),
  notes: nullableText,
}).superRefine((value, ctx) => {
  if (value.cadence === "custom" && value.customIntervalDays === null) ctx.addIssue({ code: "custom", path: ["customIntervalDays"], message: "Custom plans need an interval." });
  if (value.cadence !== "custom" && value.customIntervalDays !== null) ctx.addIssue({ code: "custom", path: ["customIntervalDays"], message: "Only custom plans may set an interval." });
  if (value.cadence === "seasonal" && (value.seasonalStartMonth === null || value.seasonalEndMonth === null)) ctx.addIssue({ code: "custom", path: ["seasonalStartMonth"], message: "Seasonal plans need start and end months." });
  if (value.cadence !== "seasonal" && (value.seasonalStartMonth !== null || value.seasonalEndMonth !== null)) ctx.addIssue({ code: "custom", path: ["seasonalStartMonth"], message: "Only seasonal plans may set season months." });
});

const availabilityItemSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isAvailable: z.boolean(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).nullable().optional().default(null),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).nullable().optional().default(null),
}).superRefine((value, ctx) => {
  if (value.isAvailable && (!value.startTime || !value.endTime || value.endTime <= value.startTime)) ctx.addIssue({ code: "custom", path: ["endTime"], message: "Available days require an end time after the start." });
  if (!value.isAvailable && (value.startTime || value.endTime)) ctx.addIssue({ code: "custom", path: ["startTime"], message: "Unavailable days cannot include working hours." });
});

const availabilitySchema = z.object({ availability: z.array(availabilityItemSchema).max(7) }).superRefine((value, ctx) => {
  const days = new Set<number>();
  value.availability.forEach((entry, index) => {
    if (days.has(entry.dayOfWeek)) ctx.addIssue({ code: "custom", path: ["availability", index, "dayOfWeek"], message: "Each weekday may appear only once." });
    days.add(entry.dayOfWeek);
  });
});

const teamSchema = z.object({
  name: z.string().trim().min(1).max(180),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional().default(""),
  phone: z.string().trim().max(80).optional().default(""),
  role: z.string().trim().max(120).optional().default(""),
  status: z.enum(["active", "inactive"]).default("active"),
  notes: z.string().trim().max(10_000).optional().default(""),
  availability: z.array(availabilityItemSchema).max(7).optional().default([]),
}).superRefine((value, ctx) => {
  const days = new Set<number>();
  value.availability.forEach((entry, index) => {
    if (days.has(entry.dayOfWeek)) ctx.addIssue({ code: "custom", path: ["availability", index, "dayOfWeek"], message: "Each weekday may appear only once." });
    days.add(entry.dayOfWeek);
  });
});

const jobSchema = z.object({
  customerId: idSchema,
  propertyId: idSchema,
  serviceType: z.enum(["lawn_care", "landscaping", "handyman", "construction"]),
  title: z.string().trim().min(1).max(180),
  description: nullableText,
  fixedPriceCents: z.number().int().positive().max(1_000_000_000).nullable().optional().default(null),
  currency: currencySchema.default("USD"),
  serviceDate: dateOnlySchema.nullable().optional().default(null),
  scheduledStart: z.string().datetime({ offset: true }).nullable().optional().default(null),
  scheduledEnd: z.string().datetime({ offset: true }).nullable().optional().default(null),
  assignedCrew: nullableText,
  dispatchNotes: nullableText,
  internalNotes: nullableText,
  status: z.enum(["lead", "approved", "scheduled"]).default("scheduled"),
}).superRefine((value, ctx) => {
  if ((value.scheduledStart === null) !== (value.scheduledEnd === null)) ctx.addIssue({ code: "custom", path: ["scheduledEnd"], message: "Provide both scheduled times or neither." });
  if (value.scheduledStart && value.scheduledEnd && new Date(value.scheduledEnd) < new Date(value.scheduledStart)) ctx.addIssue({ code: "custom", path: ["scheduledEnd"], message: "The end must not precede the start." });
});

const weatherRescheduleSchema = z.object({
  scheduledStart: z.string().datetime({ offset: true }),
  scheduledEnd: z.string().datetime({ offset: true }),
  weatherDelayReason: z.string().trim().min(1).max(2_000),
}).refine((value) => new Date(value.scheduledEnd) > new Date(value.scheduledStart), { path: ["scheduledEnd"], message: "The end must be after the start." });

router.get("/customers", requirePrivateAuth, async (req, res) => {
  try {
    const rows = await db.select({ customer: customers, property: properties })
      .from(customers).leftJoin(properties, eq(properties.customerId, customers.id))
      .orderBy(customers.name, properties.label);
    type CustomerRecord = { id: string; name: string; email: string | null; phone: string | null; properties: Array<{ id: string; label: string; addressLine1: string; addressLine2: string | null; city: string | null; region: string | null; postalCode: string | null; accessNotes: string | null }> };
    const byId = new Map<string, CustomerRecord>();
    for (const row of rows) {
      let customer = byId.get(row.customer.id);
      if (!customer) {
        customer = { id: row.customer.id, name: row.customer.name, email: row.customer.email, phone: row.customer.phone, properties: [] };
        byId.set(customer.id, customer);
      }
      if (row.property?.id) customer.properties.push({
        id: row.property.id, label: row.property.label, addressLine1: row.property.addressLine1,
        addressLine2: row.property.addressLine2, city: row.property.city, region: row.property.region,
        postalCode: row.property.postalCode, accessNotes: row.property.accessNotes,
      });
    }
    return res.json({ customers: [...byId.values()] });
  } catch (error) {
    return handleError(req, res, error, "Could not load customers and properties.");
  }
});

router.get("/service-plans", requirePrivateAuth, async (req, res) => {
  try {
    return res.json({ servicePlans: await db.select().from(servicePlans).orderBy(servicePlans.nextServiceDate, servicePlans.title) });
  } catch (error) {
    return handleError(req, res, error, "Could not load service plans.");
  }
});

router.post("/service-plans", requirePrivateAuth, async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid service plan.", details: parsed.error.flatten() });
  try {
    await assertProperty(parsed.data.customerId, parsed.data.propertyId);
    const [servicePlan] = await db.insert(servicePlans).values({ ...parsed.data, description: parsed.data.description || null, notes: parsed.data.notes || null }).returning();
    return res.status(201).json({ servicePlan });
  } catch (error) {
    return handleError(req, res, error, "Could not create service plan.");
  }
});

router.put("/service-plans/:planId", requirePrivateAuth, async (req, res) => {
  const planId = param(req, res, "planId");
  if (!planId) return;
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid service plan.", details: parsed.error.flatten() });
  try {
    await assertProperty(parsed.data.customerId, parsed.data.propertyId);
    const [servicePlan] = await db.update(servicePlans).set({ ...parsed.data, description: parsed.data.description || null, notes: parsed.data.notes || null }).where(eq(servicePlans.id, planId)).returning();
    if (!servicePlan) return fail(res, 404, "Service plan not found.");
    return res.json({ servicePlan });
  } catch (error) {
    return handleError(req, res, error, "Could not update service plan.");
  }
});

router.post("/service-plans/:planId/generate-next-visit", requirePrivateAuth, async (req, res) => {
  const planId = param(req, res, "planId");
  if (!planId) return;
  try {
    const result = await db.transaction(async (tx) => {
      const [plan] = await tx.select().from(servicePlans).where(eq(servicePlans.id, planId)).limit(1);
      if (!plan) throw new RouteError(404, "Service plan not found.");
      if (plan.status !== "active") throw new RouteError(409, "Only active service plans can generate visits.");
      const followingDate = nextPlanDate(plan);
      const [advanced] = await tx.update(servicePlans).set({ nextServiceDate: followingDate })
        .where(and(eq(servicePlans.id, plan.id), eq(servicePlans.nextServiceDate, plan.nextServiceDate), eq(servicePlans.status, "active"))).returning({ id: servicePlans.id });
      if (!advanced) throw new RouteError(409, "The plan changed while its visit was being generated. Try again.");
      const [job] = await tx.insert(jobs).values({
        customerId: plan.customerId, propertyId: plan.propertyId, servicePlanId: plan.id,
        serviceDate: plan.nextServiceDate, jobNumber: makeNumber("JOB"), serviceType: plan.serviceType,
        title: plan.title, description: plan.description, fixedPriceCents: plan.fixedPriceCents,
        currency: plan.currency, status: "scheduled", internalNotes: plan.notes,
      }).returning();
      return { job, nextServiceDate: followingDate };
    });
    return res.status(201).json({ generated: true, ...result });
  } catch (error) {
    return handleError(req, res, error, "Could not generate the next planned visit.");
  }
});

router.get("/team-members", requirePrivateAuth, async (req, res) => {
  try {
    const [members, availability] = await Promise.all([
      db.select().from(teamMembers).orderBy(teamMembers.name),
      db.select().from(teamMemberAvailability).orderBy(teamMemberAvailability.teamMemberId, teamMemberAvailability.dayOfWeek),
    ]);
    return res.json({ teamMembers: members.map((member) => ({ ...member, availability: availability.filter((item) => item.teamMemberId === member.id) })) });
  } catch (error) {
    return handleError(req, res, error, "Could not load team members.");
  }
});

router.post("/team-members", requirePrivateAuth, async (req, res) => {
  const parsed = teamSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid team member.", details: parsed.error.flatten() });
  try {
    const teamMember = await db.transaction(async (tx) => {
      const [member] = await tx.insert(teamMembers).values({
        name: parsed.data.name, email: parsed.data.email || null, phone: parsed.data.phone || null,
        role: parsed.data.role || null, status: parsed.data.status, notes: parsed.data.notes || null,
      }).returning();
      if (parsed.data.availability.length) await tx.insert(teamMemberAvailability).values(parsed.data.availability.map((item) => ({ ...item, teamMemberId: member!.id })));
      return member;
    });
    return res.status(201).json({ teamMember });
  } catch (error) {
    return handleError(req, res, error, "Could not create team member.");
  }
});

router.put("/team-members/:teamMemberId/availability", requirePrivateAuth, async (req, res) => {
  const teamMemberId = param(req, res, "teamMemberId");
  if (!teamMemberId) return;
  const parsed = availabilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid weekly availability.", details: parsed.error.flatten() });
  try {
    const availability = await db.transaction(async (tx) => {
      const [member] = await tx.select({ id: teamMembers.id }).from(teamMembers).where(eq(teamMembers.id, teamMemberId)).limit(1);
      if (!member) throw new RouteError(404, "Team member not found.");
      await tx.delete(teamMemberAvailability).where(eq(teamMemberAvailability.teamMemberId, teamMemberId));
      if (parsed.data.availability.length) await tx.insert(teamMemberAvailability).values(parsed.data.availability.map((item) => ({ ...item, teamMemberId })));
      return tx.select().from(teamMemberAvailability).where(eq(teamMemberAvailability.teamMemberId, teamMemberId)).orderBy(teamMemberAvailability.dayOfWeek);
    });
    return res.json({ availability });
  } catch (error) {
    return handleError(req, res, error, "Could not replace weekly availability.");
  }
});

router.get("/jobs", requirePrivateAuth, async (req, res) => {
  try {
    const result = await db.select({ job: jobs, customerName: customers.name, propertyAddress: properties.addressLine1 })
      .from(jobs).innerJoin(customers, eq(customers.id, jobs.customerId)).innerJoin(properties, eq(properties.id, jobs.propertyId))
      .orderBy(jobs.serviceDate, jobs.scheduledStart, jobs.createdAt);
    return res.json({ jobs: result });
  } catch (error) {
    return handleError(req, res, error, "Could not load jobs.");
  }
});

router.post("/jobs", requirePrivateAuth, async (req, res) => {
  const parsed = jobSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid job.", details: parsed.error.flatten() });
  try {
    await assertProperty(parsed.data.customerId, parsed.data.propertyId);
    const [job] = await db.insert(jobs).values({
      ...parsed.data, jobNumber: makeNumber("JOB"), description: parsed.data.description || null,
      assignedCrew: parsed.data.assignedCrew || null, dispatchNotes: parsed.data.dispatchNotes || null,
      internalNotes: parsed.data.internalNotes || null,
      scheduledStart: parsed.data.scheduledStart ? new Date(parsed.data.scheduledStart) : null,
      scheduledEnd: parsed.data.scheduledEnd ? new Date(parsed.data.scheduledEnd) : null,
    }).returning();
    return res.status(201).json({ job });
  } catch (error) {
    return handleError(req, res, error, "Could not create job.");
  }
});

router.post("/jobs/:jobId/weather-reschedule", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = weatherRescheduleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid weather reschedule.", details: parsed.error.flatten() });
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${jobs.id} FROM ${jobs} WHERE ${jobs.id} = ${jobId} FOR UPDATE`);
      const [job] = await tx.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
      if (!job) throw new RouteError(404, "Job not found.");
      if (!["approved", "scheduled", "in_progress"].includes(job.status)) throw new RouteError(409, "Only active jobs can be weather-rescheduled.");
      if (!job.scheduledStart || !job.scheduledEnd) throw new RouteError(409, "Schedule the job before recording a weather reschedule.");
      const now = new Date();
      const newStart = new Date(parsed.data.scheduledStart);
      const newEnd = new Date(parsed.data.scheduledEnd);
      const localStart = businessTimeParts(newStart);
      const localEnd = businessTimeParts(newEnd);
      if (localStart.dateKey !== localEnd.dateKey) throw new RouteError(400, "A scheduled job must start and end on the same business day.");
      const members = await tx.select({ id: teamMembers.id, name: teamMembers.name, status: teamMembers.status })
        .from(jobTeamMembers).innerJoin(teamMembers, eq(teamMembers.id, jobTeamMembers.teamMemberId))
        .where(eq(jobTeamMembers.jobId, jobId));
      if (members.length) await tx.execute(sql`SELECT ${teamMembers.id} FROM ${teamMembers} WHERE ${inArray(teamMembers.id, members.map((member) => member.id))} FOR UPDATE`);
      for (const member of members) {
        if (member.status !== "active") throw new RouteError(409, `${member.name} is inactive and cannot remain assigned to a rescheduled job.`);
        const [availability] = await tx.select().from(teamMemberAvailability).where(and(
          eq(teamMemberAvailability.teamMemberId, member.id), eq(teamMemberAvailability.dayOfWeek, localStart.weekday),
        )).limit(1);
        if (availability) {
          if (!availability.isAvailable) throw new RouteError(409, `${member.name} is unavailable on that day.`);
          const toMinutes = (value: string | null) => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null;
          const shiftStart = toMinutes(availability.startTime);
          const shiftEnd = toMinutes(availability.endTime);
          if (shiftStart === null || shiftEnd === null || localStart.minutes < shiftStart || localEnd.minutes > shiftEnd) {
            throw new RouteError(409, `${member.name} is outside their working hours.`);
          }
        }
        const assignedJobs = await tx.select({ jobNumber: jobs.jobNumber, scheduledStart: jobs.scheduledStart, scheduledEnd: jobs.scheduledEnd })
          .from(jobTeamMembers).innerJoin(jobs, eq(jobs.id, jobTeamMembers.jobId))
          .where(and(
            eq(jobTeamMembers.teamMemberId, member.id), sql`${jobs.id} <> ${jobId}`,
            inArray(jobs.status, ["scheduled", "in_progress"]),
            sql`${jobs.scheduledStart} IS NOT NULL`, sql`${jobs.scheduledEnd} IS NOT NULL`,
          ));
        const bufferMs = 30 * 60 * 1000;
        const conflict = assignedJobs.find((assigned) => assigned.scheduledStart && assigned.scheduledEnd
          && newStart.getTime() < assigned.scheduledEnd.getTime() + bufferMs
          && newEnd.getTime() > assigned.scheduledStart.getTime() - bufferMs);
        if (conflict) throw new RouteError(409, `${member.name} is already assigned to ${conflict.jobNumber} or within the 30-minute travel buffer.`);
      }
      const [history] = await tx.insert(jobScheduleHistory).values({
        jobId, oldScheduledStart: job.scheduledStart, oldScheduledEnd: job.scheduledEnd,
        newScheduledStart: newStart, newScheduledEnd: newEnd, weatherDelayReason: parsed.data.weatherDelayReason,
        changedAt: now,
      }).returning();
      const [updatedJob] = await tx.update(jobs).set({
        status: "scheduled", scheduledStart: newStart, scheduledEnd: newEnd,
        weatherDelayed: true, weatherDelayReason: parsed.data.weatherDelayReason, weatherDelayedAt: now,
      }).where(eq(jobs.id, jobId)).returning();
      return { job: updatedJob, scheduleHistory: history };
    });
    return res.json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not weather-reschedule job.");
  }
});

router.get("/jobs/:jobId/schedule-history", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    const history = await db.select().from(jobScheduleHistory).where(eq(jobScheduleHistory.jobId, jobId)).orderBy(jobScheduleHistory.changedAt);
    return res.json({ scheduleHistory: history });
  } catch (error) {
    return handleError(req, res, error, "Could not load job schedule history.");
  }
});

router.post("/jobs/:jobId/start", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    const job = await db.transaction(async (tx) => {
      const [updated] = await tx.update(jobs).set({ status: "in_progress" })
        .where(and(eq(jobs.id, jobId), inArray(jobs.status, ["approved", "scheduled"]))).returning();
      if (!updated) throw new RouteError(409, "Only approved or scheduled jobs can be started.");
      return updated;
    });
    return res.json({ job });
  } catch (error) {
    return handleError(req, res, error, "Could not start job.");
  }
});

const teamUpdateSchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal(""), z.null()]).optional(),
  phone: z.union([z.string().trim().max(80), z.null()]).optional(),
  role: z.union([z.string().trim().max(120), z.null()]).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  notes: z.union([z.string().trim().max(10_000), z.null()]).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one team-member field.");

const jobUpdateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: nullableText,
  fixedPriceCents: z.number().int().positive().max(1_000_000_000).nullable().optional(),
  currency: currencySchema.optional(),
  serviceDate: dateOnlySchema.nullable().optional(),
  assignedCrew: nullableText,
  dispatchNotes: nullableText,
  internalNotes: nullableText,
}).refine((value) => Object.keys(value).length > 0, "Provide at least one job field.");

const jobMemberSchema = z.object({
  teamMemberId: idSchema,
  role: z.string().trim().max(120).optional().default(""),
});

const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: nullableText,
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  isRequired: z.boolean().default(true),
});

const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: nullableText,
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  isRequired: z.boolean().optional(),
  status: z.enum(["pending", "in_progress", "skipped"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one task field.");

const taskCompletionSchema = z.object({ completedByTeamMemberId: idSchema.nullable().optional().default(null) });

const photoMetadataSchema = z.object({
  phase: z.enum(["before", "progress", "after"]),
  fileName: z.string().trim().min(1).max(255),
  caption: z.string().trim().max(2_000).optional().default(""),
  capturedAt: z.string().datetime({ offset: true }).optional(),
});

function matchingImageSignature(contentType: (typeof imageContentTypes)[number], image: Buffer) {
  if (contentType === "image/jpeg") return image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  if (contentType === "image/png") return image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return image.length >= 12 && image.subarray(0, 4).toString("ascii") === "RIFF" && image.subarray(8, 12).toString("ascii") === "WEBP";
}

function readImage(req: Request): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declaredSize = Number(req.get("content-length"));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_BYTES) {
      reject(new RouteError(413, "Images must be 5 MB or smaller."));
      return;
    }
    const chunks: Buffer[] = [];
    let bytes = 0;
    let done = false;
    req.on("data", (chunk: Buffer | string) => {
      if (done) return;
      const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += data.length;
      if (bytes > MAX_IMAGE_BYTES) {
        done = true;
        reject(new RouteError(413, "Images must be 5 MB or smaller."));
        return;
      }
      chunks.push(data);
    });
    req.on("end", () => { if (!done) resolve(Buffer.concat(chunks)); });
    req.on("aborted", () => { if (!done) { done = true; reject(new RouteError(400, "The image upload was interrupted.")); } });
    req.on("error", (error) => { if (!done) { done = true; reject(error); } });
  });
}

router.patch("/team-members/:teamMemberId", requirePrivateAuth, async (req, res) => {
  const teamMemberId = param(req, res, "teamMemberId");
  if (!teamMemberId) return;
  const parsed = teamUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid team member update.", details: parsed.error.flatten() });
  try {
    const values = { ...parsed.data, ...(parsed.data.email === "" ? { email: null } : {}) };
    const [teamMember] = await db.update(teamMembers).set(values).where(eq(teamMembers.id, teamMemberId)).returning();
    if (!teamMember) return fail(res, 404, "Team member not found.");
    return res.json({ teamMember });
  } catch (error) {
    return handleError(req, res, error, "Could not update team member.");
  }
});

router.get("/jobs/:jobId", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    const [job] = await db.select({
      job: jobs,
      customer: { id: customers.id, name: customers.name, email: customers.email, phone: customers.phone },
      property: { id: properties.id, label: properties.label, addressLine1: properties.addressLine1, addressLine2: properties.addressLine2, city: properties.city, region: properties.region, postalCode: properties.postalCode },
    }).from(jobs).innerJoin(customers, eq(customers.id, jobs.customerId)).innerJoin(properties, eq(properties.id, jobs.propertyId))
      .where(eq(jobs.id, jobId)).limit(1);
    if (!job) return fail(res, 404, "Job not found.");
    const [tasks, assignments, photos, history] = await Promise.all([
      db.select().from(jobTasks).where(eq(jobTasks.jobId, jobId)).orderBy(jobTasks.sortOrder, jobTasks.createdAt),
      db.select({ assignment: jobTeamMembers, teamMember: { id: teamMembers.id, name: teamMembers.name, role: teamMembers.role, status: teamMembers.status } })
        .from(jobTeamMembers).innerJoin(teamMembers, eq(teamMembers.id, jobTeamMembers.teamMemberId)).where(eq(jobTeamMembers.jobId, jobId)),
      db.select({ id: jobPhotos.id, phase: jobPhotos.phase, fileName: jobPhotos.fileName, contentType: jobPhotos.contentType, byteSize: jobPhotos.byteSize, caption: jobPhotos.caption, capturedAt: jobPhotos.capturedAt, createdAt: jobPhotos.createdAt })
        .from(jobPhotos).where(eq(jobPhotos.jobId, jobId)).orderBy(jobPhotos.createdAt),
      db.select().from(jobScheduleHistory).where(eq(jobScheduleHistory.jobId, jobId)).orderBy(jobScheduleHistory.changedAt),
    ]);
    return res.json({ ...job, tasks, assignments, photos, scheduleHistory: history });
  } catch (error) {
    return handleError(req, res, error, "Could not load job details.");
  }
});

router.patch("/jobs/:jobId", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = jobUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid job update.", details: parsed.error.flatten() });
  try {
    const [job] = await db.update(jobs).set({
      ...parsed.data,
      ...(parsed.data.description === "" ? { description: null } : {}),
      ...(parsed.data.assignedCrew === "" ? { assignedCrew: null } : {}),
      ...(parsed.data.dispatchNotes === "" ? { dispatchNotes: null } : {}),
      ...(parsed.data.internalNotes === "" ? { internalNotes: null } : {}),
    }).where(eq(jobs.id, jobId)).returning();
    if (!job) return fail(res, 404, "Job not found.");
    return res.json({ job });
  } catch (error) {
    return handleError(req, res, error, "Could not update job.");
  }
});

router.post("/jobs/:jobId/team-members", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = jobMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid job assignment.", details: parsed.error.flatten() });
  try {
      const assignment = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT ${jobs.id} FROM ${jobs} WHERE ${jobs.id} = ${jobId} FOR UPDATE`);
        const [[job], [member]] = await Promise.all([
        tx.select({ id: jobs.id, status: jobs.status, scheduledStart: jobs.scheduledStart, scheduledEnd: jobs.scheduledEnd }).from(jobs).where(eq(jobs.id, jobId)).limit(1),
        tx.select({ id: teamMembers.id, status: teamMembers.status }).from(teamMembers).where(eq(teamMembers.id, parsed.data.teamMemberId)).limit(1),
      ]);
      if (!job) throw new RouteError(404, "Job not found.");
      if (!member || member.status !== "active") throw new RouteError(409, "Assign an active team member.");
      await tx.execute(sql`SELECT ${teamMembers.id} FROM ${teamMembers} WHERE ${eq(teamMembers.id, member.id)} FOR UPDATE`);
      if (job.scheduledStart && job.scheduledEnd && ["scheduled", "in_progress"].includes(job.status)) {
        const localStart = businessTimeParts(job.scheduledStart);
        const localEnd = businessTimeParts(job.scheduledEnd);
        if (localStart.dateKey !== localEnd.dateKey) throw new RouteError(409, "This job spans multiple business days and cannot use single-day team availability.");
        const [availability] = await tx.select().from(teamMemberAvailability).where(and(
          eq(teamMemberAvailability.teamMemberId, member.id), eq(teamMemberAvailability.dayOfWeek, localStart.weekday),
        )).limit(1);
        if (availability) {
          if (!availability.isAvailable) throw new RouteError(409, "This team member is unavailable on the scheduled day.");
          const toMinutes = (value: string | null) => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null;
          const shiftStart = toMinutes(availability.startTime);
          const shiftEnd = toMinutes(availability.endTime);
          if (shiftStart === null || shiftEnd === null || localStart.minutes < shiftStart || localEnd.minutes > shiftEnd) {
            throw new RouteError(409, "This team member is outside their working hours.");
          }
        }
        const assignedJobs = await tx.select({ jobNumber: jobs.jobNumber, scheduledStart: jobs.scheduledStart, scheduledEnd: jobs.scheduledEnd })
          .from(jobTeamMembers).innerJoin(jobs, eq(jobs.id, jobTeamMembers.jobId))
          .where(and(eq(jobTeamMembers.teamMemberId, member.id), sql`${jobs.id} <> ${jobId}`, inArray(jobs.status, ["scheduled", "in_progress"]), sql`${jobs.scheduledStart} IS NOT NULL`, sql`${jobs.scheduledEnd} IS NOT NULL`));
        const bufferMs = 30 * 60 * 1000;
        const conflict = assignedJobs.find((assigned) => assigned.scheduledStart && assigned.scheduledEnd
          && job.scheduledStart!.getTime() < assigned.scheduledEnd.getTime() + bufferMs
          && job.scheduledEnd!.getTime() > assigned.scheduledStart.getTime() - bufferMs);
        if (conflict) throw new RouteError(409, `This team member is already assigned to ${conflict.jobNumber} or within the 30-minute travel buffer.`);
      }
      const [created] = await tx.insert(jobTeamMembers).values({ jobId, teamMemberId: parsed.data.teamMemberId, role: parsed.data.role || null }).onConflictDoNothing().returning();
      if (!created) throw new RouteError(409, "That team member is already assigned to this job.");
      return created;
    });
    return res.status(201).json({ assignment });
  } catch (error) {
    return handleError(req, res, error, "Could not assign team member.");
  }
});

router.delete("/jobs/:jobId/team-members/:teamMemberId", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  const teamMemberId = param(req, res, "teamMemberId");
  if (!jobId || !teamMemberId) return;
  try {
    const [assignment] = await db.delete(jobTeamMembers).where(and(eq(jobTeamMembers.jobId, jobId), eq(jobTeamMembers.teamMemberId, teamMemberId))).returning({ id: jobTeamMembers.id });
    if (!assignment) return fail(res, 404, "Job assignment not found.");
    return res.status(204).send();
  } catch (error) {
    return handleError(req, res, error, "Could not remove job assignment.");
  }
});

router.get("/jobs/:jobId/tasks", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    return res.json({ tasks: await db.select().from(jobTasks).where(eq(jobTasks.jobId, jobId)).orderBy(jobTasks.sortOrder, jobTasks.createdAt) });
  } catch (error) {
    return handleError(req, res, error, "Could not load job tasks.");
  }
});

router.post("/jobs/:jobId/tasks", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid job task.", details: parsed.error.flatten() });
  try {
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) return fail(res, 404, "Job not found.");
    const [task] = await db.insert(jobTasks).values({ ...parsed.data, jobId, description: parsed.data.description || null }).returning();
    return res.status(201).json({ task });
  } catch (error) {
    return handleError(req, res, error, "Could not create job task.");
  }
});

router.patch("/jobs/:jobId/tasks/:taskId", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  const taskId = param(req, res, "taskId");
  if (!jobId || !taskId) return;
  const parsed = taskUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid job task update.", details: parsed.error.flatten() });
  try {
    const [task] = await db.update(jobTasks).set(parsed.data).where(and(eq(jobTasks.id, taskId), eq(jobTasks.jobId, jobId))).returning();
    if (!task) return fail(res, 404, "Job task not found.");
    return res.json({ task });
  } catch (error) {
    return handleError(req, res, error, "Could not update job task.");
  }
});

router.post("/jobs/:jobId/tasks/:taskId/complete", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  const taskId = param(req, res, "taskId");
  if (!jobId || !taskId) return;
  const parsed = taskCompletionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid task completion.", details: parsed.error.flatten() });
  try {
    const task = await db.transaction(async (tx) => {
      if (parsed.data.completedByTeamMemberId) {
        const [assignment] = await tx.select({ id: jobTeamMembers.id }).from(jobTeamMembers).where(and(eq(jobTeamMembers.jobId, jobId), eq(jobTeamMembers.teamMemberId, parsed.data.completedByTeamMemberId))).limit(1);
        if (!assignment) throw new RouteError(409, "The completing team member must be assigned to this job.");
      }
      const [updated] = await tx.update(jobTasks).set({ status: "completed", completedAt: new Date(), completedByTeamMemberId: parsed.data.completedByTeamMemberId })
        .where(and(eq(jobTasks.id, taskId), eq(jobTasks.jobId, jobId), inArray(jobTasks.status, ["pending", "in_progress", "skipped"]))).returning();
      if (!updated) throw new RouteError(409, "This task is missing or already complete.");
      return updated;
    });
    return res.json({ task });
  } catch (error) {
    return handleError(req, res, error, "Could not complete job task.");
  }
});

router.get("/jobs/:jobId/photos", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    const photos = await db.select({ id: jobPhotos.id, phase: jobPhotos.phase, fileName: jobPhotos.fileName, contentType: jobPhotos.contentType, byteSize: jobPhotos.byteSize, caption: jobPhotos.caption, capturedAt: jobPhotos.capturedAt, createdAt: jobPhotos.createdAt })
      .from(jobPhotos).where(eq(jobPhotos.jobId, jobId)).orderBy(jobPhotos.createdAt);
    return res.json({ photos });
  } catch (error) {
    return handleError(req, res, error, "Could not load private job photos.");
  }
});

router.post("/jobs/:jobId/photos", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const contentType = req.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  const parsedType = z.enum(imageContentTypes).safeParse(contentType);
  const parsedHeaders = photoMetadataSchema.safeParse({ phase: req.get("x-photo-phase"), fileName: req.get("x-file-name"), caption: req.get("x-photo-caption") ?? "", capturedAt: req.get("x-photo-captured-at") || undefined });
  if (!parsedType.success || !parsedHeaders.success) return res.status(400).json({ error: "Upload raw JPEG, PNG, or WebP bytes with x-photo-phase and x-file-name headers.", details: parsedHeaders.success ? undefined : parsedHeaders.error.flatten() });
  try {
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) return fail(res, 404, "Job not found.");
    const imageData = await readImage(req);
    if (!imageData.length || !matchingImageSignature(parsedType.data, imageData)) return fail(res, 400, "The image bytes do not match the declared supported image type.");
    const [photo] = await db.insert(jobPhotos).values({
      jobId, phase: parsedHeaders.data.phase, fileName: parsedHeaders.data.fileName, contentType: parsedType.data,
      byteSize: imageData.length, imageData, caption: parsedHeaders.data.caption || null,
      capturedAt: parsedHeaders.data.capturedAt ? new Date(parsedHeaders.data.capturedAt) : null,
    }).returning({ id: jobPhotos.id, phase: jobPhotos.phase, fileName: jobPhotos.fileName, contentType: jobPhotos.contentType, byteSize: jobPhotos.byteSize, caption: jobPhotos.caption, capturedAt: jobPhotos.capturedAt, createdAt: jobPhotos.createdAt });
    return res.status(201).json({ photo });
  } catch (error) {
    return handleError(req, res, error, "Could not store private job photo.");
  }
});

router.get("/jobs/:jobId/photos/:photoId/content", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  const photoId = param(req, res, "photoId");
  if (!jobId || !photoId) return;
  try {
    const [photo] = await db.select({ fileName: jobPhotos.fileName, contentType: jobPhotos.contentType, imageData: jobPhotos.imageData })
      .from(jobPhotos).where(and(eq(jobPhotos.id, photoId), eq(jobPhotos.jobId, jobId))).limit(1);
    if (!photo) return fail(res, 404, "Job photo not found.");
    res.set("Content-Type", photo.contentType);
    res.set("Content-Disposition", `inline; filename="${photo.fileName.replace(/["\\\r\n]/g, "_")}"`);
    res.set("Cache-Control", "private, no-store");
    return res.send(photo.imageData);
  } catch (error) {
    return handleError(req, res, error, "Could not load private job photo.");
  }
});

const completionSchema = z.object({
  completedAt: z.string().datetime({ offset: true }).optional(),
  notes: z.string().trim().max(10_000).optional(),
});

const paymentSchema = z.object({
  amountCents: z.number().int().positive().max(1_000_000_000),
  method: z.enum(["cash", "check", "bank_transfer", "card_manual", "other"]),
  reference: z.string().trim().max(300).optional().default(""),
  notes: z.string().trim().max(10_000).optional().default(""),
  recordedAt: z.string().datetime({ offset: true }).optional(),
});

const changeOrderSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(10_000),
  fixedPriceCents: z.number().int().positive().max(1_000_000_000),
  currency: currencySchema.default("USD"),
});

const approvalSchema = z.object({ signatureName: z.string().trim().min(2).max(180), agreed: z.literal(true) });
const declineSchema = z.object({ name: z.string().trim().max(180).optional().default(""), reason: z.string().trim().max(2_000).optional().default("") });

router.post("/jobs/:jobId/complete", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = completionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid completion data.", details: parsed.error.flatten() });
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${jobs.id} FROM ${jobs} WHERE ${jobs.id} = ${jobId} FOR UPDATE`);
      const [job] = await tx.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
      if (!job) throw new RouteError(404, "Job not found.");
      const [existing] = await tx.select().from(invoices).where(eq(invoices.jobId, jobId)).limit(1);
      if (existing) return { job, invoice: existing, alreadyCompleted: true };
      if (!["approved", "scheduled", "in_progress"].includes(job.status)) throw new RouteError(409, "Only approved, scheduled, or in-progress jobs can be completed.");

      let baseAmount = job.fixedPriceCents;
      let baseDescription = "Fixed job price";
      let invoiceCurrency = job.currency.trim();
      let source: InvoiceLineItemRecord["source"] = "job_fixed_price";
      if (baseAmount === null) {
        const [estimate] = await tx.select({ totalCents: estimateVersions.totalCents, currency: estimateVersions.currency, estimateNumber: estimates.estimateNumber })
          .from(estimates).innerJoin(estimateVersions, eq(estimateVersions.id, estimates.currentVersionId))
          .where(and(eq(estimates.jobId, jobId), eq(estimates.status, "accepted"))).limit(1);
        if (!estimate) throw new RouteError(409, "Set a fixed job price or accept an estimate before completing this job.");
        baseAmount = estimate.totalCents;
        baseDescription = `Accepted estimate ${estimate.estimateNumber}`;
        invoiceCurrency = estimate.currency.trim();
        source = "accepted_estimate";
      }
      const approvedOrders = await tx.select({ id: changeOrders.id, changeOrderNumber: changeOrders.changeOrderNumber, fixedPriceCents: changeOrders.fixedPriceCents, currency: changeOrders.currency })
        .from(changeOrders).where(and(eq(changeOrders.jobId, jobId), eq(changeOrders.status, "accepted")));
      if (approvedOrders.some((order) => order.currency.trim() !== invoiceCurrency)) throw new RouteError(409, "Accepted change orders must use the job invoice currency.");
      const lineItems: InvoiceLineItemRecord[] = [
        { description: baseDescription, amountCents: baseAmount, source },
        ...approvedOrders.map((order) => ({ description: `Accepted change order ${order.changeOrderNumber}`, amountCents: order.fixedPriceCents, source: "accepted_change_order" as const, changeOrderId: order.id })),
      ];
      const subtotalCents = lineItems.reduce((total, item) => total + item.amountCents, 0);
      if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) throw new RouteError(409, "The invoice total is outside the supported range.");
      const completedAt = parsed.data.completedAt ? new Date(parsed.data.completedAt) : new Date();
      const [updatedJob] = await tx.update(jobs).set({ status: "completed", completedAt, internalNotes: parsed.data.notes ?? job.internalNotes }).where(eq(jobs.id, jobId)).returning();
      const [invoice] = await tx.insert(invoices).values({
        jobId, invoiceNumber: makeNumber("INV"), status: "draft", currency: invoiceCurrency,
        lineItems, subtotalCents, taxCents: 0, totalCents: subtotalCents, amountPaidCents: 0,
      }).returning();
      return { job: updatedJob, invoice, alreadyCompleted: false };
    });
    return res.status(result.alreadyCompleted ? 200 : 201).json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not complete job and create its draft invoice.");
  }
});

router.get("/invoices", requirePrivateAuth, async (req, res) => {
  try {
    const result = await db.select({ invoice: invoices, jobNumber: jobs.jobNumber, jobTitle: jobs.title, customerName: customers.name })
      .from(invoices).innerJoin(jobs, eq(jobs.id, invoices.jobId)).innerJoin(customers, eq(customers.id, jobs.customerId)).orderBy(invoices.createdAt);
    return res.json({ invoices: result });
  } catch (error) {
    return handleError(req, res, error, "Could not load invoices.");
  }
});

router.get("/invoices/:invoiceId", requirePrivateAuth, async (req, res) => {
  const invoiceId = param(req, res, "invoiceId");
  if (!invoiceId) return;
  try {
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
    if (!invoice) return fail(res, 404, "Invoice not found.");
    const payments = await db.select().from(invoicePayments).where(eq(invoicePayments.invoiceId, invoiceId)).orderBy(invoicePayments.recordedAt);
    return res.json({ invoice, payments, balanceCents: invoice.totalCents - invoice.amountPaidCents });
  } catch (error) {
    return handleError(req, res, error, "Could not load invoice.");
  }
});

router.post("/invoices/:invoiceId/issue", requirePrivateAuth, async (req, res) => {
  const invoiceId = param(req, res, "invoiceId");
  if (!invoiceId) return;
  try {
    const invoice = await db.transaction(async (tx) => {
      const [updated] = await tx.update(invoices).set({ status: "issued", issuedAt: new Date() })
        .where(and(eq(invoices.id, invoiceId), eq(invoices.status, "draft"))).returning();
      if (!updated) throw new RouteError(409, "Only a draft invoice can be issued.");
      return updated;
    });
    return res.json({ invoice });
  } catch (error) {
    return handleError(req, res, error, "Could not issue invoice.");
  }
});

router.post("/invoices/:invoiceId/payments", requirePrivateAuth, async (req, res) => {
  const invoiceId = param(req, res, "invoiceId");
  if (!invoiceId) return;
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid manual payment.", details: parsed.error.flatten() });
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT ${invoices.id} FROM ${invoices} WHERE ${invoices.id} = ${invoiceId} FOR UPDATE`);
      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
      if (!invoice) throw new RouteError(404, "Invoice not found.");
      if (!["issued", "partially_paid"].includes(invoice.status)) throw new RouteError(409, "Issue the invoice before recording a manual payment.");
      const remaining = invoice.totalCents - invoice.amountPaidCents;
      if (parsed.data.amountCents > remaining) throw new RouteError(409, "Payment exceeds the remaining invoice balance.");
      const paidCents = invoice.amountPaidCents + parsed.data.amountCents;
      const paidInFull = paidCents === invoice.totalCents;
      const recordedAt = parsed.data.recordedAt ? new Date(parsed.data.recordedAt) : new Date();
      const [payment] = await tx.insert(invoicePayments).values({
        invoiceId, amountCents: parsed.data.amountCents, method: parsed.data.method,
        reference: parsed.data.reference || null, notes: parsed.data.notes || null, recordedAt,
      }).returning();
      const [updatedInvoice] = await tx.update(invoices).set({
        amountPaidCents: paidCents, status: paidInFull ? "paid" : "partially_paid", paidAt: paidInFull ? recordedAt : null,
      }).where(eq(invoices.id, invoiceId)).returning();
      return { invoice: updatedInvoice, payment, balanceCents: invoice.totalCents - paidCents };
    });
    return res.status(201).json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not record manual payment.");
  }
});

router.get("/jobs/:jobId/change-orders", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  try {
    const orders = await db.select().from(changeOrders).where(eq(changeOrders.jobId, jobId)).orderBy(changeOrders.createdAt);
    return res.json({ changeOrders: orders });
  } catch (error) {
    return handleError(req, res, error, "Could not load change orders.");
  }
});

router.post("/jobs/:jobId/change-orders", requirePrivateAuth, async (req, res) => {
  const jobId = param(req, res, "jobId");
  if (!jobId) return;
  const parsed = changeOrderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid change order.", details: parsed.error.flatten() });
  try {
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) return fail(res, 404, "Job not found.");
    const [changeOrder] = await db.insert(changeOrders).values({ jobId, changeOrderNumber: makeNumber("CO"), ...parsed.data }).returning();
    return res.status(201).json({ changeOrder });
  } catch (error) {
    return handleError(req, res, error, "Could not create change order.");
  }
});

router.put("/change-orders/:changeOrderId", requirePrivateAuth, async (req, res) => {
  const changeOrderId = param(req, res, "changeOrderId");
  if (!changeOrderId) return;
  const parsed = changeOrderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid change order.", details: parsed.error.flatten() });
  try {
    const [changeOrder] = await db.update(changeOrders).set(parsed.data)
      .where(and(eq(changeOrders.id, changeOrderId), eq(changeOrders.status, "draft"))).returning();
    if (!changeOrder) return fail(res, 409, "Only a draft change order can be edited.");
    return res.json({ changeOrder });
  } catch (error) {
    return handleError(req, res, error, "Could not update change order.");
  }
});

router.post("/change-orders/:changeOrderId/send", requirePrivateAuth, async (req, res) => {
  const changeOrderId = param(req, res, "changeOrderId");
  if (!changeOrderId) return;
  try {
    const result = await db.transaction(async (tx) => {
      const token = newPublicToken();
      const [changeOrder] = await tx.update(changeOrders).set({ status: "sent", publicToken: token, sentAt: new Date() })
        .where(and(eq(changeOrders.id, changeOrderId), eq(changeOrders.status, "draft"))).returning();
      if (!changeOrder) throw new RouteError(409, "Only a draft change order can be sent.");
      return { changeOrder, approvalPath: publicChangeOrderPath(token) };
    });
    return res.json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not send change order for review.");
  }
});

// These routes deliberately have no private-auth middleware. The 256-bit public
// token is the sole access capability; no customer data is exposed beyond this order.
router.get("/change-orders/public/:token", async (req, res) => {
  const token = getToken(req);
  if (!token) return fail(res, 400, "A change-order review token is required.");
  try {
    const row = await db.transaction(async (tx) => {
      const [found] = await tx.select({
        id: changeOrders.id, changeOrderNumber: changeOrders.changeOrderNumber, status: changeOrders.status,
        title: changeOrders.title, description: changeOrders.description, fixedPriceCents: changeOrders.fixedPriceCents,
        currency: changeOrders.currency, sentAt: changeOrders.sentAt, viewedAt: changeOrders.viewedAt,
        acceptedAt: changeOrders.acceptedAt, acceptedByName: changeOrders.acceptedByName,
        jobNumber: jobs.jobNumber, jobTitle: jobs.title, propertyAddress: properties.addressLine1,
      }).from(changeOrders).innerJoin(jobs, eq(jobs.id, changeOrders.jobId)).innerJoin(properties, eq(properties.id, jobs.propertyId))
        .where(eq(changeOrders.publicToken, token)).limit(1);
      if (!found || found.status === "draft") throw new RouteError(404, "This change-order link is invalid or unavailable.");
      if (found.status === "sent") {
        const viewedAt = new Date();
        const [viewed] = await tx.update(changeOrders).set({ status: "viewed", viewedAt })
          .where(and(eq(changeOrders.id, found.id), eq(changeOrders.status, "sent"))).returning({ id: changeOrders.id });
        if (viewed) {
          found.status = "viewed";
          found.viewedAt = viewedAt;
        }
      }
      return found;
    });
    return res.json(row);
  } catch (error) {
    return handleError(req, res, error, "Could not load this change order.");
  }
});

function getToken(req: Request) {
  const raw = req.params.token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  return token && token.length >= 32 && token.length <= 200 ? token : null;
}

router.post("/change-orders/public/:token/accept", async (req, res) => {
  const token = getToken(req);
  if (!token) return fail(res, 400, "A change-order review token is required.");
  const parsed = approvalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your name and confirm acceptance." });
  try {
    const result = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(changeOrders).where(eq(changeOrders.publicToken, token)).limit(1);
      if (!order) throw new RouteError(404, "Change order not found.");
      if (!["sent", "viewed"].includes(order.status)) throw new RouteError(409, "This change order is not open for approval.");
      const acceptedAt = new Date();
      const snapshot = JSON.stringify({ changeOrderNumber: order.changeOrderNumber, title: order.title, description: order.description, fixedPriceCents: order.fixedPriceCents, currency: order.currency, acceptedAt: acceptedAt.toISOString() });
      const [updated] = await tx.update(changeOrders).set({
        status: "accepted", acceptedAt, acceptedByName: parsed.data.signatureName,
        acceptanceMethod: "typed_signature", acceptanceTermsSnapshot: snapshot,
      }).where(and(eq(changeOrders.id, order.id), inArray(changeOrders.status, ["sent", "viewed"]))).returning();
      if (!updated) throw new RouteError(409, "This change order was already processed.");
      return { accepted: true, acceptedAt: acceptedAt.toISOString(), signatureName: parsed.data.signatureName };
    });
    return res.json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not record change-order approval.");
  }
});

router.post("/change-orders/public/:token/decline", async (req, res) => {
  const token = getToken(req);
  if (!token) return fail(res, 400, "A change-order review token is required.");
  const parsed = declineSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid decline response.", details: parsed.error.flatten() });
  try {
    const result = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(changeOrders).where(eq(changeOrders.publicToken, token)).limit(1);
      if (!order) throw new RouteError(404, "Change order not found.");
      if (!["sent", "viewed"].includes(order.status)) throw new RouteError(409, "This change order is not open for a response.");
      const declinedAt = new Date();
      const [updated] = await tx.update(changeOrders).set({
        status: "declined", declinedAt, declinedByName: parsed.data.name || null, declineReason: parsed.data.reason || null,
      }).where(and(eq(changeOrders.id, order.id), inArray(changeOrders.status, ["sent", "viewed"]))).returning();
      if (!updated) throw new RouteError(409, "This change order was already processed.");
      return { declined: true, declinedAt: declinedAt.toISOString() };
    });
    return res.json(result);
  } catch (error) {
    return handleError(req, res, error, "Could not record change-order decline.");
  }
});

export default router;

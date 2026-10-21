/**
 * Provider-neutral mail boundary for estimate approval notifications.
 *
 * This module deliberately does not import an SMTP client. Register an adapter during
 * application bootstrap with `setEstimateApprovalEmailTransport`; that adapter can wrap
 * any SMTP provider/library and must return the provider's delivery receipt. This keeps
 * credentials and provider-specific setup out of route handlers.
 */

export const REQUIRED_MAILER_ENVIRONMENT_VARIABLES = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "ESTIMATE_FROM_EMAIL",
] as const;

export type RequiredMailerEnvironmentVariable =
  (typeof REQUIRED_MAILER_ENVIRONMENT_VARIABLES)[number];

/** Human-readable configuration guidance suitable for startup/error reporting. */
export const MAILER_ENVIRONMENT_REQUIREMENTS = [
  "SMTP_HOST: SMTP server hostname.",
  "SMTP_PORT: SMTP server port (1-65535).",
  "SMTP_USER: SMTP authentication username.",
  "SMTP_PASS: SMTP authentication password or provider-issued SMTP token.",
  "ESTIMATE_FROM_EMAIL: verified sender address for estimate notifications.",
] as const;

function environmentHelp() {
  return `Required mail environment: ${MAILER_ENVIRONMENT_REQUIREMENTS.join(" ")}`;
}

/** Thrown when the SMTP/public application configuration is absent or invalid. */
export class MailerConfigurationError extends Error {
  readonly missingVariables: readonly RequiredMailerEnvironmentVariable[];

  constructor(
    message: string,
    missingVariables: readonly RequiredMailerEnvironmentVariable[] = [],
  ) {
    super(`${message} ${environmentHelp()}`);
    this.name = "MailerConfigurationError";
    this.missingVariables = missingVariables;
  }
}

/** Thrown rather than silently dropping mail when no provider adapter is registered. */
export class MailerTransportNotConfiguredError extends Error {
  constructor() {
    super(
      "No estimate approval mail transport is configured. Register a provider-neutral SMTP adapter with setEstimateApprovalEmailTransport before sending. " +
        environmentHelp(),
    );
    this.name = "MailerTransportNotConfiguredError";
  }
}

export interface SmtpMailerConfiguration {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromEmail: string;
}

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface OutboundEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
}

/**
 * Normalized optional fields returned by a provider. An adapter should only return data
 * reported by the provider; it must not invent a message ID or delivery status.
 */
export interface MailTransportReceipt {
  messageId?: string;
  accepted?: readonly string[];
  rejected?: readonly string[];
  response?: string;
}

/**
 * Minimal adapter contract. For example, an SMTP library's `sendMail` call can be
 * wrapped here without leaking that library into routes or mail templates.
 */
export interface EstimateApprovalEmailTransport {
  send(message: OutboundEmail): Promise<MailTransportReceipt>;
}

export interface SendEstimateApprovalEmailInput {
  to: string;
  customerName: string;
  estimateNumber: string;
  jobTitle: string;
  totalCents: number;
  currency: string;
  scopeSummary: string;
  fixedPriceStatement: string;
  attachments?: MailAttachment[];
}

export interface SentEstimateApprovalEmailMetadata {
  to: string;
  from: string;
  subject: string;
  estimateNumber: string;
  messageId?: string;
  accepted?: readonly string[];
  rejected?: readonly string[];
  response?: string;
}

let registeredTransport: EstimateApprovalEmailTransport | undefined;

/**
 * Register the application's SMTP/provider adapter at startup. Passing `undefined`
 * clears the adapter, which is useful for shutdown and isolated tests.
 */
export function setEstimateApprovalEmailTransport(
  transport: EstimateApprovalEmailTransport | undefined,
): void {
  registeredTransport = transport;
}

/**
 * Reads all configuration required by the eventual SMTP adapter and this template.
 * No values are logged, including SMTP credentials.
 */
export function getSmtpMailerConfiguration(
  env: NodeJS.ProcessEnv = process.env,
): SmtpMailerConfiguration {
  const missingVariables = REQUIRED_MAILER_ENVIRONMENT_VARIABLES.filter(
    (variable) => !env[variable]?.trim(),
  );

  if (missingVariables.length > 0) {
    throw new MailerConfigurationError(
      `Missing required mail environment variable(s): ${missingVariables.join(", ")}.`,
      missingVariables,
    );
  }

  const rawPort = env.SMTP_PORT!;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new MailerConfigurationError("SMTP_PORT must be an integer from 1 through 65535.");
  }

  const fromEmail = env.ESTIMATE_FROM_EMAIL!.trim();
  if (!isEmailAddress(fromEmail)) {
    throw new MailerConfigurationError("ESTIMATE_FROM_EMAIL must be a single valid email address.");
  }

  return {
    host: env.SMTP_HOST!.trim(),
    port,
    user: env.SMTP_USER!.trim(),
    pass: env.SMTP_PASS!,
    fromEmail,
  };
}

/**
 * Sends an estimate approval message through the adapter registered at application
 * bootstrap. It never logs secrets or catches/suppresses a provider send failure.
 */
export async function sendEstimateApprovalEmail(
  input: SendEstimateApprovalEmailInput,
): Promise<SentEstimateApprovalEmailMetadata> {
  const configuration = getSmtpMailerConfiguration();
  const transport = registeredTransport;
  if (!transport) throw new MailerTransportNotConfiguredError();

  const message = createEstimateApprovalEmail(input, configuration);
  const receipt = await transport.send(message);

  return {
    to: message.to,
    from: message.from,
    subject: message.subject,
    estimateNumber: requiredText(input.estimateNumber, "estimateNumber"),
    ...(receipt.messageId === undefined ? {} : { messageId: receipt.messageId }),
    ...(receipt.accepted === undefined ? {} : { accepted: receipt.accepted }),
    ...(receipt.rejected === undefined ? {} : { rejected: receipt.rejected }),
    ...(receipt.response === undefined ? {} : { response: receipt.response }),
  };
}

/** Builds the multipart-ready content used by the registered transport. */
export function createEstimateApprovalEmail(
  input: SendEstimateApprovalEmailInput,
  configuration: Pick<SmtpMailerConfiguration, "fromEmail">,
): OutboundEmail {
  const to = requireEmailAddress(input.to, "to");
  const customerName = requiredText(input.customerName, "customerName");
  const estimateNumber = requiredText(input.estimateNumber, "estimateNumber");
  const jobTitle = requiredText(input.jobTitle, "jobTitle");
  const scopeSummary = requiredText(input.scopeSummary, "scopeSummary");
  const fixedPriceStatement = requiredText(input.fixedPriceStatement, "fixedPriceStatement");
  const currency = requireCurrency(input.currency);
  const total = formatCurrency(input.totalCents, currency);
  const subject = `Solo Stone Services estimate ${singleLine(estimateNumber)} — ${singleLine(jobTitle)}`;

  const text = [
    "SOLO STONE SERVICES",
    "Fixed-price estimate",
    "",
    `Hello ${customerName},`,
    "",
    `Attached are your estimate and landscaping service agreement for ${jobTitle}.`,
    `Total: ${total}`,
    "",
    "Scope summary:",
    scopeSummary,
    "",
    fixedPriceStatement,
    "",
    "Please review, sign the agreement, and reply to this email with the signed documents.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Estimate ${escapeHtml(estimateNumber)} ready for approval</title>
  </head>
  <body style="margin:0;padding:0;background:#e6e2db;color:#29231f;font-family:Arial,sans-serif;line-height:1.6;">
    <main style="max-width:640px;margin:0 auto;padding:28px 16px;">
      <section style="overflow:hidden;background:#ffffff;border:1px solid #d3cbc0;border-radius:4px;">
        <header style="display:flex;align-items:center;gap:16px;padding:20px 24px;background:#29231f;border-bottom:4px solid #c2410c;">
          <div><div style="color:#f4eee5;font-size:18px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Solo Stone Services</div><div style="margin-top:4px;color:#b9afa2;font-size:12px;letter-spacing:.12em;text-transform:uppercase;">Estimate and service agreement</div></div>
        </header>
        <div style="padding:28px 24px;">
        <p style="margin:0 0 20px;">Hello ${escapeHtml(customerName)},</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#29231f;">Your estimate is ready for approval</h1>
        <p style="margin:0 0 24px;">Estimate <strong>${escapeHtml(estimateNumber)}</strong> for <strong>${escapeHtml(jobTitle)}</strong> is attached along with the service agreement.</p>
        <div style="margin:0 0 24px;padding:16px;border:2px solid #64743b;background:#f4eee5;text-align:right;"><div style="color:#64743b;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;">Fixed job price</div><strong style="display:block;margin-top:4px;color:#29231f;font-size:28px;">${escapeHtml(total)}</strong></div>
        <h2 style="margin:0 0 8px;font-size:16px;color:#29231f;">Scope summary</h2>
        <p style="margin:0 0 28px;white-space:pre-wrap;">${escapeHtml(scopeSummary)}</p>
        <div style="margin:0 0 28px;padding:14px 16px;border-left:4px solid #64743b;background:#f4eee5;color:#5d5148;font-size:13px;">${escapeHtml(fixedPriceStatement)}</div>
        <p style="margin:0 0 28px;padding:14px 16px;border-left:4px solid #64743b;background:#f4eee5;color:#5d5148;font-size:13px;">Please review the attached documents, sign the service agreement, and reply to this email with the signed documents. No app or online account is required.</p>
        </div>
        <footer style="padding:14px 24px;border-top:1px solid #d3cbc0;background:#f4eee5;color:#786e66;font-size:11px;">Solo Stone Services · Fixed-price estimate approval</footer>
      </section>
    </main>
  </body>
</html>`;

  return { from: configuration.fromEmail, to, subject, text, html, attachments: input.attachments };
}

function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && !/[\r\n]/.test(value);
}

function requireEmailAddress(value: string, field: string): string {
  const email = requiredText(value, field);
  if (!isEmailAddress(email)) {
    throw new TypeError(`${field} must be a single valid email address.`);
  }
  return email;
}

function requiredText(value: string, field: string): string {
  if (typeof value !== "string") {
    throw new TypeError(`${field} must be a string.`);
  }
  const text = value.trim();
  if (!text) {
    throw new TypeError(`${field} is required.`);
  }
  if (/\u0000/.test(text)) {
    throw new TypeError(`${field} must not contain a null character.`);
  }
  return text;
}

function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ");
}

function requireCurrency(value: string): string {
  const currency = requiredText(value, "currency").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError("currency must be a three-letter ISO 4217 currency code.");
  }
  return currency;
}

function formatCurrency(totalCents: number, currency: string): string {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new TypeError("totalCents must be a non-negative safe integer.");
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(totalCents / 100);
  } catch {
    throw new TypeError("currency must be supported by Intl.NumberFormat.");
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "'":
        return "&#39;";
      case '"':
        return "&quot;";
      default:
        return character;
    }
  });
}

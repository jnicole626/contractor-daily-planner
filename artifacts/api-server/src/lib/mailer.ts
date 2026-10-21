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
  "PUBLIC_APP_URL",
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
  "PUBLIC_APP_URL: public http(s) base URL used to resolve relative approval links.",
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
  publicAppUrl: string;
}

export interface OutboundEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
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
  approvalUrl: string;
  scopeSummary: string;
  fixedPriceStatement: string;
}

export interface SentEstimateApprovalEmailMetadata {
  to: string;
  from: string;
  subject: string;
  estimateNumber: string;
  approvalUrl: string;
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

  const publicAppUrl = env.PUBLIC_APP_URL!.trim();
  try {
    const parsedUrl = new URL(publicAppUrl);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new MailerConfigurationError("PUBLIC_APP_URL must be an absolute http(s) URL.");
  }

  return {
    host: env.SMTP_HOST!.trim(),
    port,
    user: env.SMTP_USER!.trim(),
    pass: env.SMTP_PASS!,
    fromEmail,
    publicAppUrl,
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
    approvalUrl: resolveApprovalUrl(input.approvalUrl, configuration.publicAppUrl),
    ...(receipt.messageId === undefined ? {} : { messageId: receipt.messageId }),
    ...(receipt.accepted === undefined ? {} : { accepted: receipt.accepted }),
    ...(receipt.rejected === undefined ? {} : { rejected: receipt.rejected }),
    ...(receipt.response === undefined ? {} : { response: receipt.response }),
  };
}

/** Builds the multipart-ready content used by the registered transport. */
export function createEstimateApprovalEmail(
  input: SendEstimateApprovalEmailInput,
  configuration: Pick<SmtpMailerConfiguration, "fromEmail" | "publicAppUrl">,
): OutboundEmail {
  const to = requireEmailAddress(input.to, "to");
  const customerName = requiredText(input.customerName, "customerName");
  const estimateNumber = requiredText(input.estimateNumber, "estimateNumber");
  const jobTitle = requiredText(input.jobTitle, "jobTitle");
  const scopeSummary = requiredText(input.scopeSummary, "scopeSummary");
  const fixedPriceStatement = requiredText(input.fixedPriceStatement, "fixedPriceStatement");
  const currency = requireCurrency(input.currency);
  const total = formatCurrency(input.totalCents, currency);
  const approvalUrl = resolveApprovalUrl(input.approvalUrl, configuration.publicAppUrl);
  const brandLogoUrl = new URL("/solo-stone-services-logo.png", configuration.publicAppUrl).toString();
  const subject = `Solo Stone Services estimate ${singleLine(estimateNumber)} ready for approval — ${singleLine(jobTitle)}`;

  const text = [
    "SOLO STONE SERVICES",
    "Fixed-price estimate",
    "",
    `Hello ${customerName},`,
    "",
    `Your estimate ${estimateNumber} for ${jobTitle} is ready for review.`,
    `Total: ${total}`,
    "",
    "Scope summary:",
    scopeSummary,
    "",
    fixedPriceStatement,
    "",
    `Review and approve your estimate: ${approvalUrl}`,
    "",
    "If the button or link does not work, copy and paste the URL above into your browser.",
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
          <img src="${escapeHtml(brandLogoUrl)}" alt="Solo Stone Services" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:contain;background:#171914;border-radius:3px;">
          <div><div style="color:#f4eee5;font-size:18px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Solo Stone Services</div><div style="margin-top:4px;color:#b9afa2;font-size:12px;letter-spacing:.12em;text-transform:uppercase;">Fixed-price estimate</div></div>
        </header>
        <div style="padding:28px 24px;">
        <p style="margin:0 0 20px;">Hello ${escapeHtml(customerName)},</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#29231f;">Your estimate is ready for approval</h1>
        <p style="margin:0 0 24px;">Estimate <strong>${escapeHtml(estimateNumber)}</strong> for <strong>${escapeHtml(jobTitle)}</strong></p>
        <div style="margin:0 0 24px;padding:16px;border:2px solid #64743b;background:#f4eee5;text-align:right;"><div style="color:#64743b;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;">Fixed job price</div><strong style="display:block;margin-top:4px;color:#29231f;font-size:28px;">${escapeHtml(total)}</strong></div>
        <h2 style="margin:0 0 8px;font-size:16px;color:#29231f;">Scope summary</h2>
        <p style="margin:0 0 28px;white-space:pre-wrap;">${escapeHtml(scopeSummary)}</p>
        <div style="margin:0 0 28px;padding:14px 16px;border-left:4px solid #64743b;background:#f4eee5;color:#5d5148;font-size:13px;">${escapeHtml(fixedPriceStatement)}</div>
        <p style="margin:0 0 28px;text-align:center;">
          <a href="${escapeHtml(approvalUrl)}" style="display:inline-block;padding:14px 22px;background:#64743b;color:#ffffff;text-decoration:none;font-weight:700;border-radius:3px;">Review &amp; approve estimate</a>
        </p>
        <p style="margin:0;color:#786e66;font-size:13px;">If the button does not work, copy and paste this link into your browser:<br><a href="${escapeHtml(approvalUrl)}" style="color:#64743b;word-break:break-all;">${escapeHtml(approvalUrl)}</a></p>
        </div>
        <footer style="padding:14px 24px;border-top:1px solid #d3cbc0;background:#f4eee5;color:#786e66;font-size:11px;">Solo Stone Services · Fixed-price estimate approval</footer>
      </section>
    </main>
  </body>
</html>`;

  return { from: configuration.fromEmail, to, subject, text, html };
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

function resolveApprovalUrl(approvalUrl: string, publicAppUrl: string): string {
  const rawUrl = requiredText(approvalUrl, "approvalUrl");
  try {
    const parsedUrl = new URL(rawUrl, publicAppUrl);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
    return parsedUrl.toString();
  } catch {
    throw new TypeError("approvalUrl must be an absolute or PUBLIC_APP_URL-relative http(s) URL.");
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

import nodemailer from "nodemailer";
import {
  getSmtpMailerConfiguration,
  MailerConfigurationError,
  setEstimateApprovalEmailTransport,
  type SmtpMailerConfiguration,
} from "./mailer";

/** Configure SMTP once at process startup; missing env vars leave email disabled. */
export function initializeEstimateMailer(): void {
  let configuration: SmtpMailerConfiguration;
  try {
    configuration = getSmtpMailerConfiguration();
  } catch (error) {
    if (error instanceof MailerConfigurationError) {
      setEstimateApprovalEmailTransport(undefined);
      return;
    }
    throw error;
  }

  const secure = process.env.SMTP_SECURE === "true" || configuration.port === 465;
  const transporter = nodemailer.createTransport({
    host: configuration.host,
    port: configuration.port,
    secure,
    requireTLS: !secure && process.env.SMTP_REQUIRE_TLS !== "false",
    auth: {
      user: configuration.user,
      pass: configuration.pass,
    },
  });

  setEstimateApprovalEmailTransport({
    async send(message) {
      const receipt = await transporter.sendMail(message);
      return {
        messageId: receipt.messageId,
        accepted: receipt.accepted.map(String),
        rejected: receipt.rejected.map(String),
        response: receipt.response,
      };
    },
  });
}

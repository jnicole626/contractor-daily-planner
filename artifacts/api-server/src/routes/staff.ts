import { clerkClient } from "@clerk/express";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod/v4";
import { requireOwnerRole, requireStaffAccess } from "../middlewares/staffAuth";

import { usePrivateAuth } from "../middlewares/privateAuth";

const router: IRouter = Router();
const invitationSchema = z.object({
  email: z.string().trim().email().max(254),
});

function getInvitationRedirectUrl(req: Request): string {
  const configuredOrigin = process.env.PUBLIC_APP_URL?.trim();
  if (configuredOrigin) {
    return `${configuredOrigin.replace(/\/$/, "")}/sign-up`;
  }

  const forwardedProto = req.headers["x-forwarded-proto"];
  const protocol = (Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto?.split(",")[0]
  )?.trim() || "https";
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = (Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost?.split(",")[0]
  )?.trim() || req.get("host");

  return host ? `${protocol}://${host}/sign-up` : "/sign-up";
}

router.use(requireStaffAccess);

router.post(
  "/staff/invitations",
  requireOwnerRole,
  async (req: Request, res: Response): Promise<void> => {
    if (usePrivateAuth()) {
      res.status(503).json({ error: "Staff invitations require the staff authentication provider. Private sign-in is for the owner." });
      return;
    }
    const parsed = invitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid staff email address." });
      return;
    }

    const emailAddress = parsed.data.email.toLowerCase();
    let newAllowlistId: string | undefined;
    try {
      const existingUsers = await clerkClient.users.getUserList({
        emailAddress: [emailAddress],
        limit: 10,
      });
      const existingUser = existingUsers.data.find((user) =>
        user.emailAddresses.some(
          (email) => email.emailAddress.toLowerCase() === emailAddress,
        ),
      );
      if (existingUser) {
        const matchingEmail = existingUser.emailAddresses.find(
          (email) => email.emailAddress.toLowerCase() === emailAddress,
        );
        if (matchingEmail?.verification?.status !== "verified") {
          res.status(409).json({ error: "A sign-in account exists for this email, but the email must be verified before staff access can be enabled." });
          return;
        }
        const currentRole = existingUser.publicMetadata.role;
        if (currentRole === "owner" || currentRole === "staff") {
          res.status(409).json({ error: "That email already has staff access." });
          return;
        }
        await clerkClient.users.updateUserMetadata(existingUser.id, {
          publicMetadata: { ...existingUser.publicMetadata, role: "staff" },
        });
        res.status(200).json({ invitationId: existingUser.id, status: "access_granted" });
        return;
      }

      const existingInvitations = await clerkClient.invitations.getInvitationList({
        query: emailAddress,
        limit: 100,
      });
      if (existingInvitations.data.some(
        (invitation) => invitation.emailAddress.toLowerCase() === emailAddress,
      )) {
        res.status(409).json({ error: "An invitation is already active for that email." });
        return;
      }

      const allowlist = await clerkClient.allowlistIdentifiers.getAllowlistIdentifierList({
        limit: 500,
      });
      const existingAllowlist = allowlist.data.some(
        (entry) => entry.identifier.toLowerCase() === emailAddress,
      );
      if (!existingAllowlist) {
        const entry = await clerkClient.allowlistIdentifiers.createAllowlistIdentifier({
          identifier: emailAddress,
          notify: false,
        });
        newAllowlistId = entry.id;
      }

      const invitation = await clerkClient.invitations.createInvitation({
        emailAddress,
        redirectUrl: getInvitationRedirectUrl(req),
        publicMetadata: { role: "staff" },
        notify: true,
      });

      res.status(201).json({
        invitationId: invitation.id,
        status: invitation.status,
      });
    } catch (error) {
      if (newAllowlistId) {
        try {
          await clerkClient.allowlistIdentifiers.deleteAllowlistIdentifier(newAllowlistId);
        } catch (cleanupError) {
          req.log?.warn({ error: cleanupError }, "Could not remove unused staff allowlist entry");
        }
      }
      req.log?.error({ error }, "Could not invite staff member");
      res.status(502).json({ error: "Could not send the staff invitation. Try again shortly." });
    }
  },
);

export default router;

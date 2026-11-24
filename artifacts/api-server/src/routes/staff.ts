import { clerkClient } from "@clerk/express";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod/v4";
import { requireOwnerRole, requireStaffAccess } from "../middlewares/staffAuth";

const router: IRouter = Router();
const invitationSchema = z.object({
  email: z.string().trim().email().max(254),
});

router.use(requireStaffAccess);

router.post(
  "/staff/invitations",
  requireOwnerRole,
  async (req: Request, res: Response): Promise<void> => {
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
      if (existingUsers.data.some((user) =>
        user.emailAddresses.some(
          (email) => email.emailAddress.toLowerCase() === emailAddress,
        ))) {
        res.status(409).json({ error: "That email already has an account." });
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
        redirectUrl: "/sign-up",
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

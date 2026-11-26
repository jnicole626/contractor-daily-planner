import { clerkClient, getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
import { privateOwner, usePrivateAuth } from "./privateAuth";

export type StaffRole = "owner" | "staff";

export const requireStaffAccess: RequestHandler = async (
  req,
  res,
  next,
): Promise<void> => {
  if (usePrivateAuth()) {
    if (!privateOwner(req)) {
      res.status(401).json({ error: "Sign in to the private Workdesk." });
      return;
    }
    res.locals.staffRole = "owner";
    next();
    return;
  }
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in with an invited staff account." });
    return;
  }

  try {
    const user = await clerkClient.users.getUser(userId);
    const role = user.publicMetadata.role;
    const staffRole: StaffRole | null =
      role === "owner"
        ? "owner"
        : role === "staff"
          ? "staff"
          : null;

    if (!staffRole) {
      res.status(403).json({ error: "This account is not invited to the staff workspace." });
      return;
    }

    res.locals.staffRole = staffRole;
    next();
  } catch (error) {
    req.log?.error({ error }, "Could not verify staff access");
    res.status(503).json({ error: "Staff access could not be verified. Try again shortly." });
  }
};

export const requireOwnerRole: RequestHandler = (_req, res, next) => {
  if (res.locals.staffRole !== "owner") {
    res.status(403).json({ error: "Only the workspace owner can invite staff." });
    return;
  }
  next();
};

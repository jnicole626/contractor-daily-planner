import { clerkClient } from "@clerk/express";

const ownerEmail = process.env.CLERK_OWNER_EMAIL?.trim().toLowerCase();

if (!ownerEmail) {
  throw new Error("Set CLERK_OWNER_EMAIL before issuing the first owner invitation.");
}

await clerkClient.instance.updateRestrictions({ allowlist: true });

const allowlist = await clerkClient.allowlistIdentifiers.getAllowlistIdentifierList({
  limit: 500,
});
if (!allowlist.data.some((entry) => entry.identifier.toLowerCase() === ownerEmail)) {
  await clerkClient.allowlistIdentifiers.createAllowlistIdentifier({
    identifier: ownerEmail,
    notify: false,
  });
}

const users = await clerkClient.users.getUserList({
  emailAddress: [ownerEmail],
  limit: 10,
});
const owner = users.data.find((user) =>
  user.emailAddresses.some(
    (email) => email.emailAddress.toLowerCase() === ownerEmail,
  ),
);

if (owner) {
  const alreadyBootstrapped = owner.privateMetadata.ownerBootstrapComplete === true;
  if (alreadyBootstrapped && owner.publicMetadata.role !== "owner") {
    console.info("Owner access was previously revoked; no role was restored.");
    process.exit(0);
  }

  if (owner.publicMetadata.role === "owner" && alreadyBootstrapped) {
    console.info("Owner access is already configured.");
    process.exit(0);
  }

  const verifiedEmail = owner.emailAddresses.some(
    (email) =>
      email.emailAddress.toLowerCase() === ownerEmail &&
      email.verification?.status === "verified",
  );
  if (!verifiedEmail) {
    throw new Error("The existing owner account does not have a verified matching email.");
  }

  await clerkClient.users.updateUserMetadata(owner.id, {
    publicMetadata: { ...owner.publicMetadata, role: "owner" },
    privateMetadata: {
      ...owner.privateMetadata,
      ownerBootstrapComplete: true,
    },
  });
  console.info("Verified owner account is ready.");
  process.exit(0);
}

const invitations = await clerkClient.invitations.getInvitationList({
  query: ownerEmail,
  limit: 100,
});
const existingOwnerInvitation = invitations.data.find(
  (invitation) => invitation.emailAddress.toLowerCase() === ownerEmail,
);
if (existingOwnerInvitation?.publicMetadata?.role === "owner") {
  console.info("An owner invitation is already active.");
  process.exit(0);
}
if (existingOwnerInvitation) {
  throw new Error("A different invitation already exists for the configured owner email.");
}

await clerkClient.invitations.createInvitation({
  emailAddress: ownerEmail,
  redirectUrl: "/sign-up",
  publicMetadata: { role: "owner" },
  notify: true,
});
console.info("The owner invitation has been sent.");

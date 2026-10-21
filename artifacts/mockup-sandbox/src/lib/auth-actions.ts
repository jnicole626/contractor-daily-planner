function readApiError(result: unknown, fallback: string): string {
  if (
    result &&
    typeof result === "object" &&
    "error" in result &&
    typeof result.error === "string"
  ) {
    return result.error;
  }
  return fallback;
}

export async function checkPrivateSession(): Promise<boolean> {
  const response = await fetch("/api/auth/me", { credentials: "same-origin" });
  if (!response.ok) throw new Error("Could not verify the private session.");
  const result = (await response.json()) as { authenticated?: unknown };
  return result.authenticated === true;
}

export async function signIn(email: string, password: string): Promise<void> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(readApiError(result, "Could not sign in."));
}

export async function signOut(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("Could not sign out.");
}

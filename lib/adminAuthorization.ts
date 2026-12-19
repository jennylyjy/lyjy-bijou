export function hasAdminAccess(claims: Record<string, unknown>): boolean {
  if (claims.admin !== true) return false;
  const allowed = process.env.NEXT_PUBLIC_ADMIN_EMAILS?.split(",")
    .map(email => email.trim().toLowerCase()).filter(Boolean);
  return !allowed?.length || (typeof claims.email === "string" && allowed.includes(claims.email.toLowerCase()));
}

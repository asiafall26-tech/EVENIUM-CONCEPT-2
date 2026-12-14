/**
 * Adresses Super Administrateur reconnues automatiquement par Evenium.
 * Le compte principal dédié est `saasevenium@gmail.com`.
 */
export const PRIMARY_ADMIN_EMAIL = "saasevenium@gmail.com";

export const SUPER_ADMIN_EMAILS = [
  "saasevenium@gmail.com",
  "asiafall26@gmail.com",
] as const;

export function isSuperAdminEmail(email?: string | null): boolean {
  const clean = String(email || "").trim().toLowerCase();
  return Boolean(clean && (SUPER_ADMIN_EMAILS as readonly string[]).includes(clean));
}

/**
 * Server-side page guards.
 *
 * The API already enforces authentication, module allow-lists and the
 * administrator role. These helpers mirror the same checks for App Router
 * pages so an unauthorised account never receives the protected page at all,
 * rather than relying on a client-side redirect after the page has loaded.
 */

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ENGINEERING_MODULES } from "./cloud-auth";
import { SESSION_COOKIE, verifySessionToken } from "./session";
import { findUserByAccountId, type StoredUser } from "./users";

export async function requirePageUser(): Promise<StoredUser> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);
  if (!session) redirect("/login");

  const user = await findUserByAccountId(session.accountId);
  if (!user?.active) redirect("/login");
  return user;
}

export async function requirePageAdmin(): Promise<StoredUser> {
  const user = await requirePageUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

function accountModules(user: StoredUser): readonly string[] {
  return user.modules ?? ENGINEERING_MODULES;
}

/** Redirects accounts whose allow-list does not include every listed module. */
export async function requireAnyPageModule(modules: readonly string[]): Promise<StoredUser> {
  const user = await requirePageUser();
  if (user.role === "admin") return user;
  const allowed = accountModules(user);
  if (!modules.some(module => allowed.includes(module))) redirect("/dashboard");
  return user;
}

export async function requirePageModule(module: string): Promise<StoredUser> {
  return requireAnyPageModule([module]);
}

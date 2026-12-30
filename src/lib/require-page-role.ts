import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { requireBusiness } from "@/lib/require-auth";

// Para páginas del panel: si el rol no puede usarlas, redirige en vez de mostrar un error (US-78).
// No protege los datos: cada Server Action valida además su rol con requireBusiness.
export async function requirePageRole(roles: UserRole[], redirectTo = "/admin") {
  const session = await requireBusiness();
  if (!roles.includes(session.role)) redirect(redirectTo);
  return session;
}

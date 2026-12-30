import type { UserRole } from "@prisma/client";

// Ganancias, márgenes y totales gastados: solo el dueño y el contador (US-62, US-76).
// Sirve para decidir qué mostrar; cada Server Action valida además su rol con requireBusiness.
export function canSeeFinancials(role?: UserRole) {
  return role === "ADMIN" || role === "ACCOUNTANT";
}

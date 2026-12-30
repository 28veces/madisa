export const dynamic = "force-dynamic";

import { UserRole } from "@prisma/client";
import { getPurchases } from "@/actions/purchases";
import { requireBusiness } from "@/lib/require-auth";
import { canSeeFinancials } from "@/lib/roles";
import ComprasContent from "./ComprasContent";

export default async function ComprasPage() {
  const { role } = await requireBusiness();
  const purchases = await getPurchases().catch(() => []);
  // La secretaria ve el monto de cada compra, pero no el total gastado (US-76)
  const totalGastado = canSeeFinancials(role) ? purchases.reduce((s, p) => s + Number(p.totalAmount), 0) : null;

  return (
    <ComprasContent
      purchases={purchases}
      totalGastado={totalGastado}
      canDelete={role === UserRole.ADMIN}
    />
  );
}

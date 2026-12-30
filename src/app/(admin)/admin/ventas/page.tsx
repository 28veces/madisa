export const dynamic = "force-dynamic";

import { getSales } from "@/actions/sales";
import { requireBusiness } from "@/lib/require-auth";
import { canSeeFinancials } from "@/lib/roles";
import VentasContent from "./VentasContent";

export default async function VentasPage() {
  const { role } = await requireBusiness();
  const showProfit = canSeeFinancials(role);
  const sales = await getSales().catch(() => []);

  // Los costos no viajan al navegador: la ganancia se calcula aquí y solo para quien puede verla (US-76)
  const rows = sales.map((sale) => ({
    id: sale.id,
    clientName: sale.clientName,
    clientPhone: sale.clientPhone,
    totalAmount: sale.totalAmount,
    status: sale.status,
    createdAt: sale.createdAt,
    profit: showProfit
      ? sale.items.reduce(
          (sum, i) => sum + i.quantity * Number(i.unitPrice) - Number(i.productionCost) - Number(i.extraCost),
          0
        )
      : null,
    items: sale.items.map((i) => ({
      quantity: i.quantity,
      backorderQuantity: i.backorderQuantity,
      inventoryItem: { description: i.inventoryItem.description },
    })),
  }));

  return <VentasContent sales={rows} showProfit={showProfit} />;
}

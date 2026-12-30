export const dynamic = "force-dynamic";

import { requireBusiness } from "@/lib/require-auth";
import { canSeeFinancials } from "@/lib/roles";
import MetricCard from "@/components/admin/MetricCard";
import SalesChart from "@/components/admin/SalesChart";
import BusinessLineChart from "@/components/admin/BusinessLineChart";
import YearlySummaryChart from "@/components/admin/YearlySummaryChart";
import Link from "next/link";
import { DollarSign, ShoppingBag, TrendingDown, Package, AlertTriangle, CalendarClock, ClipboardList } from "lucide-react";
import { getFinancialDashboard, getOperationalDashboard } from "@/actions/dashboard";
import { countDueRecurringExpenses } from "@/actions/recurring-expenses";
import { formatCurrency, formatDate } from "@/lib/utils";
import { LOW_STOCK_THRESHOLD } from "@/lib/low-stock";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const statusLabels: Record<string, { label: string; color: string }> = {
  PENDING: { label: "Pendiente", color: "bg-yellow-100 text-yellow-700" },
  IN_PROGRESS: { label: "En proceso", color: "bg-blue-100 text-blue-700" },
  COMPLETED: { label: "Completado", color: "bg-green-100 text-green-700" },
  CANCELLED: { label: "Cancelado", color: "bg-gray-100 text-gray-500" },
};

const emptyFinancial = {
  salesThisMonth: { _sum: { totalAmount: null }, _count: 0 },
  totalSales: { _sum: { totalAmount: null }, _count: 0 },
  purchasesThisMonth: { _sum: { totalAmount: null }, _count: 0 },
  expensesThisMonth: { _sum: { amount: null }, _count: 0 },
  monthlyData: [],
  businessLineData: [],
  yearlySummaryData: [],
};

const emptyOperational = { pendingOrders: 0, inProgressOrders: 0, lowStock: null, recentSales: [] };

function stockLabel(available: number) {
  if (available < 0) return `Faltan ${-available}`; // vendido bajo pedido sin stock (US-64)
  if (available === 0) return "Agotado";
  return available === 1 ? "Queda 1" : `Quedan ${available}`;
}

type FinancialData = Awaited<ReturnType<typeof getFinancialDashboard>>;

function FinancialSummary({ data }: { data: FinancialData | typeof emptyFinancial }) {
  const salesAmount = Number(data.salesThisMonth._sum.totalAmount ?? 0);
  const purchasesAmount = Number(data.purchasesThisMonth._sum.totalAmount ?? 0);
  const expensesAmount = Number(data.expensesThisMonth._sum.amount ?? 0);
  const gastosAmount = purchasesAmount + expensesAmount;
  const gastosCount = data.purchasesThisMonth._count + data.expensesThisMonth._count;
  const margin = salesAmount - gastosAmount;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Ventas este mes"
          value={formatCurrency(salesAmount)}
          subtitle={`${data.salesThisMonth._count} pedidos`}
          icon={DollarSign}
          color="green"
          trend="up"
        />
        <MetricCard
          title="Total ventas"
          value={formatCurrency(Number(data.totalSales._sum.totalAmount ?? 0))}
          subtitle={`${data.totalSales._count} pedidos en total`}
          icon={ShoppingBag}
          color="cyan"
        />
        <MetricCard
          title="Gastos este mes"
          value={formatCurrency(gastosAmount)}
          subtitle={`${gastosCount} registros`}
          icon={TrendingDown}
          color="yellow"
          trend="down"
        />
        <MetricCard
          title="Margen este mes"
          value={formatCurrency(margin)}
          subtitle={margin >= 0 ? "Ganancia" : "Pérdida"}
          icon={Package}
          color={margin >= 0 ? "green" : "red"}
          trend={margin >= 0 ? "up" : "down"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SalesChart data={data.monthlyData} />
        <BusinessLineChart data={data.businessLineData} />
      </div>

      <YearlySummaryChart data={data.yearlySummaryData} />
    </>
  );
}

export default async function DashboardPage() {
  const { role } = await requireBusiness();
  // La secretaria ve solo lo operativo: las cifras financieras ni se consultan (US-62)
  const canSeeFinancial = canSeeFinancials(role);
  const [data, financial, dueRecurring] = await Promise.all([
    getOperationalDashboard().catch(() => emptyOperational),
    canSeeFinancial ? getFinancialDashboard().catch(() => emptyFinancial) : emptyFinancial,
    countDueRecurringExpenses().catch(() => 0),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">{canSeeFinancial ? "Resumen del negocio este mes" : "Pedidos y productos del negocio"}</p>
      </div>

      {dueRecurring > 0 && (
        <Link
          href="/admin/egresos"
          className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100 transition-colors"
        >
          <CalendarClock className="h-5 w-5 flex-shrink-0" />
          <span>
            {dueRecurring === 1
              ? "Hay 1 egreso fijo que toca pagar."
              : `Hay ${dueRecurring} egresos fijos que toca pagar.`}{" "}
            <span className="font-semibold underline">Revisar en Egresos</span>
          </span>
        </Link>
      )}

      {canSeeFinancial ? (
        <FinancialSummary data={financial} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <MetricCard
            title="Pedidos pendientes"
            value={String(data.pendingOrders)}
            subtitle="Por atender"
            icon={ClipboardList}
            color="yellow"
          />
          <MetricCard
            title="Pedidos en proceso"
            value={String(data.inProgressOrders)}
            subtitle="En preparación"
            icon={ShoppingBag}
            color="cyan"
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ventas recientes */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ventas recientes</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentSales.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Sin ventas registradas</p>
            ) : (
              <div className="space-y-3">
                {data.recentSales.map((sale) => {
                  const statusInfo = statusLabels[sale.status] ?? statusLabels.PENDING;
                  return (
                    <div key={sale.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{sale.clientName}</p>
                        <p className="text-xs text-gray-400">{formatDate(sale.createdAt)}</p>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="text-sm font-bold text-gray-900">
                          {formatCurrency(Number(sale.totalAmount))}
                        </p>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusInfo.color}`}>
                          {statusInfo.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stock bajo */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Productos con stock bajo
            </CardTitle>
            <p className="text-xs text-gray-500">Productos activos con {LOW_STOCK_THRESHOLD} unidades o menos</p>
          </CardHeader>
          <CardContent>
            {!data.lowStock ? (
              <p className="text-sm text-gray-400 text-center py-4">No se pudo consultar el stock</p>
            ) : data.lowStock.total === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">
                Ningún producto tiene stock bajo
              </p>
            ) : (
              <div className="space-y-2">
                {data.lowStock.products.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <Badge
                      variant="outline"
                      className={p.available <= 0 ? "text-red-600 border-red-200" : "text-amber-600 border-amber-200"}
                    >
                      {stockLabel(p.available)}
                    </Badge>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1 text-sm">
                  <span className="text-gray-500">
                    {data.lowStock.total > data.lowStock.products.length &&
                      `y ${data.lowStock.total - data.lowStock.products.length} más`}
                  </span>
                  <Link href="/admin/inventario" className="text-rose-600 hover:underline">
                    Ver inventario
                  </Link>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

"use server";

import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireBusiness } from "@/lib/require-auth";
import { LOW_STOCK_THRESHOLD } from "@/lib/low-stock";
import { availableStock, stockInclude } from "@/lib/stock";

// Productos con stock bajo que se listan en el dashboard; del resto solo se dice cuántos son
const LOW_STOCK_SHOWN = 10;

async function getMonthlyData(businessId: string, year: number) {
  const months = [];
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  for (let i = 0; i < 12; i++) {
    const start = new Date(Date.UTC(year, i, 1));
    const end = new Date(Date.UTC(year, i + 1, 0, 23, 59, 59, 999));

    const [salesAgg, expensesAgg, purchasesAgg] = await Promise.all([
      prisma.sale.aggregate({
        where: { businessId, createdAt: { gte: start, lte: end }, status: { not: "CANCELLED" } },
        _sum: { totalAmount: true },
      }),
      prisma.expense.aggregate({
        where: { businessId, expenseDate: { gte: start, lte: end } },
        _sum: { amount: true },
      }),
      prisma.purchase.aggregate({
        where: { businessId, purchaseDate: { gte: start, lte: end } },
        _sum: { totalAmount: true },
      }),
    ]);

    months.push({
      month: monthNames[i],
      sales: Number(salesAgg._sum.totalAmount ?? 0),
      expenses: Number(expensesAgg._sum.amount ?? 0) + Number(purchasesAgg._sum.totalAmount ?? 0),
    });
  }

  return months;
}

async function getBusinessLineDistribution(businessId: string) {
  const sales = await prisma.sale.findMany({
    where: { businessId, status: { not: "CANCELLED" } },
    select: { businessLine: true, totalAmount: true },
  });

  const distribution: Record<string, number> = {
    PERSONALIZACION: 0,
    ARREGLOS: 0,
    IMPRESIONES: 0,
    OTRO: 0,
  };

  sales.forEach((sale) => {
    const line = sale.businessLine || "OTRO";
    distribution[line] = (distribution[line] || 0) + Number(sale.totalAmount || 0);
  });

  return Object.entries(distribution)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value }));
}

async function getYearlySummaryData(businessId: string, year: number) {
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

  const [sales, expenses, purchases, investments] = await Promise.all([
    prisma.sale.findMany({
      where: { businessId, createdAt: { gte: yearStart, lte: yearEnd }, status: { not: "CANCELLED" } },
      select: { createdAt: true, totalAmount: true },
    }),
    prisma.expense.findMany({
      where: { businessId, expenseDate: { gte: yearStart, lte: yearEnd } },
      select: { expenseDate: true, amount: true },
    }),
    prisma.purchase.findMany({
      where: { businessId, purchaseDate: { gte: yearStart, lte: yearEnd } },
      select: { purchaseDate: true, totalAmount: true },
    }),
    prisma.investment.findMany({
      where: { businessId, purchaseDate: { gte: yearStart, lte: yearEnd } },
      select: { purchaseDate: true, amount: true },
    }),
  ]);

  return monthNames.map((month, i) => {
    const income = sales
      .filter((s) => new Date(s.createdAt).getUTCMonth() === i)
      .reduce((sum, s) => sum + Number(s.totalAmount), 0);

    const expensesTotal = expenses
      .filter((e) => new Date(e.expenseDate).getUTCMonth() === i)
      .reduce((sum, e) => sum + Number(e.amount), 0);

    const purchasesTotal = purchases
      .filter((p) => new Date(p.purchaseDate).getUTCMonth() === i)
      .reduce((sum, p) => sum + Number(p.totalAmount), 0);

    const investmentsTotal = investments
      .filter((inv) => new Date(inv.purchaseDate).getUTCMonth() === i)
      .reduce((sum, inv) => sum + Number(inv.amount), 0);

    return {
      month,
      income,
      expenses: expensesTotal + purchasesTotal,
      investments: investmentsTotal,
    };
  });
}

// Ventas totales, gastos, margen y gráficas: solo el dueño y el contador (US-62).
export async function getFinancialDashboard() {
  const { businessId } = await requireBusiness([UserRole.ADMIN, UserRole.ACCOUNTANT]);
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const year = now.getUTCFullYear();

  const [salesThisMonth, totalSales, purchasesThisMonth, expensesThisMonth, monthlyData, businessLineData, yearlySummaryData] =
    await Promise.all([
      prisma.sale.aggregate({
        where: { businessId, createdAt: { gte: startOfMonth }, status: { not: "CANCELLED" } },
        _sum: { totalAmount: true },
        _count: true,
      }),
      prisma.sale.aggregate({
        where: { businessId, status: { not: "CANCELLED" } },
        _sum: { totalAmount: true },
        _count: true,
      }),
      prisma.purchase.aggregate({
        where: { businessId, purchaseDate: { gte: startOfMonth } },
        _sum: { totalAmount: true },
        _count: true,
      }),
      prisma.expense.aggregate({
        where: { businessId, expenseDate: { gte: startOfMonth } },
        _sum: { amount: true },
        _count: true,
      }),
      getMonthlyData(businessId, year),
      getBusinessLineDistribution(businessId),
      getYearlySummaryData(businessId, year).catch(() => []),
    ]);

  return { salesThisMonth, totalSales, purchasesThisMonth, expensesThisMonth, monthlyData, businessLineData, yearlySummaryData };
}

// Productos activos con LOW_STOCK_THRESHOLD unidades o menos, del más urgente al menos (US-37).
// Los que no tienen artículo de inventario (arreglos, servicios) no llevan stock y no cuentan.
async function getLowStock(businessId: string) {
  const products = await prisma.product.findMany({
    where: { businessId, isActive: true, inventoryItemId: { not: null } },
    select: { id: true, name: true, inventoryItem: { select: stockInclude } },
  });
  const low = products
    .flatMap(({ id, name, inventoryItem }) => (inventoryItem ? [{ id, name, available: availableStock(inventoryItem) }] : []))
    .filter((p) => p.available <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.available - b.available || a.name.localeCompare(b.name, "es"));
  return { total: low.length, products: low.slice(0, LOW_STOCK_SHOWN) };
}

// Pedidos por atender, ventas recientes y stock: todos los roles del negocio (US-62).
export async function getOperationalDashboard() {
  const { businessId } = await requireBusiness([UserRole.ADMIN, UserRole.SECRETARY, UserRole.ACCOUNTANT]);

  const [pendingOrders, inProgressOrders, lowStock, recentSales] = await Promise.all([
    prisma.sale.count({ where: { businessId, status: "PENDING" } }),
    prisma.sale.count({ where: { businessId, status: "IN_PROGRESS" } }),
    // Si falla solo el stock, los pedidos y las ventas se siguen mostrando
    getLowStock(businessId).catch(() => null),
    prisma.sale.findMany({
      where: { businessId },
      select: { id: true, clientName: true, createdAt: true, totalAmount: true, status: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  return { pendingOrders, inProgressOrders, lowStock, recentSales };
}

import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/require-auth";
import { canSeeFinancials } from "@/lib/roles";

// Lleva al dashboard a quien no puede usar esta sección, en vez de mostrarle un error (US-77).
// La protección de los datos sigue en cada Server Action.
export default async function InversionesLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireBusiness();
  if (!canSeeFinancials(role)) redirect("/admin");
  return children;
}

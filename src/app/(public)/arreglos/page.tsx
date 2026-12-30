export const dynamic = "force-dynamic";

import TechniqueProducts from "@/components/public/TechniqueProducts";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function ArreglosPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-fuchsia-deep hover:underline mb-4">
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-ink">
          Arreglos
        </h1>
        <p className="text-ink/70 mt-2">
          Servicios especiales de grabado y bordado para tus proyectos
        </p>
      </div>

      <TechniqueProducts
        techniques={["GRABADO", "BORDADO"]}
        emptyIcon="💐"
        emptyMessage="No hay arreglos disponibles."
      />
    </div>
  );
}

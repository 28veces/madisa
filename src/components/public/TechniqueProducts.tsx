import { Suspense } from "react";
import type { Technique } from "@prisma/client";
import { getPublicProducts } from "@/actions/products";
import { availableStock } from "@/lib/stock";
import ProductCard from "@/components/public/ProductCard";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  techniques: Technique[];
  emptyIcon: string;
  emptyMessage: string;
}

function ProductGridSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-3xl bg-white p-3">
          <Skeleton className="aspect-square rounded-2xl bg-blush-deep" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

async function ProductGrid({ techniques, emptyIcon, emptyMessage }: Props) {
  const products = await getPublicProducts(undefined, undefined, techniques).catch(() => []);

  if (products.length === 0) {
    return (
      <div className="text-center py-16 px-4 rounded-3xl bg-white ring-1 ring-blush-deep text-ink/65">
        <p className="text-4xl mb-4">{emptyIcon}</p>
        <p className="font-bold text-ink">{emptyMessage}</p>
        <p className="text-sm mt-1">Pronto habrá nuevos productos disponibles.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {products.map((p) => (
        <ProductCard
          key={p.id}
          id={p.id}
          name={p.name}
          description={p.description}
          category={p.category}
          technique={p.technique}
          material={p.material}
          basePrice={Number(p.basePrice)}
          imageUrl={p.imageUrl ?? p.inventoryItem?.imageUrl}
          availableStock={p.inventoryItem ? availableStock(p.inventoryItem) : undefined}
          allowBackorder={p.allowBackorder}
          backorderLimit={p.backorderLimit}
        />
      ))}
    </div>
  );
}

// Productos del sitio público de una o varias técnicas, para las páginas de servicio (US-72)
export default function TechniqueProducts(props: Props) {
  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <ProductGrid {...props} />
    </Suspense>
  );
}

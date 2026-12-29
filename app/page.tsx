"use client";

import { useEffect, useState } from "react";
import CatalogPortal from "@/components/CatalogPortal";

export default function HomePage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#060912] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
          <div className="text-xs font-mono text-slate-400 tracking-wider">
            INITIALIZING FFDB ENGINE...
          </div>
        </div>
      </div>
    );
  }

  return <CatalogPortal />;
}

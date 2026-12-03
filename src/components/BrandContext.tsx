"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Brand } from "@/types/social";

interface BrandContextValue {
  brands: Brand[];
  activeBrand: Brand | null;
  activeBrandId: string | null;
  setActiveBrandId: (id: string) => void;
  refreshBrands: () => Promise<void>;
  loading: boolean;
  schemaMissing: boolean;
}

const BrandContext = createContext<BrandContextValue>({
  brands: [],
  activeBrand: null,
  activeBrandId: null,
  setActiveBrandId: () => {},
  refreshBrands: async () => {},
  loading: true,
  schemaMissing: false,
});

const STORAGE_KEY = "growvia_active_brand_id";

export function BrandProvider({ children }: { children: React.ReactNode }) {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [activeBrandId, setActiveBrandIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);

  const refreshBrands = useCallback(async () => {
    try {
      const res = await fetch("/api/social/brands");
      if (res.status === 401) {
        setBrands([]);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        if (
          typeof json.error === "string" &&
          (json.error.includes("does not exist") ||
            json.error.includes("schema cache"))
        ) {
          setSchemaMissing(true);
        }
        setBrands([]);
        return;
      }

      setSchemaMissing(false);
      const list: Brand[] = Array.isArray(json.brands) ? json.brands : [];
      setBrands(list);

      const savedId =
        typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;

      if (savedId && list.some((b) => b.id === savedId)) {
        setActiveBrandIdState(savedId);
      } else if (list.length > 0) {
        setActiveBrandIdState(list[0].id);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(STORAGE_KEY, list[0].id);
        }
      } else {
        setActiveBrandIdState(null);
      }
    } catch {
      // ignore on unauthenticated / offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshBrands();
  }, [refreshBrands]);

  const setActiveBrandId = useCallback((id: string) => {
    setActiveBrandIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const activeBrand =
    brands.find((b) => b.id === activeBrandId) ?? brands[0] ?? null;

  return (
    <BrandContext.Provider
      value={{
        brands,
        activeBrand,
        activeBrandId: activeBrand?.id ?? null,
        setActiveBrandId,
        refreshBrands,
        loading,
        schemaMissing,
      }}
    >
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  return useContext(BrandContext);
}


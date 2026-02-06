"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TABLE_LIMIT_OPTIONS, type SelectOption } from "@/lib/sembako";

type FilterPanelProps = {
  initialDate: string;
  initialVariant: string;
  initialProvince: string;
  initialLimit: string;
  variants: SelectOption[];
  provinces: SelectOption[];
};

export function FilterPanel({
  initialDate,
  initialVariant,
  initialProvince,
  initialLimit,
  variants,
  provinces,
}: FilterPanelProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [date, setDate] = useState(initialDate);
  const [variant, setVariant] = useState(initialVariant);
  const [province, setProvince] = useState(initialProvince);
  const [limit, setLimit] = useState(initialLimit);
  const [variantItems, setVariantItems] = useState(variants);
  const [provinceItems, setProvinceItems] = useState(provinces);
  const [isLoadingOptions, setIsLoadingOptions] = useState(
    variants.length === 0 || provinces.length === 0
  );
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const variantOptions = useMemo(
    () => [{ value: "all", label: "Semua Varian" }, ...variantItems],
    [variantItems]
  );
  const provinceOptions = useMemo(
    () => [{ value: "all", label: "Semua Provinsi" }, ...provinceItems],
    [provinceItems]
  );

  useEffect(() => {
    if (!date) return;

    let cancelled = false;
    const controller = new AbortController();

    const loadOptions = async () => {
      setIsLoadingOptions(true);
      setOptionsError(null);

      try {
        const response = await fetch(
          `/api/sembako/options?tanggal=${encodeURIComponent(date)}`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Gagal memuat opsi filter.");
        }

        const data = (await response.json()) as {
          variants?: SelectOption[];
          provinces?: SelectOption[];
        };

        if (cancelled) return;

        const nextVariants = data.variants ?? [];
        const nextProvinces = data.provinces ?? [];

        setVariantItems(nextVariants);
        setProvinceItems(nextProvinces);

        setVariant((current) =>
          current === "all" || nextVariants.some((item) => item.value === current)
            ? current
            : "all"
        );
        setProvince((current) =>
          current === "all" || nextProvinces.some((item) => item.value === current)
            ? current
            : "all"
        );
      } catch (error) {
        if (controller.signal.aborted || cancelled) return;

        setVariantItems([]);
        setProvinceItems([]);
        setVariant("all");
        setProvince("all");
        setOptionsError(
          error instanceof Error ? error.message : "Gagal memuat opsi filter."
        );
      } finally {
        if (!cancelled) {
          setIsLoadingOptions(false);
        }
      }
    };

    void loadOptions();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [date]);

  const submitFilters = () => {
    const params = new URLSearchParams();
    params.set("tanggal", date || initialDate);
    params.set("variant", variant);
    params.set("provinsi", province);
    params.set("limit", limit);
    params.set("page", "1");

    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const resetFilters = () => {
    startTransition(() => {
      router.push(
        `${pathname}?tanggal=${initialDate}&variant=all&provinsi=all&limit=${initialLimit}&page=1`
      );
      setDate(initialDate);
      setVariant("all");
      setProvince("all");
      setLimit(initialLimit);
    });
  };

  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-5">
      <div className="space-y-2">
        <Label htmlFor="tanggal">Tanggal</Label>
        <Input
          id="tanggal"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          disabled={isPending}
        />
      </div>
      <div className="space-y-2">
        <Label>Varian</Label>
        <Select
          value={variant}
          onValueChange={setVariant}
          disabled={isPending || isLoadingOptions}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Pilih varian" />
          </SelectTrigger>
          <SelectContent>
            {variantOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Provinsi</Label>
        <Select
          value={province}
          onValueChange={setProvince}
          disabled={isPending || isLoadingOptions}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Pilih provinsi" />
          </SelectTrigger>
          <SelectContent>
            {provinceOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Jumlah Data</Label>
        <Select value={limit} onValueChange={setLimit} disabled={isPending}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Pilih jumlah" />
          </SelectTrigger>
          <SelectContent>
            {TABLE_LIMIT_OPTIONS.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-end gap-2">
        <Button
          type="button"
          onClick={submitFilters}
          className="flex-1"
          disabled={isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Memuat
            </>
          ) : (
            "Terapkan"
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={resetFilters}
          disabled={isPending}
        >
          Reset
        </Button>
      </div>
      <div className="md:col-span-5">
        {isLoadingOptions ? (
          <p className="text-xs text-muted-foreground">Memuat opsi varian dan provinsi...</p>
        ) : optionsError ? (
          <p className="text-xs text-destructive">{optionsError}</p>
        ) : null}
      </div>
    </div>
  );
}

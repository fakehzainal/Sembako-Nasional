import { unstable_cache } from "next/cache";
import { cache } from "react";

const API_BASE_URL =
  "https://api-sp2kp.kemendag.go.id/report/api/average-price-public";
const OPTIONS_PAGE_SIZE = 1000;
const REVALIDATE_SECONDS = 15 * 60;
export const TABLE_LIMIT_OPTIONS = [10, 20, 50] as const;
const DEFAULT_TABLE_LIMIT = 20;

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

type ApiCommodity = {
  nama?: string;
};

type ApiUnit = {
  display?: string;
};

type ApiVariant = {
  nama?: string;
  satuan?: ApiUnit | null;
};

type ApiRow = {
  id?: number;
  tanggal?: string;
  kode_provinsi?: string;
  nama_provinsi?: string;
  komoditas?: ApiCommodity | null;
  variant_id?: number;
  variant?: ApiVariant | null;
  harga?: number;
  harga_nasional?: number;
  harga_provinsi?: number;
};

type ApiResponse = {
  data?: ApiRow[];
  totalCount?: number;
  meta?: {
    page?: number;
    last_page?: number;
    total?: number;
  };
};

type FetchPageOptions = {
  date: string;
  page: number;
  take: number;
  variantId: string;
  provinceCode: string;
};

export type SelectOption = {
  value: string;
  label: string;
};

export type SembakoRow = {
  id: string;
  date: string;
  provinceCode: string;
  provinceName: string;
  variantId: string;
  variantName: string;
  commodityName: string;
  unitName: string;
  price: number;
  provincePrice: number;
  nationalPrice: number;
};

export type SembakoFilterOptions = {
  variants: SelectOption[];
  provinces: SelectOption[];
};

export type SembakoTableData = {
  rows: SembakoRow[];
  page: number;
  lastPage: number;
  totalCount: number;
};

function isValidDateInput(value?: string): value is string {
  if (!value) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime());
}

export function getDefaultDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function resolveDateParam(value?: string): string {
  return isValidDateInput(value) ? value : getDefaultDate();
}

export function resolveFilterParam(value?: string) {
  if (!value) return "all";
  return /^\d+$/.test(value) ? value : "all";
}

export function resolvePageParam(value?: string) {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function resolveLimitParam(value?: string) {
  if (!value) return DEFAULT_TABLE_LIMIT;
  const parsed = Number.parseInt(value, 10);
  return TABLE_LIMIT_OPTIONS.includes(parsed as (typeof TABLE_LIMIT_OPTIONS)[number])
    ? parsed
    : DEFAULT_TABLE_LIMIT;
}

function normalizeNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

function buildUrl({ date, page, take, variantId, provinceCode }: FetchPageOptions) {
  const skip = Math.max(0, (page - 1) * take);
  const params = new URLSearchParams({
    level: "1",
    tanggal: date,
    take: String(take),
    skip: String(skip),
    variant_id: variantId,
  });

  if (provinceCode !== "all") {
    params.set("kode_provinsi", provinceCode);
  }

  return `${API_BASE_URL}?${params.toString()}`;
}

async function fetchApiPage(options: FetchPageOptions) {
  const response = await fetch(buildUrl(options), {
    next: { revalidate: REVALIDATE_SECONDS },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data API (status ${response.status})`);
  }

  return (await response.json()) as ApiResponse;
}

function normalizeRows(items: ApiRow[]) {
  return items.map((item, index) => {
    const variantId =
      typeof item.variant_id === "number"
        ? String(item.variant_id)
        : "unknown-variant";
    const provinceCode = item.kode_provinsi?.trim() || "unknown-province";
    const unitName = item.variant?.satuan?.display?.trim() || "Satuan";

    return {
      id: item.id ? String(item.id) : `${variantId}-${provinceCode}-${index}`,
      date: item.tanggal?.slice(0, 10) || "",
      provinceCode,
      provinceName: item.nama_provinsi?.trim() || "Tanpa Provinsi",
      variantId,
      variantName: item.variant?.nama?.trim() || "Tanpa Varian",
      commodityName: item.komoditas?.nama?.trim() || "-",
      unitName,
      price: normalizeNumber(item.harga),
      provincePrice: normalizeNumber(item.harga_provinsi),
      nationalPrice: normalizeNumber(item.harga_nasional),
    } satisfies SembakoRow;
  });
}

function buildSelectOptions(rows: SembakoRow[]): SembakoFilterOptions {
  const variantMap = new Map<string, string>();
  const provinceMap = new Map<string, string>();

  for (const row of rows) {
    if (!variantMap.has(row.variantId)) {
      variantMap.set(row.variantId, row.variantName);
    }
    if (!provinceMap.has(row.provinceCode)) {
      provinceMap.set(row.provinceCode, row.provinceName);
    }
  }

  const variants = [...variantMap.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "id-ID"));

  const provinces = [...provinceMap.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "id-ID"));

  return { variants, provinces };
}

const getFilterOptionsCached = unstable_cache(
  async (date: string): Promise<SembakoFilterOptions> => {
    const firstPage = await fetchApiPage({
      date,
      page: 1,
      take: OPTIONS_PAGE_SIZE,
      variantId: "all",
      provinceCode: "all",
    });

    const firstRows = firstPage.data ?? [];
    const lastPage = Math.max(1, firstPage.meta?.last_page ?? 1);
    let allRows = firstRows;

    if (lastPage > 1) {
      const pages = await Promise.all(
        Array.from({ length: lastPage - 1 }, (_, index) =>
          fetchApiPage({
            date,
            page: index + 2,
            take: OPTIONS_PAGE_SIZE,
            variantId: "all",
            provinceCode: "all",
          })
        )
      );

      allRows = allRows.concat(...pages.map((page) => page.data ?? []));
    }

    return buildSelectOptions(normalizeRows(allRows));
  },
  ["sembako-filter-options"],
  { revalidate: REVALIDATE_SECONDS }
);

export async function getSembakoFilterOptions(date: string) {
  return getFilterOptionsCached(date);
}

export const getSembakoTableData = cache(
  async ({
    date,
    page,
    take,
    variantId,
    provinceCode,
  }: {
    date: string;
    page: number;
    take: number;
    variantId: string;
    provinceCode: string;
  }): Promise<SembakoTableData> => {
    const response = await fetchApiPage({
      date,
      page,
      take,
      variantId,
      provinceCode,
    });

    const rows = normalizeRows(response.data ?? []);

    const lastPage = Math.max(1, response.meta?.last_page ?? 1);
    const totalCount = Math.max(0, response.totalCount ?? response.meta?.total ?? rows.length);

    return {
      rows,
      page: Math.min(Math.max(page, 1), lastPage),
      lastPage,
      totalCount,
    };
  }
);

export function formatRupiah(value: number) {
  return rupiahFormatter.format(value);
}

import Link from "next/link";

import { FilterPanel } from "@/components/filter-panel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatRupiah,
  getDefaultDate,
  getSembakoFilterOptions,
  getSembakoTableData,
  resolveDateParam,
  resolveFilterParam,
  resolveLimitParam,
  resolvePageParam,
  type SembakoRow,
} from "@/lib/sembako";

type SearchParams = Record<string, string | string[] | undefined>;

type PageProps = {
  searchParams: Promise<SearchParams>;
};

function getSingleValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function matchFilterValue(value: string, list: string[]) {
  if (value === "all") return "all";
  return list.includes(value) ? value : "all";
}

function calculateAverage(rows: SembakoRow[]) {
  if (rows.length === 0) return 0;
  const total = rows.reduce((sum, row) => sum + row.price, 0);
  return total / rows.length;
}

function buildHref({
  date,
  variant,
  province,
  limit,
  page,
}: {
  date: string;
  variant: string;
  province: string;
  limit: number;
  page: number;
}) {
  const query = new URLSearchParams({
    tanggal: date,
    variant,
    provinsi: province,
    limit: String(limit),
    page: String(page),
  });

  return `/?${query.toString()}`;
}

type LoadedState = {
  status: "ready";
  requestedDate: string;
  defaultDate: string;
  variant: string;
  province: string;
  limit: number;
  options: Awaited<ReturnType<typeof getSembakoFilterOptions>>;
  tableData: Awaited<ReturnType<typeof getSembakoTableData>>;
  averagePagePrice: number;
  startRow: number;
  endRow: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  prevHref: string;
  nextHref: string;
};

type IdleState = {
  status: "idle";
  defaultDate: string;
};

type ErrorState = {
  status: "error";
  requestedDate: string;
  message: string;
};

async function loadPageData(
  params: SearchParams,
): Promise<LoadedState | IdleState | ErrorState> {
  const defaultDate = getDefaultDate();
  const requestedDateParam = getSingleValue(params.tanggal);

  if (!requestedDateParam) {
    return {
      status: "idle",
      defaultDate,
    };
  }

  const requestedDate = resolveDateParam(requestedDateParam);
  const requestedVariant = resolveFilterParam(getSingleValue(params.variant));
  const requestedProvince = resolveFilterParam(getSingleValue(params.provinsi));
  const requestedLimit = resolveLimitParam(getSingleValue(params.limit));
  const requestedPage = resolvePageParam(getSingleValue(params.page));

  try {
    const options = await getSembakoFilterOptions(requestedDate);
    const allowedVariants = options.variants.map((item) => item.value);
    const allowedProvinces = options.provinces.map((item) => item.value);

    const variant = matchFilterValue(requestedVariant, allowedVariants);
    const province = matchFilterValue(requestedProvince, allowedProvinces);

    let tableData = await getSembakoTableData({
      date: requestedDate,
      page: requestedPage,
      take: requestedLimit,
      variantId: variant,
      provinceCode: province,
    });

    if (tableData.lastPage > 0 && requestedPage > tableData.lastPage) {
      tableData = await getSembakoTableData({
        date: requestedDate,
        page: tableData.lastPage,
        take: requestedLimit,
        variantId: variant,
        provinceCode: province,
      });
    }

    const averagePagePrice = calculateAverage(tableData.rows);
    const startRow =
      tableData.totalCount === 0
        ? 0
        : (tableData.page - 1) * requestedLimit + 1;
    const endRow = Math.min(
      tableData.page * requestedLimit,
      tableData.totalCount,
    );
    const hasPrevPage = tableData.page > 1;
    const hasNextPage = tableData.page < tableData.lastPage;
    const prevHref = buildHref({
      date: requestedDate,
      variant,
      province,
      limit: requestedLimit,
      page: tableData.page - 1,
    });
    const nextHref = buildHref({
      date: requestedDate,
      variant,
      province,
      limit: requestedLimit,
      page: tableData.page + 1,
    });

    return {
      status: "ready",
      requestedDate,
      defaultDate,
      variant,
      province,
      limit: requestedLimit,
      options,
      tableData,
      averagePagePrice,
      startRow,
      endRow,
      hasPrevPage,
      hasNextPage,
      prevHref,
      nextHref,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kendala saat mengambil data dari server sumber.";

    return {
      status: "error",
      requestedDate,
      message,
    };
  }
}

export default async function Home({ searchParams }: PageProps) {
  const params = await searchParams;
  const state = await loadPageData(params);

  if (state.status === "idle") {
    return (
      <main className="min-h-screen bg-linear-to-b from-amber-50 via-white to-white px-4 py-8 md:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          <header className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              Cek Harga Sembako Nasional
            </h1>
          </header>

          <FilterPanel
            key={`idle-${state.defaultDate}`}
            initialDate={state.defaultDate}
            initialVariant="all"
            initialProvince="all"
            initialLimit="20"
            variants={[]}
            provinces={[]}
          />

          <Card>
            <CardContent className="pt-6">
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                Data belum ditampilkan. Isi tanggal/varian/provinsi, lalu tekan{" "}
                <span className="font-medium text-foreground">Terapkan</span>.
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="min-h-screen bg-linear-to-b from-amber-50 via-white to-white px-4 py-8 md:px-8">
        <div className="mx-auto w-full max-w-6xl">
          <Card>
            <CardHeader>
              <CardTitle>Data tidak tersedia</CardTitle>
              <CardDescription>
                Gagal memuat data harga sembako untuk tanggal{" "}
                {state.requestedDate}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{state.message}</p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-linear-to-b from-amber-50 via-white to-white px-4 py-8 md:px-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Cek Harga Sembako Nasional
          </h1>
        </header>

        <FilterPanel
          key={`${state.requestedDate}-${state.variant}-${state.province}-${state.limit}`}
          initialDate={state.requestedDate}
          initialVariant={state.variant}
          initialProvince={state.province}
          initialLimit={String(state.limit)}
          variants={state.options.variants}
          provinces={state.options.provinces}
        />

        <section className="grid gap-4 sm:grid-cols-3">
          <Card className="gap-2 py-4">
            <CardHeader className="px-4 pb-0">
              <CardDescription>Total Data Filter</CardDescription>
              <CardTitle className="text-2xl">
                {state.tableData.totalCount}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="gap-2 py-4">
            <CardHeader className="px-4 pb-0">
              <CardDescription>Data Halaman Ini</CardDescription>
              <CardTitle className="text-2xl">
                {state.tableData.rows.length}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="gap-2 py-4">
            <CardHeader className="px-4 pb-0">
              <CardDescription>Rata-Rata Harga</CardDescription>
              <CardTitle className="text-2xl">
                {formatRupiah(state.averagePagePrice)}
              </CardTitle>
            </CardHeader>
          </Card>
        </section>

        <Card className="gap-3">
          <CardHeader className="pb-0">
            <CardTitle>Daftar Harga</CardTitle>
            <CardDescription>
              Menampilkan data {state.startRow}-{state.endRow} dari total{" "}
              {state.tableData.totalCount} (halaman {state.tableData.page}/
              {state.tableData.lastPage}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state.tableData.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60">
                    <tr className="border-b">
                      <th className="px-3 py-2 text-right font-medium">
                        No
                      </th>
                      <th className="px-3 py-2 text-left font-medium">
                        Varian
                      </th>
                      <th className="px-3 py-2 text-left font-medium">
                        Komoditas
                      </th>
                      <th className="px-3 py-2 text-left font-medium">
                        Provinsi
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Harga
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Harga Provinsi
                      </th>
                      <th className="px-3 py-2 text-right font-medium">
                        Harga Nasional
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.tableData.rows.map((row, index) => (
                      <tr
                        key={row.id}
                        className="border-b last:border-b-0 hover:bg-muted/40"
                      >
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {state.startRow + index}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{row.variantName}</div>
                          <div className="text-xs text-muted-foreground">
                            {row.unitName}
                          </div>
                        </td>
                        <td className="px-3 py-2">{row.commodityName}</td>
                        <td className="px-3 py-2">{row.provinceName}</td>
                        <td className="px-3 py-2 text-right">
                          {formatRupiah(row.price)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatRupiah(row.provincePrice)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatRupiah(row.nationalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                Tidak ada data yang cocok dengan filter saat ini.
              </div>
            )}
          </CardContent>
          <CardFooter className="justify-between gap-2 border-t pt-4">
            {state.hasPrevPage ? (
              <Button asChild variant="outline">
                <Link href={state.prevHref}>Sebelumnya</Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                Sebelumnya
              </Button>
            )}
            <span className="text-sm text-muted-foreground">
              Halaman {state.tableData.page}/{state.tableData.lastPage}
            </span>
            {state.hasNextPage ? (
              <Button asChild variant="outline">
                <Link href={state.nextHref}>Berikutnya</Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                Berikutnya
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}

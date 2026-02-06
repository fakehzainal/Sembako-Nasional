import { NextResponse } from "next/server";

import { getSembakoFilterOptions, resolveDateParam } from "@/lib/sembako";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedDate = resolveDateParam(searchParams.get("tanggal") ?? undefined);

  try {
    const options = await getSembakoFilterOptions(requestedDate);

    return NextResponse.json({
      tanggal: requestedDate,
      ...options,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengambil opsi filter dari sumber data.";

    return NextResponse.json({ message }, { status: 500 });
  }
}


import "server-only";
import { NextResponse } from "next/server";

/** Error envelope matching the original API: { code } with HTTP status. */
export const fail = (status: number, code: string) => NextResponse.json({ code }, { status });

// Build flavour. `NEXT_PUBLIC_STATIC=1` produces a static export (GitHub Pages):
// no API routes, so accounts, live boards and the AI coach are switched off and
// all progress stays in localStorage.
export const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** Prefix a /public asset path for raw fetches (next/link handles basePath itself). */
export const asset = (p: string) => `${BASE_PATH}${p}`;

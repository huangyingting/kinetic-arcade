import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { z } from "zod";
import { WEIGHT_MAX, WEIGHT_MIN } from "@/games/catalog";
import { db, schema } from "@/lib/db";

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
    : undefined;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: google,
  user: {
    additionalFields: {
      weightKg: { type: "number", required: false, defaultValue: 70, input: true, validator: { input: z.number().int().min(WEIGHT_MIN).max(WEIGHT_MAX) } },
    },
  },
  databaseHooks: {
    // Names show on public leaderboards: trim and cap them server-side too.
    user: {
      create: { before: async (u) => ({ data: { ...u, name: cleanName(u.name, u.email) } }) },
      update: { before: async (u) => ({ data: typeof u.name === "string" ? { ...u, name: cleanName(u.name) } : u }) },
    },
  },
  plugins: [nextCookies()],
});

function cleanName(name: string, email?: string) {
  const n = name.replace(/\s+/g, " ").trim().slice(0, 24);
  return n || email?.split("@")[0].slice(0, 24) || "Player";
}

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

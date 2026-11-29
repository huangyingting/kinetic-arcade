"use client";
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { STATIC } from "@/lib/site";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ user: { weightKg: { type: "number", required: false } } })],
});

type Session = ReturnType<typeof authClient.useSession>;
const noSession = { data: null, isPending: false, error: null, refetch: async () => {} } as unknown as Session;
/** Session hook; a static (GitHub Pages) build has no auth server, so it is always signed out. */
export const useSession: () => Session = STATIC ? () => noSession : authClient.useSession;

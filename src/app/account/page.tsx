import type { Metadata } from "next";
import { AccountView } from "./AccountView";
import { ServerOnly } from "@/components/ServerOnly";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default function AccountPage() {
  return <main className="mx-auto max-w-7xl px-5 py-12"><ServerOnly feature="Accounts and the dashboard"><AccountView /></ServerOnly></main>;
}

import type { Metadata } from "next";
import { AccountView } from "./AccountView";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

export default function AccountPage() {
  return <main className="mx-auto max-w-4xl px-5 py-10"><AccountView /></main>;
}

import type { Metadata } from "next";
import { DeviceCheck } from "./DeviceCheck";

export const metadata: Metadata = { title: "Device check", description: "One-minute check of camera, light, standing spot and computer speed." };

export default function CheckPage() {
  return <main className="mx-auto max-w-3xl px-5 py-10"><DeviceCheck /></main>;
}

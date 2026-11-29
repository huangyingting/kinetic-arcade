import type { Metadata } from "next";
import { DeviceCheck } from "./DeviceCheck";

export const metadata: Metadata = { title: "Setup check", description: "30-second check of camera, lighting, play space and tracking speed." };

export default function CheckPage() {
  return <main className="mx-auto max-w-6xl px-5 py-14"><DeviceCheck /></main>;
}

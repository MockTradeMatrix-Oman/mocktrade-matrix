import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not found — MockTrade Matrix",
  robots: { index: false, follow: false },
};

export default function DevelopersPage() {
  // The team page is retired for now. Keep the old URL from shipping.
  notFound();
}

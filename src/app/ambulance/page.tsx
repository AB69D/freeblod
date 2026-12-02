import type { Metadata } from "next";
import { Suspense } from "react";
import { AmbulancePageClient } from "@/components/Ambulance";

export const metadata: Metadata = { title: "অ্যাম্বুলেন্স | Free Blood Bank", description: "জেলা ও উপজেলা অনুযায়ী অ্যাম্বুলেন্সের তালিকা ও ফোন নম্বর" };

export default function AmbulancePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">🚑 অ্যাম্বুলেন্স</h1>
      <p className="mb-5 text-sm text-gray-500">জেলা বাছুন — জেলার সব অ্যাম্বুলেন্স দেখাবে। উপজেলা বাছলে শুধু ঐ উপজেলার অ্যাম্বুলেন্স দেখাবে।</p>
      <Suspense><AmbulancePageClient /></Suspense>
    </div>
  );
}

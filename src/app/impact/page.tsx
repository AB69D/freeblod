import type { Metadata } from "next";
import { ImpactView } from "@/components/SmartInbox";

export const metadata: Metadata = { title: "সামাজিক প্রভাব | Free Blood Bank" };

export default function ImpactPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">রক্তদানের সামাজিক প্রভাব</h1>
      <p className="mb-5 text-sm text-gray-500">Free Blood Bank প্ল্যাটফর্ম এ পর্যন্ত কী অর্জন করেছে — শুধু সামগ্রিক সংখ্যা, কোনো ব্যক্তিগত তথ্য নয়।</p>
      <ImpactView />
    </div>
  );
}

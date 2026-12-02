import type { Metadata } from "next";
import { MapPageClient } from "./client";

export const metadata: Metadata = { title: "ডোনার ম্যাপ | Free Blood Bank", description: "থানা অনুযায়ী রক্তদাতার সংখ্যা ম্যাপে দেখুন" };

export default function MapPage() {
  return <MapPageClient />;
}

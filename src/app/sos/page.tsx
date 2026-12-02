import type { Metadata } from "next";
import { SosFinder } from "@/components/SosFinder";

export const metadata: Metadata = { title: "SOS জরুরি রক্ত খোঁজ | Free Blood Bank", description: "কাছের থানার প্রস্তুত রক্তদাতা দ্রুত খুঁজুন" };

export default function SosPage() {
  return <SosFinder />;
}

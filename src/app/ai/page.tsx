import type { Metadata } from "next";
import AiChat from "@/components/AiChat";

export const metadata: Metadata = { title: "এআই সহায়ক | Free Blood Bank" };

export default function AiPage() {
  return <AiChat />;
}

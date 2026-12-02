import HomeContent from "@/components/HomeContent";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", name: "Free Blood Bank", url: siteUrl, inLanguage: ["bn", "en"] },
      { "@type": "Organization", name: "Free Blood Bank", url: siteUrl, description: "Free blood donor directory for Bangladesh" },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <HomeContent />
    </>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="mb-2 text-5xl font-bold text-brand">404</p>
      <p className="mb-6 text-gray-500">পাতাটি পাওয়া যায়নি / Page not found</p>
      <Link href="/" className="btn">Home</Link>
    </div>
  );
}

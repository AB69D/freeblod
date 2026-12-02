export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10" aria-busy="true">
      <div className="mb-4 h-8 w-48 animate-pulse rounded bg-red-50" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-red-50" />)}
      </div>
    </div>
  );
}

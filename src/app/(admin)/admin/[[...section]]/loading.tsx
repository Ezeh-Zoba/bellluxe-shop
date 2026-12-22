// Shown inside the admin frame while a section loads its data, so the sidebar never disappears.
export default function Loading() {
  return <div role="status" aria-live="polite">
    <span className="sr-only">Loading…</span>
    <div aria-hidden="true">
      <div className="skeleton mb-6 h-12 w-64" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-28" />)}</div>
      <div className="skeleton mt-4 h-72" />
      <div className="skeleton mt-4 h-48" />
    </div>
  </div>
}

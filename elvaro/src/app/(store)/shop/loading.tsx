export default function Loading() {
  return (
    <div className="wrap py-10" role="status" aria-label="Loading">
      <div className="skeleton h-10 w-64" />
      <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton aspect-[9/10]" />)}</div>
    </div>
  );
}

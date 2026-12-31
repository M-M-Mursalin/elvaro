import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-8 text-center">
      <div><p className="eyebrow">404</p><h1 className="h2 mt-3">This piece is not here.</h1><p className="mt-3 text-muted">The page may have moved or been removed.</p>
        <div className="mt-8 flex justify-center gap-3"><Link href="/" className="btn">Home</Link><Link href="/shop" className="btn btn-outline">Shop</Link></div></div>
    </main>
  );
}

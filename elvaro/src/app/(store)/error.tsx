"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <div className="wrap py-24 text-center"><h1 className="h2">Something went wrong.</h1><p className="mt-3 text-muted">Please try again.</p><button className="btn mt-6" onClick={reset}>Try again</button></div>;
}

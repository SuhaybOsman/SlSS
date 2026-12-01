"use client";

/** Generic error boundary: never shows stack traces or internal messages. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong · Wax ayaa khaldamay</h1>
      <p className="text-sm text-muted">Please try again. · Fadlan isku day mar kale.</p>
      <button type="button" onClick={reset} className="rounded-lg bg-brand-700 px-4 py-2 text-sm text-white">
        Try again · Isku day
      </button>
    </div>
  );
}

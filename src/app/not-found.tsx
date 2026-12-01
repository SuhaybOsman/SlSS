import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-medium text-brand-700">404</p>
      <h1 className="text-2xl font-semibold">Page not found · Bogga lama helin</h1>
      <Link href="/" className="text-sm text-brand-700 underline">
        Home · Bogga hore
      </Link>
    </div>
  );
}

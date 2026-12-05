import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-3 py-24 text-center">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="text-sm text-muted-foreground">This record does not exist or is not yours.</p>
      <Link href="/dashboard" className="text-sm text-primary hover:underline">Back to the dashboard</Link>
    </div>
  );
}

import Link from "next/link";
import { NavShellPublic } from "@/components/layout/nav-shell";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <NavShellPublic />
      <main className="flex flex-1 flex-col items-center justify-center p-24">
        <h1 className="text-4xl font-bold">SupplyWise</h1>
        <p className="mt-4 text-muted-foreground">
          AI-Powered Inventory Intelligence Platform
        </p>
        <div className="mt-8 flex gap-4">
          <Link
            href="/sign-in"
            className="text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
          <Link
            href="/dashboard"
            className="text-primary underline-offset-4 hover:underline"
          >
            Dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}

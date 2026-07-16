import { NavShell } from "@/components/layout/nav-shell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-paper">
      <NavShell />
      <main className="container max-w-7xl mx-auto px-4 md:px-8 py-8 animate-fade-in">
        {children}
      </main>
    </div>
  );
}

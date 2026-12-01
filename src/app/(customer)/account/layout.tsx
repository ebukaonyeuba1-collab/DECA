import Link from "next/link";
import { requireRole } from "@/server/auth/session";
import { signOut } from "@/server/auth/actions";
import { Button } from "@/components/ui/button";
import { CustomerNav } from "@/components/customer/nav";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["customer"]);
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3"><Link href="/" className="font-extrabold text-forest">DECA</Link>
          <form action={signOut} className="flex items-center gap-3"><Link href="/explore" className="hidden text-sm font-bold text-forest sm:inline">Explore professionals</Link><span className="hidden text-sm text-ink-muted md:inline">{user.fullName || user.email}</span><Button size="sm" variant="secondary">Sign out</Button></form></div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-16"><CustomerNav />{children}</main>
    </div>
  );
}

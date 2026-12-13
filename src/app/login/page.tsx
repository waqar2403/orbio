import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrbioLogo } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-muted/40 px-5 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(37,99,235,0.16)_1.2px,transparent_1.7px)] [background-size:18px_18px] [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_70%)]"
      />
      <div className="relative grid w-full max-w-sm gap-8">
        <Link href="/" className="justify-self-center rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none" aria-label="Orbio home">
          <OrbioLogo />
        </Link>
        <section className="rounded-2xl border bg-background p-6 shadow-[0_1px_2px_rgba(3,7,18,0.04),0_12px_32px_-12px_rgba(3,7,18,0.12)] sm:p-8">
          <Suspense fallback={<Skeleton className="h-80 w-full" />}>
            <LoginForm />
          </Suspense>
        </section>
        <p className="text-center text-xs text-muted-foreground">Research and posts stay private to your account.</p>
      </div>
    </main>
  );
}

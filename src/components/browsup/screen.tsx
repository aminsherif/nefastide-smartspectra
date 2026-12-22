import type { ReactNode } from "react";

export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-6 py-16">
      {children}
    </main>
  );
}

export function Wordmark() {
  return (
    <p className="text-xs font-medium tracking-[0.22em] text-[#e7c27a] uppercase">
      Face practice mirror
    </p>
  );
}

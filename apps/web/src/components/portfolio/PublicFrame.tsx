import { Brand } from "@/components/shell/Brand";

import { LoginLink } from "./LoginLink";

/** For pages that open without an account. */
export function PublicFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background min-h-dvh px-4 md:px-8">
      <header className="mx-auto flex h-16 max-w-293 items-center justify-between md:h-20">
        <Brand href="/" className="md:-ml-2" />
        <LoginLink />
      </header>
      <main className="mx-auto max-w-293 pb-16">{children}</main>
    </div>
  );
}

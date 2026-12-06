import Image from "next/image";
import Link from "next/link";
import { nav, site } from "@/lib/site";

import { Arrow, GitHubMark } from "./Marks";
import { ThemeToggle } from "./ThemeToggle";

async function getStars() {
  try {
    const res = await fetch(`https://api.github.com/repos/${site.repo}`, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 86400 },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stargazers_count?: number };
    return typeof data.stargazers_count === "number"
      ? data.stargazers_count
      : null;
  } catch {
    return null;
  }
}

export function Logo() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5"
      aria-label="Tutly home"
    >
      <span className="border-rule grid size-9 place-items-center rounded-xl border bg-white">
        <Image src="/logo.png" width={26} height={26} alt="" priority />
      </span>
      <span className="font-display text-[1.45rem] font-semibold tracking-tight">
        Tutly
      </span>
    </Link>
  );
}

export async function Nav() {
  const stars = await getStars();

  return (
    <header className="border-rule/70 bg-paper/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <a
        href="#main"
        className="bg-ink text-paper sr-only rounded-full px-4 py-2 focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
      >
        Skip to content
      </a>
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-10">
          <Logo />
          <nav aria-label="Primary" className="hidden lg:block">
            <ul className="text-ink-soft flex items-center gap-7 text-[0.9375rem] font-medium">
              {nav.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="hover:text-ink transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href={site.github}
            target="_blank"
            rel="noreferrer"
            className="border-rule text-ink-soft hover:text-ink hover:border-ink hidden h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors md:flex"
          >
            <GitHubMark />
            <span>Star</span>
            {stars !== null && stars >= 100 && (
              <span className="text-ink font-mono text-xs tabular-nums">
                {stars.toLocaleString("en-IN")}
              </span>
            )}
          </a>
          <ThemeToggle />
          <a
            href={site.signIn}
            className="hover:text-ink text-ink-soft hidden px-2 text-[0.9375rem] font-semibold transition-colors sm:block"
          >
            Sign in
          </a>
          <a href={site.contact} className="btn btn-primary hidden sm:flex">
            Talk to us
          </a>
          <button
            type="button"
            popoverTarget="site-menu"
            aria-label="Open menu"
            className="border-rule grid size-10 place-items-center rounded-full border lg:hidden"
          >
            <svg
              viewBox="0 0 20 20"
              width="18"
              height="18"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M3 7h14M3 13h14" />
            </svg>
          </button>
        </div>
      </div>

      <div
        id="site-menu"
        popover="auto"
        className="site-menu bg-paper text-ink border-rule inset-x-3 top-3 m-0 w-auto rounded-3xl border p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <span className="eyebrow">Menu</span>
          <button
            type="button"
            popoverTarget="site-menu"
            popoverTargetAction="hide"
            aria-label="Close menu"
            className="border-rule grid size-10 place-items-center rounded-full border"
          >
            <svg
              viewBox="0 0 20 20"
              width="16"
              height="16"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        <nav aria-label="Mobile">
          <ul className="mt-4">
            {nav.map((item) => (
              <li key={item.href} className="border-rule border-b">
                <a
                  href={item.href}
                  className="font-display flex items-center justify-between py-3.5 text-2xl"
                >
                  {item.label}
                  <Arrow className="text-pen" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-6 grid gap-3">
          <a href={site.contact} className="btn btn-primary">
            Talk to us about your cohort
          </a>
          <a href={site.signIn} className="btn btn-ghost">
            Sign in to Tutly
          </a>
          <a
            href={site.github}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost"
          >
            <GitHubMark /> View on GitHub
          </a>
        </div>
      </div>
    </header>
  );
}

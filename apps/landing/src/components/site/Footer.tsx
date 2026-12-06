import Link from "next/link";
import { site } from "@/lib/site";

import { Logo } from "./Nav";

const columns = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Playground and grading", href: "/#product" },
      { label: "Who it's for", href: "/#roles" },
      { label: "Hosted or self-hosted", href: "/#start" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "GitHub", href: site.github },
      { label: "Documentation", href: site.docs },
      { label: "MCP server", href: "/#open" },
      { label: "Service status", href: site.status },
    ],
  },
  {
    title: "Company",
    links: [
      { label: site.salesEmail, href: `mailto:${site.salesEmail}` },
      { label: site.supportEmail, href: `mailto:${site.supportEmail}` },
      { label: "Terms of Service", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
    ],
  },
];

const year = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="border-rule bg-paper-deep border-t">
      <div className="container grid gap-12 py-16 lg:grid-cols-[1.3fr_2fr]">
        <div>
          <Logo />
          <p className="text-ink-soft mt-5 max-w-sm leading-relaxed">
            The open-source platform for running a coding cohort: classes,
            test-graded assignments, mentor reviews and attendance.
          </p>
          <p className="text-ink-soft mt-4 text-sm">Hyderabad, India</p>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            {site.socials.map((s) => (
              <li key={s.label}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="link-underline"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {columns.map((col) => (
            <div key={col.title}>
              <h2 className="eyebrow">{col.title}</h2>
              <ul className="mt-4 space-y-3 text-[0.9375rem]">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("/") ? (
                      <Link
                        href={link.href}
                        className="text-ink-soft hover:text-ink transition-colors"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        className="text-ink-soft hover:text-ink break-words transition-colors"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-rule border-t">
        <div className="text-ink-soft container flex flex-col gap-2 py-6 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Tutly. Licensed under AGPL-3.0.</p>
          <p>Product views on this page are illustrations with sample data.</p>
        </div>
      </div>
    </footer>
  );
}

export const site = {
  name: "Tutly",
  url: "https://www.tutly.in",
  tagline: "Run your whole coding cohort in one place",
  description:
    "Tutly is the open-source platform for running a coding cohort end to end: live and recorded classes, a browser playground with test-graded assignments, mentor reviews, attendance and reports.",
  app: "https://learn.tutly.in",
  signIn: "https://learn.tutly.in/sign-in",
  docs: "https://docs.tutly.in",
  status: "https://tutly.statuspage.io",
  github: "https://github.com/TutlyLabs/Tutly",
  repo: "TutlyLabs/Tutly",
  salesEmail: "sales@tutly.in",
  supportEmail: "support@tutly.in",
  contact:
    "mailto:sales@tutly.in?subject=Tutly%20for%20our%20cohort&body=College%20or%20organisation%3A%0ACohort%20size%3A%0AWhat%20we%20teach%3A%0A",
  socials: [
    { label: "X", href: "https://x.com/tutlydotin" },
    { label: "LinkedIn", href: "https://www.linkedin.com/company/tutly/" },
    { label: "Instagram", href: "https://www.instagram.com/tutlydotin" },
    { label: "Telegram", href: "https://t.me/tutlydotin" },
  ],
} as const;

export const nav = [
  { label: "How it works", href: "/#how" },
  { label: "Product", href: "/#product" },
  { label: "Who it's for", href: "/#roles" },
  { label: "Open source", href: "/#open" },
  { label: "FAQ", href: "/#faq" },
] as const;

import type { Metadata } from "next";
import Image from "next/image";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Under maintenance",
  robots: { index: false },
};

export default function UnderMaintenance() {
  return (
    <section className="grain">
      <div className="container grid items-center gap-10 py-20 lg:grid-cols-2">
        <div>
          <p className="eyebrow">Under maintenance</p>
          <h1 className="display mt-4 text-5xl sm:text-7xl">
            We&apos;ll be back <em className="font-normal">shortly.</em>
          </h1>
          <p className="text-ink-soft mt-6 max-w-md text-lg leading-relaxed">
            Tutly is down for now and the team is working on it. Thank you for
            your patience.
          </p>
          <a
            href={site.status}
            className="btn btn-ghost mt-8"
            target="_blank"
            rel="noreferrer"
          >
            Check service status
          </a>
        </div>
        <Image
          src="/maintenance.svg"
          width={500}
          height={500}
          alt=""
          className="mx-auto"
        />
      </div>
    </section>
  );
}

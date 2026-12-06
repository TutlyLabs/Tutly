import { PhoneMock } from "@/components/mock/Phone";

const points = [
  [
    "Offline class videos",
    "Download a recording on campus Wi-Fi and watch it on the bus home.",
  ],
  [
    "Push notifications",
    "New classes, new assignments, reviews and replies to your doubts.",
  ],
  [
    "The same account",
    "Sign in once with fingerprint or face unlock and carry on from the web.",
  ],
];

export function Mobile() {
  return (
    <section
      aria-labelledby="mobile-title"
      className="bg-paper-deep border-rule border-y"
    >
      <div className="container grid items-center gap-14 py-24 sm:py-28 lg:grid-cols-[1fr_1.2fr]">
        <div className="reveal order-2 lg:order-1 lg:-rotate-3">
          <PhoneMock />
        </div>
        <div className="order-1 lg:order-2">
          <p className="eyebrow">Android and iOS</p>
          <h2 id="mobile-title" className="display mt-4 text-4xl sm:text-6xl">
            Most of your students will open it on a phone. It&apos;s built for
            that.
          </h2>
          <dl className="mt-10 max-w-xl">
            {points.map(([t, d]) => (
              <div
                key={t}
                className="border-rule grid gap-1 border-t py-5 sm:grid-cols-[12rem_1fr] sm:gap-6"
              >
                <dt className="font-semibold">{t}</dt>
                <dd className="text-ink-soft leading-relaxed">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

import { Closing } from "@/components/sections/Closing";
import { Faq, faqs } from "@/components/sections/Faq";
import { Hero } from "@/components/sections/Hero";
import { Loop } from "@/components/sections/Loop";
import { Mobile } from "@/components/sections/Mobile";
import { Open } from "@/components/sections/Open";
import { Product } from "@/components/sections/Product";
import { Roles } from "@/components/sections/Roles";
import { Stack } from "@/components/sections/Stack";
import { Start } from "@/components/sections/Start";
import { Students } from "@/components/sections/Students";
import { site } from "@/lib/site";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: site.name,
      url: site.url,
      logo: `${site.url}/logo.png`,
      email: site.salesEmail,
      sameAs: [site.github, ...site.socials.map((s) => s.href)],
    },
    {
      "@type": "SoftwareApplication",
      name: site.name,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, Android, iOS",
      description: site.description,
      url: site.url,
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Hero />
      <Stack />
      <Loop />
      <Product />
      <Students />
      <Roles />
      <Mobile />
      <Open />
      <Start />
      <Faq />
      <Closing />
    </>
  );
}

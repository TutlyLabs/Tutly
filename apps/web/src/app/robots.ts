import type { MetadataRoute } from "next";

/** Public profile pages stay out of search engines until opt-in ships. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/u/" }],
  };
}

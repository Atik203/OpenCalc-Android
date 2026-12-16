import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const SITE_URL = "https://opencalc-android.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/web/index.html`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];
}

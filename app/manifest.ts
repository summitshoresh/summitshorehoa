import type { MetadataRoute } from "next";
import { BRAND_NAVY } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Summit Shores HOA",
    short_name: "Summit Shores",
    description: "Private portal for Summit Shores homeowners and board members.",
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND_NAVY,
    theme_color: BRAND_NAVY,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Inbox", url: "/messages" },
      { name: "Announcements", url: "/announcements" },
      { name: "Calendar", url: "/calendar" },
    ],
  };
}

import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_URL } from "@/lib/site";

const SITE_NAME = "NAUTIKOS";
const SITE_TITLE = "NAUTIKOS — Maritime Intelligence Platform | Live AIS, Chokepoints & Supply-Chain Risk";
const SITE_DESCRIPTION = "Open-source maritime intelligence on a GPU-rendered globe: live AIS vessel tracking, chokepoint transit monitoring (IMF PortWatch), port congestion, sanctions screening and country / supply-chain risk, fused with earthquakes, weather, conflict events and markets.";
const SOCIAL_DESCRIPTION = "Live AIS vessels, chokepoint transits, port congestion and supply-chain risk on a 3D globe. Open source.";

export const viewport: Viewport = {
  themeColor: "#D4AF37",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | NAUTIKOS",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "maritime intelligence", "maritime domain awareness", "AIS tracking", "live vessel tracking",
    "ship tracker", "chokepoint monitor", "Strait of Hormuz", "Suez Canal", "Bab el-Mandeb",
    "Panama Canal", "Strait of Malacca", "port congestion", "shipping disruption",
    "supply chain risk", "country risk", "sanctions screening", "OFAC vessels",
    "IMF PortWatch", "geospatial intelligence", "OSINT", "open source intelligence",
    "nautikos",
  ],
  authors: [{ name: "Jonnathan Ospina", url: "https://www.jonnathanospina.com" }],
  creator: "Jonnathan Ospina",
  publisher: "NAUTIKOS",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/android-chrome-192x192.png", type: "image/png", sizes: "192x192" },
      { url: "/android-chrome-512x512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180" },
    ],
    shortcut: "/favicon.ico",
  },
  manifest: "/site.webmanifest",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "NAUTIKOS — Maritime Intelligence Platform",
    description: SOCIAL_DESCRIPTION,
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    url: "/",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "NAUTIKOS — Maritime Intelligence Platform",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "NAUTIKOS — Maritime Intelligence Platform",
    description: SOCIAL_DESCRIPTION,
    images: ["/og-image.png"],
  },
  category: "technology",
  classification: "Maritime Intelligence",
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "apple-mobile-web-app-title": "NAUTIKOS",
    "mobile-web-app-capable": "yes",
    "msapplication-TileColor": "#06060C",
    "msapplication-config": "none",
  },
};

// JSON-LD Structured Data
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "NAUTIKOS — Maritime Intelligence Platform",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  browserRequirements: "Requires a modern web browser with WebGL",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "Live AIS vessel tracking (aisstream.io)",
    "Chokepoint transit monitoring vs. 1-year baseline (IMF PortWatch)",
    "Port congestion estimate from live AIS",
    "Composite country risk and supply-chain exposure",
    "OFAC / OpenSanctions screening",
    "Earthquakes, wildfires, severe weather and conflict events",
    "AI analyst briefings (Gemini)",
  ],
  screenshot: `${SITE_URL}/og-image.png`,
  author: {
    "@type": "Person",
    name: "Jonnathan Ospina",
    url: "https://www.jonnathanospina.com",
  },
};

import ErrorBoundary from '@/components/ErrorBoundary';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        
        {/* JSON-LD Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

      </head>
      <body className="antialiased">
        <ErrorBoundary name="NAUTIKOS Core">
          {children}
        </ErrorBoundary>
      </body>
    </html>
  );
}

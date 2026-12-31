import type { Metadata } from "next";
import { poppins, notoNastaliqUrdu } from "./fonts";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import Navbar from "@/components/Navbar";
import SessionWrapper from "../components/sessionWrapper";
import ProgressBar from "@/components/ProgressBar";
import { Toaster } from 'react-hot-toast'
import Footer from "@/components/Footer";
import { CartProvider } from "@/contexts/CartContext";
import { WishlistProvider } from "@/contexts/WishlistContext";
import { LoginModalProvider } from "@/contexts/LoginModalContext";
import { CountryProvider } from "@/contexts/CountryContext";
import LoginModal from "@/components/LoginModal";
import StickyLogo from "@/components/StickyLogo";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import HistatsAnalytics from "@/components/HistatsAnalytics";
import SourceCapture from "@/components/SourceCapture";
import Script from "next/script";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    template: "%s | Animal Wellness - Complete Veterinary Solutions",
    default: "Animal Wellness - Complete Veterinary Solutions & Pet Care Products",
  },
  description: "Your trusted partner for comprehensive animal wellness solutions. Find veterinary products, connect with qualified doctors, browse job opportunities, and discover quality pet care products. Complete veterinary marketplace for professionals and pet owners.",
  keywords: [
    "animal wellness", "veterinary products", "pet care", "veterinary supplies",
    "animal healthcare", "veterinary medicine", "pet products", "animal doctors",
    "veterinary jobs", "animal hospital", "pet health", "veterinary services",
    "animal nutrition", "pet pharmacy", "veterinary equipment"
  ],
  authors: [{ name: "Animal Wellness Team" }],
  creator: "Animal Wellness",
  publisher: "Animal Wellness",
  robots: {
    googleBot: {
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: getSiteUrl(),
    title: "Animal Wellness - Complete Veterinary Solutions & Pet Care",
    description: "Your trusted partner for comprehensive animal wellness solutions. Find veterinary products, connect with qualified doctors, and discover quality pet care products.",
    images: [
      {
        url: "/logo.png",
        width: 1200,
        height: 630,
        alt: "Animal Wellness - Complete Veterinary Solutions",
      }
    ],
    siteName: "Animal Wellness",
  },
  twitter: {
    card: "summary_large_image",
    title: "Animal Wellness - Complete Veterinary Solutions",
    description: "Your trusted partner for comprehensive animal wellness solutions. Find veterinary products, connect with qualified doctors, and discover quality pet care products.",
    images: ["/logo.png"],
  },
  // No site-wide `alternates.canonical` default here on purpose — it used
  // to be "/" and every page that forgot its own canonical silently
  // inherited the HOMEPAGE's URL instead of its own (found affecting
  // Companies/Sales/Students/Farmers/Faculty/VeterinaryAssistants/
  // affiliate/register live). A page with no canonical tag at all is safe
  // (Google self-canonicalizes to the page's own URL); a wrong one is not.
  // The homepage sets its own canonical in src/app/page.tsx.
  // To verify with Google Search Console, replace the value below with your
  // HTML-tag verification code from https://search.google.com/search-console
  // verification: { google: "YOUR_ACTUAL_CODE_HERE" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link
          rel="preload"
          href="/_next/static/media/fe0777f1195381cb-s.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="sitemap" type="application/xml" href={`${getSiteUrl()}/sitemap.xml`} />
      </head>
      {/* Google Analytics */}
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-JGDZM2JJ59"
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-JGDZM2JJ59');
        `}
      </Script>
      <body className={`${poppins.className} ${notoNastaliqUrdu.variable}`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SessionWrapper>
            <CountryProvider>
              <CartProvider>
                <WishlistProvider>
                  <LoginModalProvider>
                    <ProgressBar />
                    <StickyLogo />
                    {/* Main layout container */}
                    <div className="min-h-screen flex flex-col">
                      <Navbar />
                      <Toaster position="top-center" />
                      <LoginModal />

                      {/* Main content with padding-top to account for fixed navbar */}
                      <main className="flex-1 pt-14 sm:pt-16">
                        {children}
                      </main>

                      <Footer />
                    </div>
                    <CookieConsentBanner />
                    <HistatsAnalytics />
                    <SourceCapture />
                  </LoginModalProvider>
                </WishlistProvider>
              </CartProvider>
            </CountryProvider>
          </SessionWrapper>
        </ThemeProvider>
      </body>
    </html>
  );
}
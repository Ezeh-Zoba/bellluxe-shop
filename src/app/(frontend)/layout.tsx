import React from "react"
import type { Metadata } from "next"
import AuthOverlay from "@/components/auth-overlay"
import CookieConsent from "@/components/cookie-consent"
import HoverTips from "@/components/hover-tips"
import { MarketProvider } from "@/components/market-context"
import { MarketPicker } from "@/components/market-picker"
import { DEFAULT_MARKETS, normalizeMarkets, type MarketsConfig } from "@/lib/pricing/markets"
import NavigationProgress from "@/components/navigation-progress"
import { ToastProvider } from "@/components/toast"
import NewsletterPopup from "@/components/newsletter-popup"
import JsonLd from "@/components/json-ld"
import { BRAND_ICONS } from "@/lib/brand-icons"
import { siteConfig } from "@/lib/site-config"
import { getDb, mockedServices } from "@/lib/services"
import { SITE_NAME, rootRobots, shareImages, siteJsonLd, siteUrl } from "@/lib/seo"
import { DevBanner } from "./dev/dev-banner"
import "./styles.css"

const { title, description, language } = siteConfig

const THEME_SCRIPT = "try{var t=localStorage.getItem('belluxe-theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}try{var m=document.cookie.match(/(?:^|; )bl_market=([A-Z]{2})/)||document.cookie.match(/(?:^|; )bl_geo=([A-Z]{2})/);if(m)document.documentElement.dataset.market=m[1]}catch(e){}"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  // Pages give a short title; the template adds the brand. The default is used where a page sets none.
  title: { default: title, template: `%s | ${SITE_NAME}` },
  description,
  // noindex while allowSearchIndexing is false in src/lib/site-config.ts (see src/lib/seo.ts). Pages must not set their own
  // robots unless they are noindex, or they would override this.
  robots: rootRobots,
  icons: BRAND_ICONS,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_NG",
    title,
    description,
    images: shareImages(),
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: shareImages().map((i) => i.url),
  },
}

/**
 * Store settings for the shell: the newsletter popup's headline number (admin > Settings, defaulting to the brief's 5%)
 * and which markets are on (admin > Market settings, Nigeria only until an admin turns another on).
 */
async function shellSettings(): Promise<{ percent: number; markets: MarketsConfig; paused: boolean }> {
  try {
    const settings = await (await getDb()).getSettings()
    const percent = settings.newsletterDiscountPercent
    return { percent: Number.isFinite(percent) && percent > 0 && percent < 100 ? percent : 5, markets: normalizeMarkets(settings.markets), paused: settings.ordersPaused === true }
  } catch {
    return { percent: 5, markets: DEFAULT_MARKETS, paused: false }
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { percent, markets, paused } = await shellSettings()
  const siteLd = await siteJsonLd()

  return (
    <html lang={language} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-white text-zinc-950 antialiased">
        <JsonLd data={siteLd} />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <ToastProvider placement="storefront">
          <MarketProvider config={markets} paused={paused}>
            <NavigationProgress />
            <div id="root" tabIndex={-1}>
              {children}
            </div>
            {/* Mock-mode badge: only while any service is mocked (and never on a real production deployment). */}
            {mockedServices().length > 0 && <DevBanner />}
            <NewsletterPopup percent={percent} />
            <CookieConsent />
            <AuthOverlay />
            <HoverTips />
            <MarketPicker />
          </MarketProvider>
        </ToastProvider>
      </body>
    </html>
  )
}

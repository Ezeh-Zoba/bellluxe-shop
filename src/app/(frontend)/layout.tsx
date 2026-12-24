import React from "react"
import type { Metadata } from "next"
import Script from "next/script"
import AuthOverlay from "@/components/auth-overlay"
import CookieConsent from "@/components/cookie-consent"
import NavigationProgress from "@/components/navigation-progress"
import { ToastProvider } from "@/components/toast"
import NewsletterPopup from "@/components/newsletter-popup"
import JsonLd from "@/components/json-ld"
import { BRAND_ICONS } from "@/lib/brand-icons"
import { BodyCustomCode, renderHeadCustomCode } from "@/lib/make-custom-code"
import {
  makeSiteSettings,
  sanitizeHtmlAttribute,
} from "@/lib/make-site-settings"
import { getDb, mockedServices } from "@/lib/services"
import { SITE_NAME, rootRobots, shareImages, siteJsonLd, siteUrl } from "@/lib/seo"
import { DevBanner } from "./dev/dev-banner"
import "./styles.css"

const defaultTitle = "Belluxe Studios — Knowledge Is Power"
const title = makeSiteSettings.title ?? defaultTitle
const description =
  makeSiteSettings.description ??
  "The Belluxe Studios digital showroom. Explore the collection, clothing rail and archive. Est. 2020."
// An icon set in the Figma site settings wins; otherwise the Belluxe logo icons (src/lib/brand-icons.ts).
const siteIcon = makeSiteSettings.icons?.icon
const socialImage = makeSiteSettings.openGraph?.image
const googleAnalyticsId = sanitizeHtmlAttribute(
  makeSiteSettings.analytics?.googleAnalyticsId,
)

const THEME_SCRIPT = "try{var t=localStorage.getItem('belluxe-theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  // Pages give a short title; the template adds the brand. The default is used where a page sets none.
  title: { default: title, template: `%s | ${SITE_NAME}` },
  description,
  // noindex while .figma/make/site.json has robots.index=false (see src/lib/seo.ts). Pages must not set their own
  // robots unless they are noindex, or they would override this.
  robots: rootRobots,
  icons: siteIcon ? { icon: siteIcon } : BRAND_ICONS,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_NG",
    title,
    description,
    images: shareImages(socialImage ? [{ url: socialImage, alt: SITE_NAME }] : undefined),
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: shareImages(socialImage ? [{ url: socialImage, alt: SITE_NAME }] : undefined).map((i) => i.url),
  },
}

/** The popup's headline number comes from the store settings (admin > Settings), defaulting to the brief's 5%. */
async function welcomeDiscountPercent(): Promise<number> {
  try {
    const percent = (await (await getDb()).getSettings()).newsletterDiscountPercent
    return Number.isFinite(percent) && percent > 0 && percent < 100 ? percent : 5
  } catch {
    return 5
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const language = sanitizeHtmlAttribute(makeSiteSettings.language) || "en"
  const customScripts = makeSiteSettings.customScripts
  const percent = await welcomeDiscountPercent()
  const siteLd = await siteJsonLd()

  return (
    <html lang={language} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {renderHeadCustomCode(customScripts?.headStart, "head-start")}
        {renderHeadCustomCode(customScripts?.headEnd, "head-end")}
      </head>
      <body className="min-h-screen bg-white text-zinc-950 antialiased">
        <BodyCustomCode html={customScripts?.bodyStart} />
        <JsonLd data={siteLd} />
        <a className="figma-bypass-link" href="#main">
          Skip to content
        </a>
        <ToastProvider placement="storefront">
          <NavigationProgress />
          <div id="root" tabIndex={-1}>
            {children}
          </div>
          {/* Mock-mode badge: only while any service is mocked (and never on a real production deployment). */}
          {mockedServices().length > 0 && <DevBanner />}
          <NewsletterPopup percent={percent} />
          <CookieConsent />
          <AuthOverlay />
        </ToastProvider>
        {googleAnalyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${googleAnalyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="figma-google-analytics" strategy="afterInteractive">
              {`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(googleAnalyticsId)});
`}
            </Script>
          </>
        )}
        <BodyCustomCode html={customScripts?.bodyEnd} />
      </body>
    </html>
  )
}

# Belluxe Studios: SEO plan and technical foundation

Status on 2026-12-24: the technical foundation is built and verified in the dev server. **The site is still deliberately
`noindex`.** Nothing here makes search engines index it until the owner flips the launch switch (section B).

Rankings are not guaranteed and are not immediate (section F). Technical SEO only removes obstacles. Visibility comes
from content, links, and time.

## A. What was implemented

| Piece | File | Notes |
| --- | --- | --- |
| Site URL, indexing flag, metadata and JSON-LD builders | `src/lib/seo.ts` | One place for `siteUrl()`, `indexingAllowed`, `pageMetadata()`, product and collection descriptions, schema builders |
| JSON-LD component | `src/components/json-ld.tsx` | Server component; escapes `<` as `\u003c` |
| robots.txt | `src/app/robots.ts` | Derived from the launch flag |
| Sitemap | `src/app/sitemap.ts` | Built from the database through `getStore()`, never from a hardcoded list |
| Root metadata | `src/app/(frontend)/layout.tsx` | `metadataBase`, title template `%s \| Belluxe Studios`, Open Graph and Twitter defaults, Organization + WebSite JSON-LD |
| Page metadata + schema | `src/app/(frontend)/[...store]/page.tsx` | `generateMetadata` per route; Product + BreadcrumbList on `/shop/<slug>`; CollectionPage/ItemList + BreadcrumbList on `/collections/<slug>`; BreadcrumbList elsewhere |
| Home metadata | `src/app/(frontend)/page.tsx` | Own title and description, canonical `/` |
| Legal pages | `src/app/(frontend)/_legal/legal-page.tsx` | `legalMetadata()` now uses the shared builder and follows the launch flag (it used to force `index: true`, which would have overridden the site-wide noindex) |
| Private pages | login, signup, forgot-password, checkout, account/*, order-confirmation, track-order, dev/*, admin | Already `noindex`; their titles lost the hardcoded " \| Belluxe Studios" because the root template adds it |

### What each page type gets

- **Title:** short page title plus the template, e.g. `Studio Essentials | Belluxe Studios`. Home uses a full custom title.
  Products with an edition reference use `NAME (Edition 02)` so two pieces with the same name do not share a title.
- **Description:** the owner's text when it exists. Otherwise a short factual one built from name, categories,
  collection, fit and fabric only (no invented claims).
- **Canonical:** `alternates.canonical` per page, resolved against `metadataBase`. Query strings (`/shop?q=...`) canonicalise to `/shop`.
- **Open Graph / Twitter:** `summary_large_image`, absolute image URLs. Image order: product's own photos, then the
  collection image, then `openGraph.image` from site.json, then `/brand/logo-original.jpg`.
  Products use `og:type=website` because Next 16 rejects `product` in `openGraph.type`; the Product JSON-LD carries the product meaning.
- **Structured data (real data only):**
  - Organization (name, logo, founding year, support email and Instagram from store settings when set) and WebSite with a
    SearchAction pointing at `/shop?q={search_term_string}` (that URL really filters the catalogue).
  - Product: name, image[], description, `sku` = slug, brand, `Offer` in `NGN` at the real price, `InStock` / `OutOfStock`
    from the real stock via `isSoldOut()` in `src/components/stock.ts`, `NewCondition`. **No** `aggregateRating`, `review`,
    or `priceValidUntil` (none exist in the data).
  - CollectionPage with an ItemList of the available pieces in the collection.
  - BreadcrumbList on all indexable pages.
  - **Article is not used:** there are no Studio Journal articles yet.
- **noindex:** `/cart` and `/wishlist` (client-state pages) get `noindex`. Unknown routes and unknown product or collection
  slugs get a noindex "Page not found" title.

### Sitemap contents and caching

Included: `/`, `/shop`, `/archive`, `/collections`, every `/collections/<slug>`, every **available** `/shop/<slug>`,
`/lookbook`, `/about`, `/contact`, `/faq`, `/shipping-returns`, `/size-guide`, `/reviews`, `/privacy`, `/terms`, `/cookies`.

Excluded: admin, `/login`, `/signup`, `/forgot-password`, `/account/*`, `/cart`, `/checkout`, `/order-confirmation`,
`/track-order`, `/wishlist`, `/dev/*`, `/api/*`.

Decision on archived products: they are **not** listed one by one (they are sold out and covered by `/archive`), but their
pages stay reachable, indexable, and marked `OutOfStock`, so old links and old search results keep working.

`lastModified` comes from `product.date`; collections use their newest available piece; static pages have none (we have no
real date for them and do not fake one).

Caching: the Next docs say `sitemap.ts` is a Route Handler that is cached by default unless it uses a request-time API or a
dynamic config option. They do not say that `revalidatePath('/', 'layout')` (what the admin actions call) refreshes it. So the
file sets `export const dynamic = 'force-dynamic'`: it is rebuilt from the database on every request, and new or retired
products appear without a redeploy. The cost is one catalogue read per crawl, which is negligible.

### robots.txt behaviour

- Flag off (today): `User-Agent: *` / `Disallow: /`, **no `Sitemap:` line**. The sitemap URL still responds so you can
  inspect it, but we do not advertise a sitemap for a site we are telling engines to ignore.
- Flag on: `Allow: /`, `Allow: /api/uploads/` (product images in mock mode), `Disallow` for `/admin`, `/api/`, `/account`,
  `/cart`, `/checkout`, `/order-confirmation`, `/track-order`, `/login`, `/signup`, `/forgot-password`, `/wishlist`, `/dev`, and
  `Sitemap: <site>/sitemap.xml`. `/_next/` is deliberately not blocked so Google can render the pages.
- Caveat: while `Disallow: /` is in force, crawlers cannot read the page-level `noindex` tag. That is fine for a site
  that is not yet indexed. If a URL was ever indexed, it needs the flag flipped first so the tag can be seen.

### Site URL

`siteUrl()` uses `NEXT_PUBLIC_SITE_URL`. `next.config.ts` defaults that variable to `http://localhost:3000` when unset, so on
Vercel a localhost value is treated as "not configured" and we fall back to `VERCEL_PROJECT_PRODUCTION_URL` (Production) or
`VERCEL_URL` (Preview) rather than ever publishing localhost. Do not rely on the fallback for launch: set the variable.

## B. The launch switch (read this before launch)

The site is `noindex` because of one flag: `.figma/make/site.json`

```json
"robots": { "index": false }
```

To allow indexing at launch, change it to `"index": true` (or remove the `robots` block), commit, deploy to **Production**.
That single change:

1. removes the `noindex, nofollow` meta tag from the root metadata (and so from every page that does not set its own),
2. turns robots.txt from `Disallow: /` into the allow list above and adds the `Sitemap:` line,
3. makes the legal pages indexable.

No other code change is needed. Do **not** do this before the owner is ready; before flipping, finish the checklist in section G.
Do not delete `.figma/make/site.json`: `src/lib/make-site-settings.ts` reads it (see AGENTS.md, "Legacy leftovers").

Preview deployments should stay out of search results either way. Vercel adds `X-Robots-Tag: noindex` to previews by
default, and they sit behind Vercel Authentication.

## C. Google Search Console setup

1. **Property type.** Prefer a **Domain property** (`example.com`): it covers http/https, www and apex, and every
   subdomain in one report. It needs DNS verification. Use a **URL-prefix property** (`https://www.example.com/`) only if you
   cannot edit DNS; it covers exactly that one origin.
2. **Verify with a DNS TXT record.** Search Console shows a `google-site-verification=...` string. At the domain registrar
   (or the DNS host; if the domain's nameservers point to Vercel, add it in Vercel > Domains > DNS Records) create a TXT
   record on the root (`@`) with that value. Wait a few minutes to a few hours, click Verify. Leave the record in place
   permanently.
3. **Submit the sitemap** (after the launch switch is on): Search Console > Sitemaps > enter `sitemap.xml` for
   `https://<your-domain>/sitemap.xml` > Submit. Status should read "Success" with the discovered URL count (roughly: 13
   fixed pages + collections + available products).
4. **URL Inspection > Request Indexing** for the home page, 2 or 3 flagship products, and one collection. Paste the URL in
   the top bar, check "URL is on Google" or "not on Google", use **Test live URL** to see the rendered page and any blocked
   resources, then **Request indexing**. This is a nudge, not a guarantee; do not repeat it for every URL.
5. **Pages (Indexing) report.** Shows indexed vs not indexed and why. Healthy reasons for exclusion on this site:
   "Excluded by noindex tag" for login, account, checkout, cart; "Blocked by robots.txt" for the same paths. Worry about
   "Duplicate without user-selected canonical", "Soft 404", "Server error (5xx)", and "Crawled - currently not indexed" on
   product or collection pages.
6. **"Discovered - currently not indexed".** Google knows the URL but has not crawled it yet. On a new site this is
   normal for days or weeks. If it persists: link to those pages from the home page, collections, and related products;
   make sure each has unique copy and photos; remove thin or duplicate pages; wait. Re-requesting does not speed it up.
7. **Crawl stats** (Settings > Crawl stats): watch total requests, average response time (aim well under 1s) and the host
   status. Spikes of 5xx or slow responses mean a hosting problem.
8. **Core Web Vitals report.** Appears only after enough real-user data (several weeks). Mobile first: LCP under 2.5 s,
   INP under 200 ms, CLS under 0.1. Product photography is the likely LCP element; keep the first image `priority`
   and correctly sized.
9. **Performance report.** Queries (what people typed), Pages (which URLs earn impressions), CTR (clicks / impressions) and
   average position. Read it by page: a page with impressions but low CTR needs a better title and description; a page with
   position 11 to 20 is the best candidate for more content and internal links.

## D. On-page SEO strategy

### Homepage

Currently set (in `src/lib/seo.ts`):

- Title: `Belluxe Studios | Contemporary Streetwear, Knowledge Is Power`
- Description: `Belluxe Studios by Olamibells: contemporary streetwear rooted in the belief that knowledge is power. Shop shirts, tees and headwear, priced in naira with delivery across Nigeria.`

Alternatives if the owner wants a different voice (keep under about 60 and 155 characters):

- `Belluxe Studios | Streetwear by Olamibells` / `Shirts, tees and headwear made in the studio. Est. 2020. Shop online, pay in naira, delivery across Nigeria.`
- `Belluxe Studios | Knowledge Is Power` / `A digital showroom for contemporary streetwear. Explore the collection, the lookbook and the archive.`

Only mention Lagos or other places in copy if it is true of the brand (for example a Lagos studio or pickup point); "delivery
across Nigeria" is already backed by the shipping settings.

### Collections

- Title: `<Collection name>` (template adds the brand). Example: `Studio Essentials | Belluxe Studios`.
- Description: one or two real sentences about what is in it and who it is for, 120 to 155 characters. Example:
  `Shirts, tees and rugby polos from the studio: relaxed fits, heavier cotton, made to wear on repeat.` Write it in the
  admin (Collections > description). If empty, the fallback is `Shop the <name> collection from Belluxe Studios.`
- Add a short visible intro (2 to 3 sentences) on the collection page: it is the main text Google reads there.

### Products

- Title: product name, plus the edition reference where one exists. Avoid shouting: the data uses uppercase names
  (`BLX STRIPE RUGBY POLO`); consider mixed case in the admin (`BLX Stripe Rugby Polo`) for readable results.
- Description pattern: `<What it is>. <Fit>. <Fabric>. <One distinguishing detail>.` Example: `A relaxed, slightly oversized rugby
  polo in heavier cotton jersey with wide horizontal stripes and a contrasting collar.` Fill `fit` and `fabric` in the admin:
  the generated fallback uses them.
- Always list real stock; the Product schema reports `OutOfStock` automatically when stock is 0 or the piece is archived.

### Image alt text conventions

Describe the picture the way you would to a friend: `<Product name>, <colour>, <view>`. Examples: `BLX Stripe Rugby Polo,
blue and cream, front`; `Model wearing the Evolution II shirt outdoors`. No "image of", no keyword lists. One distinct alt
per photo, so the gallery does not repeat itself. The admin falls back to the product name if the alt is blank on save.

### Internal linking plan

- Home links to the shop, each collection, the lookbook and the Studio Journal once it exists.
- Every product page links back to its collection and shows related pieces ("Complete the look" exists).
- Lookbook looks link to each piece used; each product can link to the looks it appears in.
- Footer carries shipping and returns, size guide, FAQs, contact: keep these as plain links.
- Use descriptive anchor text (`shop the Studio Essentials collection`, not `click here`).

### Themes and keywords worth writing for (modest, real)

Contemporary streetwear Nigeria; Nigerian fashion brand; rugby polo / striped polo shirt; oversized tee; graphic shirts; bucket
hat; snapback cap; streetwear accessories; size guide for oversized fit; how to style a rugby polo; what to wear with a bucket
hat. Check real demand in the Search Console Queries report and edit this list after launch. Do not stuff these into titles.

### Studio Journal (content engine)

Not live yet, so no Article schema was added. When it launches, use it for:

- styling guides tied to products (`3 ways to wear the rugby polo`), each linking to the products,
- behind-the-scenes and campaign stories that earn links and shares,
- size and care guides that answer real questions customers already email about.

Give each article its own URL, unique title and description, a byline and publish date, and add Article schema then.
Aim for useful over frequent: one good piece a month beats weekly filler.

## E. Monitoring roadmap

**Weekly (15 minutes):** Search Console Pages report (new errors), Performance (top queries and pages, any big drops),
Sitemaps status; check new products appear in the sitemap and have photos, alt text and a real description; Google Analytics
(landing pages, mobile vs desktop, checkout drop-off).

**Monthly:** Core Web Vitals (mobile), Crawl stats, Performance by page (low CTR titles to rewrite, position 11 to 20 pages to
strengthen), backlinks (Search Console > Links), review the keyword list, publish journal content, check for broken links,
re-run a mobile usability pass on a real phone.

| Can be done now | Needs ongoing content or marketing effort |
| --- | --- |
| Flip the launch switch, set the site URL, verify Search Console, submit the sitemap | Unique product descriptions, fit and fabric for every piece |
| Fix titles and descriptions in the admin | Journal articles and styling guides |
| Add alt text, mixed-case product names | Earning links: press, creators, stockists, social |
| Request indexing for key pages | Customer reviews on real orders (reviews schema only once they are real and collected on site) |
| Fix heading and alt issues listed below | Google Business / social profiles pointing to the site |

## F. Honest expectations

No one can guarantee rankings, and new sites usually take weeks to be crawled and months to rank for competitive terms. Brand
searches (`Belluxe Studios`) should appear first; generic searches (`streetwear Nigeria`) need content and links. Structured
data makes pages eligible for rich results; it does not guarantee them.

## G. Manual steps that remain for the owner

1. **Set `NEXT_PUBLIC_SITE_URL`** in Vercel for **Production and Preview** (for example `https://www.<domain>`, no trailing slash).
   It is also read at build time, so redeploy after changing it.
2. **Confirm the canonical domain** (www or apex) and set the other to redirect to it in Vercel > Project > Settings > Domains.
   `next.config.ts` has no www/apex redirect; Vercel handles that and http to https. `NEXT_PUBLIC_SITE_URL` must match the chosen domain exactly.
3. **Replace the share image.** The only brand artwork is `/brand/logo-original.jpg` (512x640). A 1200x630 branded image set as
   `openGraph.image` in `.figma/make/site.json` (or a new asset) gives much better link previews.
4. **Flip the launch switch** (section B) when ready.
5. **Verify Search Console** (DNS TXT) and submit `sitemap.xml` (section C). Optionally verify Bing Webmaster Tools by importing from Search Console.
6. Confirm Google Analytics is set (`analytics.googleAnalyticsId` in site.json) if you want search traffic reports.
7. Fill in real descriptions, fit, fabric and alt text for each product, and descriptions for each collection.

## H. Audit findings

### Heading hierarchy (checked on the dev server)

Every storefront page renders exactly one `h1`: home, shop, archive, collections (index and detail), lookbook, about, contact,
faq, shipping-returns, size-guide, reviews, wishlist, cart, privacy, terms, cookies, login, signup, forgot-password,
track-order, product pages. Issues:

- `/checkout` server-renders **no** `h1` (`checkout-flow.tsx:312` renders it only after the cart loads on the client). Noindex page, low priority.
- `/shop`, `/archive` and collection pages go from `h1` straight to `h3` product cards (`storefront.tsx:194`, cards are `h3`
  when not `full`), skipping `h2`. Either add a visually hidden `h2` ("Products") before the grid or use `h2` for cards outside the home page.
- Home: the first heading after the hero is `h2` ("The Clothing Rail"): correct. The `h1` lives in `hero.tsx:67`.

### Image alt text

Product photos use `photo.alt`, with the product name filled in on save (`admin/.../actions.ts:62`). Gaps:

- `hero.tsx:57`: hero slides have `alt=""` (treated as decorative). Fine if the `h1` carries the message; otherwise describe the main slide.
- `reviews-page.tsx:83, 94, 142, 148, 165, 169`: thumbnails with `alt=""`. Fine only if each enclosing button or link has a text label or `aria-label`; the gallery thumbnails at line 83 and review photos at line 165 should have real alt text.
- `order-parts.tsx:19`: order line images `alt=""` (account area, noindex).
- Seed data alt text is thin: both Studio editions use `Belluxe Studios shirt` / `Belluxe Studios shirt, second edition` (`src/lib/seed-data.ts`).
- `storefront.tsx:553` (about page photo) has good descriptive alt.

### Redirects and canonicals

`next.config.ts` redirects (WordPress to new routes, all permanent 308) are consistent: product slugs, `/shop-2`, `/shop-3`,
product categories and tags to `/shop`, `/my-account` to `/account`, legal and contact pages. Note: `/product-category/*` and
`/product-tag/*` collapse to `/shop`; that is fine. No www/apex rule exists in the repo (owner: section G.2). Canonicals are
self-referencing and absolute via `metadataBase`.

### Internal links

All literal internal `href`s and route arrays in `src/` were scanned against the real routes (including `/track-order`,
`/shipping-returns`, `/size-guide`, `/forgot-password`, `/account/*`): **no 404 links were found**. `/shop?category=New+Arrivals` (header nav, `storefront.tsx:68`, `search-panel.tsx:78`) is a real filter handled client-side. Such query URLs canonicalise to `/shop`.

### Mobile friendliness

Next injects `<meta name="viewport" content="width=device-width, initial-scale=1">` automatically; confirmed in the served HTML.
The layout is mobile first (see the separate UI work). Run Lighthouse mobile after the UI changes land.

### Other

- Unknown URLs (for example `/about/x`, `/shop/nonexistent`) return HTTP 200 with a noindex "Page not found" page in the dev
  server because the page streams before `notFound()` runs. Check the status code on a production preview
  (`vercel curl -I <preview-url>/shop/nonexistent`); a true 404 status is better for crawlers.

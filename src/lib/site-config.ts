// Site-wide settings that every page shares. This replaces the old `.figma/make/site.json` (a leftover from the Figma Make
// template); the values below are the same ones that file held, so nothing about the site changes.

export const siteConfig = {
  /** Page title when a page does not set its own. Pages that do set one get " | Belluxe Studios" added (see layout.tsx). */
  title: 'Belluxe Studios — Knowledge Is Power',
  description:
    'Shop Bellsluxury’s premium fashion collections, explore interactive product showcases, and manage your bag, wishlist, and orders in one editorial shopping experience.',
  language: 'en',

  /**
   * THE LAUNCH SWITCH. While this is `false` the whole site tells search engines to stay away: robots.txt disallows
   * everything and every page carries `noindex, nofollow`. Set it to `true` (and deploy) when the store is ready to be found
   * on Google. Vercel already keeps preview deployments out of search results on its own.
   */
  allowSearchIndexing: false,
} as const

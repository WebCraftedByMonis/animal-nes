import type { NextConfig } from "next";

// ── WordPress → Next.js / blog redirect map ───────────────────────────────
// These cover every published WordPress page and post that existed on the
// root domain before the Nov 2026 migration. Each entry is a permanent 301.
const WP_PAGE_REDIRECTS: { source: string; destination: string }[] = [
  // Pages with direct Next.js equivalents
  { source: '/home',        destination: '/' },
  { source: '/shop',        destination: '/products' },
  { source: '/about-us',    destination: '/about' },
  { source: '/contact-us',  destination: '/contact' },
  { source: '/my-account',  destination: '/profile' },

  // Pages that move to the blog subdomain
  { source: '/guides',            destination: 'https://blog.animalwellness.shop/guides' },
  { source: '/track-your-order',  destination: 'https://blog.animalwellness.shop/track-your-order' },
  { source: '/shipping-info',     destination: 'https://blog.animalwellness.shop/shipping-info' },
  { source: '/returns-exchanges', destination: 'https://blog.animalwellness.shop/returns-exchanges' },
  { source: '/faq',               destination: 'https://blog.animalwellness.shop/faq' },
  { source: '/terms-of-service',  destination: 'https://blog.animalwellness.shop/terms-of-service' },

  // Blog posts (all 7 we have slugs for — 3 more may need adding once queried)
  { source: '/hello-world', destination: 'https://blog.animalwellness.shop/hello-world' },
  { source: '/animalwellness-shop-your-trusted-marketplace-for-animal-health-happier-pets-and-stronger-farms', destination: 'https://blog.animalwellness.shop/animalwellness-shop-your-trusted-marketplace-for-animal-health-happier-pets-and-stronger-farms' },
  { source: '/buy-veterinary-medicines-online-in-pakistan-animalwellness-shop', destination: 'https://blog.animalwellness.shop/buy-veterinary-medicines-online-in-pakistan-animalwellness-shop' },
  { source: '/veterinary-supplies-online-medicines-feed-supplements-equipment', destination: 'https://blog.animalwellness.shop/veterinary-supplies-online-medicines-feed-supplements-equipment' },
  { source: '/the-rise-of-the-online-animal-health-marketplace-a-one-stop-digital-destination-for-vets-farmers-and-pet-owners', destination: 'https://blog.animalwellness.shop/the-rise-of-the-online-animal-health-marketplace-a-one-stop-digital-destination-for-vets-farmers-and-pet-owners' },
  { source: '/how-to-optimize-racehorse-camel-performance-a-guide-to-energy-muscle-and-stamina-supplements', destination: 'https://blog.animalwellness.shop/how-to-optimize-racehorse-camel-performance-a-guide-to-energy-muscle-and-stamina-supplements' },
  { source: '/managing-cat-food-allergies-and-sensitive-stomachs-ingredients-to-avoid-and-top-grain-free-diets', destination: 'https://blog.animalwellness.shop/managing-cat-food-allergies-and-sensitive-stomachs-ingredients-to-avoid-and-top-grain-free-diets' },
  { source: '/long-term-animal-wellness-preventive-joint-coat-care-for-healthy-aging-in-horses-cats-and-dogs', destination: 'https://blog.animalwellness.shop/long-term-animal-wellness-preventive-joint-coat-care-for-healthy-aging-in-horses-cats-and-dogs' },
  { source: '/reducing-stress-in-horses-and-camels-during-travel-and-racing-safe-calming-solutions', destination: 'https://blog.animalwellness.shop/reducing-stress-in-horses-and-camels-during-travel-and-racing-safe-calming-solutions' },
  { source: '/tofu-bentonite-or-baby-powder-scented-how-to-choose-the-best-clumping-litter-for-your-cat', destination: 'https://blog.animalwellness.shop/tofu-bentonite-or-baby-powder-scented-how-to-choose-the-best-clumping-litter-for-your-cat' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,

  async redirects() {
    return [
      // www → bare domain
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.animalwellness.shop' }],
        destination: 'https://animalwellness.shop/:path*',
        permanent: true,
      },

      // WordPress pages and blog posts
      ...WP_PAGE_REDIRECTS.map(({ source, destination }) => ({
        source,
        destination,
        permanent: true as const,
      })),

      // WordPress structural paths → blog subdomain
      { source: '/category/:path*', destination: 'https://blog.animalwellness.shop/category/:path*', permanent: true },
      { source: '/tag/:path*',      destination: 'https://blog.animalwellness.shop/tag/:path*',      permanent: true },
      { source: '/author/:path*',   destination: 'https://blog.animalwellness.shop/author/:path*',   permanent: true },
      { source: '/feed',            destination: 'https://blog.animalwellness.shop/feed',            permanent: true },
      { source: '/feed/:path*',     destination: 'https://blog.animalwellness.shop/feed/:path*',     permanent: true },
      { source: '/wp-content/:path*', destination: 'https://blog.animalwellness.shop/wp-content/:path*', permanent: true },
      { source: '/wp-admin/:path*', destination: 'https://blog.animalwellness.shop/wp-admin/:path*', permanent: true },
      { source: '/wp-login.php',    destination: 'https://blog.animalwellness.shop/wp-login.php',    permanent: true },

      // WooCommerce product pages → products listing (singular /product/ vs Next.js /products/)
      { source: '/product/:path*',  destination: '/products',                                        permanent: true },

      // Symans brand merge — three company entries unified under company 147
      { source: '/brands/symans-pharmaceutical-pvt-ltd',   destination: '/brands/symans-pharmaceuticals-private-limited', permanent: true },
      { source: '/brands/symans-pharmaceuticals-pvt-ltd',  destination: '/brands/symans-pharmaceuticals-private-limited', permanent: true },
    ]
  },

eslint: {
    ignoreDuringBuilds: true,
  },

  typescript: {
    ignoreBuildErrors: true,
  },

  experimental: {
    // Increase body size limits for server actions only
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },

  // Target modern browsers to reduce polyfills
  compiler: {
    // Strip console.log/info/debug in production, but keep console.error and
    // console.warn — otherwise diagnostic logging (and every existing
    // console.error in API routes) is silently dropped from prod builds too.
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },

  // Optimize for modern browsers
  transpilePackages: [],

  images: {
    minimumCacheTTL: 31536000,
    formats: ['image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'animalwellness.shop' },
      { protocol: 'https', hostname: 'app.animalwellness.shop' },
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
};

export default nextConfig;

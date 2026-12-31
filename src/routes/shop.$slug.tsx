import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";

import { getPublicShopBySlug } from "@/lib/shops.functions";
import { Icon, ShopAbout, ShopHero } from "@/components/shop-front";
import { ShopMap } from "@/components/shop-map";
import { SiteBrand } from "@/components/site-brand";
import { ThemeMenu } from "@/components/theme-menu";
import { SocialLinks } from "@/components/social-links";
import { sameAsUrls } from "@/lib/social-links";
import { BookingPanel } from "@/components/booking-panel";
import { BoothRentersList } from "@/components/booth-renters-list";
import { getBookingContext } from "@/lib/booking.functions";
import { PortfolioGallery } from "@/components/shop-portfolio";

const shopBySlugQuery = (slug: string) =>
  queryOptions({
    queryKey: ["public", "shop", slug],
    queryFn: () => getPublicShopBySlug({ data: { slug } }),
  });

const bookingContextQuery = (slug: string) =>
  queryOptions({
    queryKey: ["public", "booking-context", slug],
    queryFn: () => getBookingContext({ data: { slug } }),
  });

export const Route = createFileRoute("/shop/$slug")({
  staticData: { sitemap: true },
  loader: async ({ params, context }) => {
    const [detail] = await Promise.all([
      context.queryClient.ensureQueryData(shopBySlugQuery(params.slug)),
      context.queryClient.ensureQueryData(bookingContextQuery(params.slug)),
    ]);
    if (!detail?.shop) throw notFound();
    return {
      name: detail.shop.name,
      description: detail.shop.description,
      cover: detail.shop.cover_image_url,
    };
  },
  head: ({ params, loaderData }) => {
    const url = `/shop/${params.slug}`;
    if (!loaderData) {
      return {
        meta: [
          { title: "Shop unavailable — The Standing Chair" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${loaderData.name} — Book online | The Standing Chair`;
    const description =
      loaderData.description?.slice(0, 155) ??
      `Book your next appointment at ${loaderData.name}. Pick your provider, service, date and time.`;
    const image =
      loaderData.cover && loaderData.cover.startsWith("https://") ? loaderData.cover : null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  errorComponent: ({ error }) => (
    <div className="p-8 text-on-surface bg-background min-h-screen">
      Couldn't load shop: {(error as Error).message}
    </div>
  ),
  notFoundComponent: () => (
    <div className="bg-background text-on-background min-h-screen flex flex-col items-center justify-center p-8 gap-4">
      <h1 className="font-headline-md text-headline-md text-on-surface">Shop not available</h1>
      <p className="text-on-surface-variant">
        This shop isn't taking bookings right now, or the link has changed.
      </p>
      <Link to="/shop" className="bg-primary text-on-primary px-6 py-2 rounded font-bold">
        Browse shops
      </Link>
    </div>
  ),
  component: ShopPage,
});

function ShopPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(shopBySlugQuery(slug));
  const { data: bookingCtx } = useSuspenseQuery(bookingContextQuery(slug));

  if (!data) {
    return (
      <div className="bg-background text-on-background min-h-screen flex flex-col items-center justify-center p-8 gap-4">
        <h1 className="font-headline-md text-headline-md text-on-surface">Shop not found</h1>
        <Link to="/" className="bg-primary text-on-primary px-6 py-2 rounded font-bold">
          Back to marketplace
        </Link>
      </div>
    );
  }

  const { shop, renters } = data;

  return (
    <div className="bg-background text-on-background min-h-screen flex flex-col font-body-md">
      <nav className="hidden md:flex justify-between items-center px-margin-desktop h-16 max-w-container-max mx-auto w-full sticky top-0 z-50 bg-background border-b border-border-subtle">
        <SiteBrand />
        <div className="flex items-center gap-gutter">
          <Link
            to="/"
            className="text-on-surface-variant hover:text-primary transition-colors px-3 py-2 rounded-lg font-label-md text-label-md"
          >
            Marketplace
          </Link>
          <Link
            to="/shop"
            className="text-on-surface-variant hover:text-primary transition-colors px-3 py-2 rounded-lg font-label-md text-label-md"
          >
            Shops
          </Link>
          <Link
            to="/provider"
            className="text-on-surface-variant hover:text-primary transition-colors px-3 py-2 rounded-lg font-label-md text-label-md"
          >
            Provider
          </Link>
          <Link
            to="/owner"
            className="text-on-surface-variant hover:text-primary transition-colors px-3 py-2 rounded-lg font-label-md text-label-md"
          >
            Owner
          </Link>
        </div>
        <div className="flex items-center gap-4">
          <ThemeMenu />
          <button className="text-on-surface-variant hover:text-primary">
            <Icon name="notifications" />
          </button>
          <button className="text-on-surface-variant hover:text-primary">
            <Icon name="account_circle" />
          </button>
        </div>
      </nav>

      <main className="flex-grow w-full max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-8 md:py-12 flex flex-col gap-12 pb-32 md:pb-12">
        <ShopHero shop={shop} title="h1" />

        <SocialLinks shop={shop} shopName={shop.name} />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "HealthAndBeautyBusiness",
              name: shop.name,
              ...(shop.description ? { description: shop.description } : {}),
              ...(shop.address ? { address: shop.address } : {}),
              ...(shop.cover_image_url?.startsWith("https://")
                ? { image: shop.cover_image_url }
                : {}),
              ...(shop.contact_phone ? { telephone: shop.contact_phone } : {}),
              ...(shop.website_url ? { url: shop.website_url } : {}),
              sameAs: sameAsUrls(shop),
            })
              // Prevent owner-supplied text from closing this script tag.
              .replace(/</g, "\\u003c")
              .replace(/>/g, "\\u003e")
              .replace(/&/g, "\\u0026"),
          }}
        />

        {shop.address && (
          <section className="flex flex-col gap-3">
            <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
              <Icon name="map" />
              Find us
            </h2>
            <ShopMap slug={shop.slug} address={shop.address} />
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
          <div className="lg:col-span-8 flex flex-col gap-10">
            {shop.cash_discount_basis_points > 0 && (
              <p className="text-on-surface-variant text-body-md">
                Listed prices are the card price. Pay the whole balance in cash at the shop and get{" "}
                {shop.cash_discount_basis_points / 100}% off services and products.
              </p>
            )}
            {bookingCtx ? (
              <BookingPanel ctx={bookingCtx} slug={slug} />
            ) : (
              <div className="glass-panel rounded-xl p-6 text-on-surface-variant text-body-md">
                Booking is not available for this shop yet.
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col gap-6">
            <ShopAbout shop={shop} />
          </div>
        </div>
        <BoothRentersList renters={renters} />
        <PortfolioGallery shopId={shop.id} />
      </main>

      <nav className="md:hidden fixed bottom-0 w-full z-50 bg-surface border-t border-border-subtle flex justify-around items-center h-16 px-margin-mobile shadow-lg">
        <Link
          to="/"
          className="flex flex-col items-center justify-center text-on-surface-variant w-1/4 h-full"
        >
          <Icon name="search" />
          <span className="font-label-sm text-label-sm mt-1">Explore</span>
        </Link>
        <Link
          to="/shop"
          className="flex flex-col items-center justify-center text-primary font-bold w-1/4 h-full"
        >
          <Icon name="event_note" filled />
          <span className="font-label-sm text-label-sm mt-1">Shops</span>
        </Link>
        <Link
          to="/provider"
          className="flex flex-col items-center justify-center text-on-surface-variant w-1/4 h-full"
        >
          <Icon name="calendar_today" />
          <span className="font-label-sm text-label-sm mt-1">Provider</span>
        </Link>
        <Link
          to="/owner"
          className="flex flex-col items-center justify-center text-on-surface-variant w-1/4 h-full"
        >
          <Icon name="dashboard" />
          <span className="font-label-sm text-label-sm mt-1">Owner</span>
        </Link>
      </nav>
    </div>
  );
}

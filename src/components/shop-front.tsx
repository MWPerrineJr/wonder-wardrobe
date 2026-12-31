/** The top of a shop's own page, and what it says about itself. The demo shows them too (R35). */
type ShopFront = {
  name: string;
  address?: string | null;
  description?: string | null;
  cover_image_url?: string | null;
};

const FALLBACK_HERO =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuC15Egl3FSRAl6spm53f0jNFHFvfm6gzWI869VRI42pcJfcsd-p1Jd8XgAOYNUXzxtQZvWezIvhwgWIGg9eimf3wql8CXkOgvnb20M_Ry8bUJyECeE6i7sLI27L4O6-AM8bQsnotKz6BzDLQEYzmXKL_iHeqoJxneXmxqwRprP4EEqrG_uh_MmEIBI7b_gYk-yUtKYxb3zpEDnRlqp9CQcK3NQBf9jrpFXFWzFVyMicYzyXbO5Q4JiK";

export const Icon = ({
  name,
  className = "",
  filled = false,
}: {
  name: string;
  className?: string;
  filled?: boolean;
}) => (
  <span
    className={`material-symbols-outlined ${className}`}
    style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}
  >
    {name}
  </span>
);

export function ShopHero({ shop, title: Title }: { shop: ShopFront; title: "h1" | "h2" }) {
  return (
    <section className="relative rounded-xl overflow-hidden border border-border-subtle bg-photo-fade h-[300px] md:h-[400px]">
      <div
        className="absolute inset-0 bg-cover bg-center opacity-60"
        style={{ backgroundImage: `url('${shop.cover_image_url ?? FALLBACK_HERO}')` }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-photo-fade/90 via-photo-fade/60 to-transparent" />
      <div className="absolute bottom-0 left-0 p-6 md:p-10 flex flex-col md:flex-row items-end gap-6 w-full">
        <div className="w-24 h-24 md:w-32 md:h-32 rounded-full border-2 border-primary overflow-hidden shrink-0 bg-surface flex items-center justify-center text-primary font-headline-lg">
          {shop.name.charAt(0)}
        </div>
        <div className="flex-grow">
          <Title className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-photo mb-2">
            {shop.name}
          </Title>
          {shop.address && (
            <p className="font-body-lg text-body-lg text-on-photo/80 flex items-center gap-2">
              <Icon name="location_on" className="text-[18px]" />
              {shop.address}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function ShopAbout({ shop }: { shop: ShopFront }) {
  return (
    <div className="glass-panel rounded-xl p-6 flex flex-col gap-3">
      <h2 className="font-headline-md text-headline-md text-on-surface">About</h2>
      <p className="text-on-surface-variant text-body-md">
        {shop.description ?? "This shop hasn't added a description yet."}
      </p>
      {shop.address && (
        <p className="text-on-surface-variant text-body-md flex items-center gap-2">
          <Icon name="location_on" className="text-[18px]" />
          {shop.address}
        </p>
      )}
    </div>
  );
}

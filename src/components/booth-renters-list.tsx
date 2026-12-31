import { Link } from "@tanstack/react-router";

import type { ListedRenter } from "@/lib/booth-links.server";

/** People who rent a chair at this shop, each with their own page to book on (R36). */
export function BoothRentersList({ renters }: { renters: ListedRenter[] }) {
  if (renters.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">
          Independent professionals here
        </h2>
        <p className="text-on-surface-variant text-body-md mt-1">
          They run their own business. You book and pay them directly.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {renters.map((renter) => (
          <li
            key={renter.id}
            className="bg-surface border border-border-subtle rounded-xl p-4 flex items-center gap-4"
          >
            {renter.cover_image_url ? (
              <img
                src={renter.cover_image_url}
                alt=""
                loading="lazy"
                className="w-16 h-16 rounded-lg object-cover shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-16 h-16 rounded-lg shrink-0 bg-surface-container flex items-center justify-center text-primary font-headline-md text-headline-md"
              >
                {renter.name.charAt(0)}
              </span>
            )}
            <div className="min-w-0 flex flex-col items-start gap-2">
              <p className="font-label-md text-label-md text-on-surface break-words max-w-full">
                {renter.name}
              </p>
              <Link
                to="/shop/$slug"
                params={{ slug: renter.slug }}
                aria-label={`Book with ${renter.name}`}
                className="bg-primary text-on-primary text-label-md font-bold px-4 py-2 rounded-lg hover:bg-primary/90 transition"
              >
                Book
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

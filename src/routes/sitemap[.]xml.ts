import { createFileRoute } from "@tanstack/react-router";
import { getRouterInstance } from "@tanstack/react-start";

import type { Database } from "@/integrations/supabase/types";
import {
  sitemapPathForLocation,
  sitemapStaticPaths,
  sitemapXML,
  isSitemapRouteIncluded,
  type SitemapEntry,
} from "@/lib/sitemap";

const BASE_URL = "https://thestandingchair.com";

export const Route = createFileRoute("/sitemap.xml")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        const router = await getRouterInstance();
        const entries: SitemapEntry[] = sitemapStaticPaths(router).map((path) => ({ path }));

        const shopRouteId = "/shop/$slug";
        if (isSitemapRouteIncluded(router.routesById[shopRouteId])) {
          const { createClient } = await import("@supabase/supabase-js");
          const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
          const supabase = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: {
              fetch: (input, init) => {
                const headers = new Headers(init?.headers);
                // Opaque sb_ keys are not JWTs; send apikey without the default bearer.
                if (key.startsWith("sb_") && headers.get("Authorization") === "Bearer " + key)
                  headers.delete("Authorization");
                headers.set("apikey", key);
                return fetch(input, { ...init, headers });
              },
            },
          });

          const pageSize = 1000;
          const seenSlugs = new Set<string>();
          for (let offset = 0; ;) {
            // No .order(): the hosted API can't sort a function's results.
            // Pages come back in the function's own order; seenSlugs guards
            // against a repeat if that order shifts between pages.
            const { data, error } = await supabase
              .rpc("list_live_shops")
              .select("slug")
              .range(offset, offset + pageSize - 1);
            if (error) throw error;
            if (!data || data.length === 0) break;
            for (const row of data) {
              if (!row.slug || seenSlugs.has(row.slug)) continue;
              seenSlugs.add(row.slug);
              const location = router.buildLocation({
                to: "/shop/$slug",
                params: { slug: row.slug },
                search: () => ({}),
                hash: "",
              });
              const path = sitemapPathForLocation(router, location, shopRouteId);
              if (path) entries.push({ path });
            }
            offset += data.length;
          }
        }

        if (entries.length === 0) {
          return new Response(
            'No pages are included in this sitemap. Check route decisions and ancestor exclusions. Setting "exclude-subtree" on the root excludes the entire site.',
            { status: 404, headers: { "Cache-Control": "no-store" } },
          );
        }
        return new Response(sitemapXML(BASE_URL, entries), {
          headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});

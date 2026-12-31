import { createFileRoute } from "@tanstack/react-router";

import { DemoTour } from "@/components/demo-tour";

export const Route = createFileRoute("/demo/embed")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "The Standing Chair — embedded demo" },
      {
        name: "description",
        content:
          "Embeddable guided tour of The Standing Chair: bookings, prepayments, client surveys and analytics.",
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "The Standing Chair — embedded demo" },
      {
        property: "og:description",
        content: "Guided tour of bookings, prepayments, client surveys and analytics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: ({ error }) => (
    <div className="p-6 text-on-surface-variant">{(error as Error).message}</div>
  ),
  notFoundComponent: () => <div className="p-6 text-on-surface">Not found.</div>,
  component: DemoEmbedPage,
});

function DemoEmbedPage() {
  return (
    <div className="bg-background text-on-background font-body-md p-6">
      <DemoTour />
    </div>
  );
}

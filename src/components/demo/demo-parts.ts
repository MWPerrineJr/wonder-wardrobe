type Note = {
  /** What the note points at. */
  at: string;
  text: string;
  /** Notes float above it, unless that would cover what the last one explained. */
  below?: true;
};

type DemoPart = { id: string; label: string; title: string; notes: Note[] };

/** The parts of the sample shop that the menu and the tour go to, by the id on the page. */
export const DEMO_PARTS: DemoPart[] = [
  {
    id: "money",
    label: "Money",
    title: "See what came in",
    notes: [
      {
        at: 'section[aria-label$=" so far"]',
        text: "This month at a glance: what came in, and your profit after expenses.",
        below: true,
      },
      {
        at: "#briefing",
        text: "In your own shop, AI reads your numbers and tells you what changed and what to do next.",
      },
      {
        at: "#totals",
        text: "Your totals, each compared with the period before.",
      },
      {
        at: "#money [role=img]",
        text: "Each bar is money you received, online and at checkout. The best one shows its amount.",
      },
      {
        at: "#money > :last-child",
        text: "This period next to the one before, so you can see if you're growing.",
        below: true,
      },
    ],
  },
  {
    id: "kept-lost",
    label: "Lost appointments",
    title: "Know what no-shows cost you",
    notes: [
      {
        at: "#kept-lost",
        text: "Every cancelled or missed appointment is counted, with what it was worth.",
      },
      {
        at: "#kept-lost [role=img]",
        text: "Above the line: appointments clients kept. Below it: the ones you lost.",
      },
    ],
  },
  {
    id: "services",
    label: "Services",
    title: "Find what earns the most per hour",
    notes: [
      {
        at: "#services table",
        text: "The service that sells most isn't always the one that pays best for your time. Look at “Per hour”.",
      },
      {
        at: "#services thead",
        text: "Tap any heading to sort by it.",
        below: true,
      },
      {
        at: "#providers",
        text: "The same for each person on your team, with their average rating.",
      },
    ],
  },
  {
    id: "hours",
    label: "Quiet hours",
    title: "Spot your emptiest hours",
    notes: [
      {
        at: "#hours",
        text: "The sentence on top tells you when you're emptiest, so you know what to fill first.",
      },
      {
        at: "#hours table",
        text: "Each number is how full that hour was. The stronger the color, the busier you were.",
      },
    ],
  },
  {
    id: "ratings",
    label: "Ratings",
    title: "Hear from clients after every visit",
    notes: [
      {
        at: "#ratings ul",
        text: "The app sends each client a short survey the next day, and adds up the stars here.",
      },
      {
        at: "#client-return",
        text: "See how many new clients came back, month by month.",
      },
    ],
  },
  {
    id: "overdue",
    label: "Win clients back",
    title: "Bring back clients who stopped coming",
    notes: [
      {
        at: 'section[aria-label="Fill the week"]',
        text: "See what's still open in the next 7 days, while there's time to fill it.",
      },
      {
        at: "#overdue",
        text: "These clients haven't been in for a while. The highest spending come first.",
      },
      {
        at: "#overdue li > :last-child",
        text: "Tap Text or Email, and the message is already written. You only press send.",
        below: true,
      },
      {
        at: "#overdue > :last-child",
        text: "The app remembers who you contacted, and counts who booked again.",
      },
    ],
  },
];

/** Every note, in the order of the tour. */
export const TOUR_STEPS = DEMO_PARTS.flatMap((part, partIndex) =>
  part.notes.map((note) => ({ ...note, part, partIndex })),
);

export type TourStep = (typeof TOUR_STEPS)[number];

export const firstStepOf = (partId: string): number =>
  TOUR_STEPS.findIndex(({ part }) => part.id === partId);

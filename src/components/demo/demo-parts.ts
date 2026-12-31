type Note = {
  /** What the note points at. */
  at: string;
  text: string;
  /** Notes float above it, unless that would cover what the last one explained. */
  below?: true;
};

export type DemoScreen = "analytics" | "sales" | "profit" | "clients" | "booking" | "survey";

type DemoPart = {
  id: string;
  screen: DemoScreen;
  /** In the menu. */
  label: string;
  title: string;
  notes: Note[];
};

/** The parts of the sample shop that the menu and the tour go to, by the id on the page. */
export const DEMO_PARTS: DemoPart[] = [
  {
    id: "money",
    screen: "analytics",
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
    screen: "analytics",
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
    screen: "analytics",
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
    screen: "analytics",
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
    screen: "analytics",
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
    screen: "analytics",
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
  {
    id: "sales",
    screen: "sales",
    label: "Sales",
    title: "Know what every day brought in",
    notes: [
      {
        at: "#sales section",
        text: "One day's money, added up for you: cash, cards, online payments and tips.",
      },
      {
        at: "#sales table",
        text: "What each person sold that day, and their tips.",
      },
      {
        at: "#sales li",
        text: "Every sale is listed. If one is wrong, you can refund it right here.",
        below: true,
      },
      {
        at: "#sales > :last-child",
        text: "At closing time, count the cash. The app tells you if the drawer is over or short.",
      },
    ],
  },
  {
    id: "profit",
    screen: "profit",
    label: "Profit",
    title: "See what you really made",
    notes: [
      {
        at: "#profit [data-testid=month-totals]",
        text: "From money received to real profit: tax, tips, fees and expenses are taken off.",
      },
      {
        at: "#profit [aria-label='Previous month']",
        text: "Look back month by month.",
        below: true,
      },
      {
        at: "#profit [data-testid=month-totals] > :last-child",
        text: "One file for your accountant, with every sale and every expense.",
      },
      {
        at: "#profit form",
        text: "Add what you spend. Rent and other monthly bills can repeat by themselves.",
      },
    ],
  },
  {
    id: "clients",
    screen: "clients",
    label: "Clients",
    title: "Know every client",
    notes: [
      {
        at: "#clients > div > div > :first-child",
        text: "All your clients in one place, and what they've spent with you.",
      },
      {
        at: "#clients input",
        text: "Search for anyone, or list only the clients who need a reminder to come back.",
        below: true,
      },
      {
        // Only clients with an account have notes, and so an email address.
        at: "#clients tbody tr:has(a[href^=mailto]) td",
        text: "Tap a name to see their visits, and notes that only your shop can read.",
        below: true,
      },
    ],
  },
  {
    id: "booking",
    screen: "booking",
    label: "Booking",
    title: "What your clients see",
    notes: [
      {
        at: "#booking section",
        text: "Your shop's own page. Share its link anywhere, and clients book by themselves.",
      },
      {
        at: "#booking [data-step=service]",
        text: "They choose who they want and what they need, day or night.",
      },
      {
        at: "#booking [data-step=time] .grid",
        text: "Only times that are really free are shown, so nobody is booked twice.",
      },
      {
        at: "#booking [data-step=details] [type=submit]",
        text: "Ask for a deposit when they book, and a no-show costs you less. Try it: here nothing is charged.",
      },
    ],
  },
  {
    id: "survey",
    screen: "survey",
    label: "Survey",
    title: "Hear how every visit went",
    notes: [
      {
        at: "#survey h2",
        text: "The day after a visit, your client gets this short survey by email.",
      },
      {
        at: "#survey [type=submit]",
        text: "You read every answer, and then they can be asked for a Google review too.",
        below: true,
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

export const partOf = (partId: string): DemoPart | undefined =>
  DEMO_PARTS.find(({ id }) => id === partId);

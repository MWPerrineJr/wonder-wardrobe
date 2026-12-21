import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { z } from "zod";

import { DeleteAccountInput, UpdateProfileInput } from "./account.schemas.ts";
import { CreateBookingInput } from "./booking.schemas.ts";
import {
  CreateServiceFields,
  CreateShopInput,
  HourRow,
  ServiceFields,
  ShopLinksInput,
  UpdateServiceFields,
  UpdateShopInput,
} from "./owner.schemas.ts";
import { normalizeCustomLinks } from "./social-links.ts";
import { SubmitSurveyFeedbackInput } from "./survey.schemas.ts";
import { WalkInInput } from "./walk-in.schemas.ts";

// Spec R20: the messages we wrote must reach each issue's `message` word for word.

const SHOP_ID = "3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e";
const SERVICE_ID = "7a1d4e9c-2b6f-4c3a-9e8d-5f0b1a2c3d4e";
const PHONE_CHARACTERS = "Phone can only contain digits and + ( ) - . spaces";

type Path = (string | number)[];

/** The messages of every issue at `path` when `schema` refuses `input`. */
function messagesAt(schema: z.ZodTypeAny, input: unknown, path: Path): string[] {
  const result = schema.safeParse(input);
  assert.equal(result.success, false, "expected the input to be refused");
  return result
    .error!.issues.filter((issue) => JSON.stringify(issue.path) === JSON.stringify(path))
    .map((issue) => issue.message);
}

function assertMessage(schema: z.ZodTypeAny, input: unknown, path: Path, message: string) {
  const messages = messagesAt(schema, input, path);
  assert.ok(
    messages.includes(message),
    `expected "${message}" at ${JSON.stringify(path)}, got ${JSON.stringify(messages)}`,
  );
}

/** The issue messages of the ZodError that `run` throws. */
function thrownMessages(run: () => unknown): string[] {
  try {
    run();
  } catch (err) {
    const issues = (err as { issues?: { message: string }[] }).issues;
    assert.ok(Array.isArray(issues), `expected a ZodError, got ${String(err)}`);
    return issues.map((issue) => issue.message);
  }
  assert.fail("expected the call to throw");
}

const booking = {
  shopId: SHOP_ID,
  serviceId: SERVICE_ID,
  date: "2026-12-21",
  time: "10:30",
  customerName: "Alex Rivera",
  customerPhone: "+1 (555) 123-4567",
};

const walkIn = { ...booking };

const shop = {
  name: "Corner Cuts",
  owner_display_name: "Alex Rivera",
  slug: "corner-cuts",
  timezone: "America/New_York",
};

const service = { name: "Haircut", duration_minutes: 30, price_cents: 3500 };

const hourRow = { weekday: 1, open_time: "09:00", close_time: "17:00", is_closed: false };

const link = (label: string) => ({ label, url: "https://example.com" });

describe("booking messages (booking.functions.ts)", () => {
  it("accepts a valid booking", () => {
    assert.equal(CreateBookingInput.safeParse(booking).success, true);
  });

  it("a one-letter name gives 'Enter your full name'", () => {
    assertMessage(
      CreateBookingInput,
      { ...booking, customerName: " A " },
      ["customerName"],
      "Enter your full name",
    );
  });

  it("a short phone gives 'Enter a valid phone number'", () => {
    assertMessage(
      CreateBookingInput,
      { ...booking, customerPhone: "555 12" },
      ["customerPhone"],
      "Enter a valid phone number",
    );
  });

  it("letters in the phone give the phone-characters message", () => {
    assertMessage(
      CreateBookingInput,
      { ...booking, customerPhone: "call me maybe" },
      ["customerPhone"],
      PHONE_CHARACTERS,
    );
  });
});

describe("walk-in messages (walk-in.functions.ts)", () => {
  it("accepts a valid walk-in", () => {
    assert.equal(WalkInInput.safeParse(walkIn).success, true);
  });

  it("a one-letter name gives 'Enter your name'", () => {
    assertMessage(
      WalkInInput,
      { ...walkIn, customerName: "A" },
      ["customerName"],
      "Enter your name",
    );
  });

  it("a short phone gives 'Enter a valid phone number'", () => {
    assertMessage(
      WalkInInput,
      { ...walkIn, customerPhone: "555 12" },
      ["customerPhone"],
      "Enter a valid phone number",
    );
  });

  it("letters in the phone give the phone-characters message", () => {
    assertMessage(
      WalkInInput,
      { ...walkIn, customerPhone: "call me maybe" },
      ["customerPhone"],
      PHONE_CHARACTERS,
    );
  });
});

describe("account messages (account.functions.ts)", () => {
  it("accepts a profile update and an empty phone", () => {
    assert.equal(UpdateProfileInput.safeParse({ full_name: "Alex", phone: "" }).success, true);
  });

  it("a one-letter name gives 'Enter your full name'", () => {
    assertMessage(UpdateProfileInput, { full_name: "A" }, ["full_name"], "Enter your full name");
  });

  it("letters in the phone give the phone-characters message", () => {
    assertMessage(UpdateProfileInput, { phone: "ext. 12" }, ["phone"], PHONE_CHARACTERS);
  });

  it("the wrong confirmation word gives 'Type DELETE to confirm'", () => {
    assert.equal(DeleteAccountInput.safeParse({ confirmation: "DELETE" }).success, true);
    assertMessage(DeleteAccountInput, { confirmation: "remove" }, [], "Type DELETE to confirm");
  });
});

describe("survey messages (survey.functions.ts)", () => {
  const survey = { token: SHOP_ID, rating: 5, message: "Great cut, thanks!" };

  it("accepts a valid survey answer", () => {
    assert.equal(SubmitSurveyFeedbackInput.safeParse(survey).success, true);
  });

  it("a very short message gives 'Tell us a little more'", () => {
    assertMessage(
      SubmitSurveyFeedbackInput,
      { ...survey, message: " ok " },
      ["message"],
      "Tell us a little more",
    );
  });
});

describe("owner messages (owner.functions.ts)", () => {
  it("accepts a valid new shop", () => {
    assert.equal(CreateShopInput.safeParse(shop).success, true);
  });

  it("a one-letter provider name gives 'Enter the provider's name'", () => {
    assertMessage(
      CreateShopInput,
      { ...shop, owner_display_name: "A" },
      ["owner_display_name"],
      "Enter the provider's name",
    );
  });

  it("an unknown time zone in an edit gives 'Choose a time zone from the list'", () => {
    assertMessage(
      UpdateShopInput,
      { shopId: SHOP_ID, patch: { timezone: "Mars/Olympus_Mons" } },
      ["patch", "timezone"],
      "Choose a time zone from the list",
    );
  });

  it("capitals and spaces in the slug give the slug message", () => {
    assertMessage(
      CreateShopInput,
      { ...shop, slug: "Corner Cuts" },
      ["slug"],
      "Use lowercase letters, numbers, and hyphens only",
    );
  });

  it("a review link that isn't a link gives 'Enter a full link starting with https://'", () => {
    assertMessage(
      UpdateShopInput,
      { shopId: SHOP_ID, patch: { google_review_url: "https://" } },
      ["patch", "google_review_url"],
      "Enter a full link starting with https://",
    );
  });

  it("a review link without https gives 'The review link must start with https://'", () => {
    assertMessage(
      UpdateShopInput,
      { shopId: SHOP_ID, patch: { google_review_url: "http://g.page/r/corner-cuts" } },
      ["patch", "google_review_url"],
      "The review link must start with https://",
    );
  });

  it("a one-letter service name gives 'Service name is required'", () => {
    assertMessage(ServiceFields, { ...service, name: "A" }, ["name"], "Service name is required");
  });

  it("a 4-minute service gives 'Duration must be at least 5 minutes'", () => {
    assertMessage(
      ServiceFields,
      { ...service, duration_minutes: 4 },
      ["duration_minutes"],
      "Duration must be at least 5 minutes",
    );
  });

  it("closing before opening gives 'Closing time must be after opening time'", () => {
    assert.equal(HourRow.safeParse(hourRow).success, true);
    assertMessage(
      HourRow,
      { ...hourRow, open_time: "17:00", close_time: "09:00" },
      [],
      "Closing time must be after opening time",
    );
  });
});

describe("custom link messages (social-links.ts)", () => {
  it("a link with no label gives 'Add a label'", () => {
    assert.deepEqual(
      thrownMessages(() => normalizeCustomLinks([link("  ")])),
      ["Add a label"],
    );
  });

  it("a 31-character label gives 'Labels can be 30 characters max'", () => {
    assert.deepEqual(
      thrownMessages(() => normalizeCustomLinks([link("x".repeat(31))])),
      ["Labels can be 30 characters max"],
    );
  });

  it("a sixth link gives 'You can add up to 5 custom links'", () => {
    const sixLinks = Array.from({ length: 6 }, (_, i) => link(`Link ${i + 1}`));
    assert.deepEqual(
      thrownMessages(() => normalizeCustomLinks(sixLinks)),
      ["You can add up to 5 custom links"],
    );
  });

  // R20, last paragraph: updateShopLinks parses ShopLinksInput first, so these two
  // limits are refused there with zod's default wording, before normalizeCustomLinks runs.
  it("ShopLinksInput refuses a long label first, without our wording", () => {
    const messages = messagesAt(
      ShopLinksInput,
      { shopId: SHOP_ID, links: { custom: [link("x".repeat(31))] } },
      ["links", "custom", 0, "label"],
    );
    assert.equal(messages.length, 1);
    assert.notEqual(messages[0], "Labels can be 30 characters max");
  });

  it("ShopLinksInput refuses a sixth link first, without our wording", () => {
    const sixLinks = Array.from({ length: 6 }, (_, i) => link(`Link ${i + 1}`));
    const messages = messagesAt(ShopLinksInput, { shopId: SHOP_ID, links: { custom: sixLinks } }, [
      "links",
      "custom",
    ]);
    assert.equal(messages.length, 1);
    assert.notEqual(messages[0], "You can add up to 5 custom links");
  });
});

describe("service category (spec R19 and fallbacks)", () => {
  it("partial service update has no category", () => {
    const parsed = UpdateServiceFields.parse({ is_active: false });
    assert.deepEqual(parsed, { is_active: false });
    assert.equal("category" in parsed, false);
  });

  it("a new service without a category gets hair_barber", () => {
    assert.equal(CreateServiceFields.parse(service).category, "hair_barber");
  });

  it("onboarding category defaults to hair_barber", () => {
    const parsed = CreateShopInput.parse({ ...shop, services: [service] });
    assert.equal(parsed.services[0].category, "hair_barber");
  });
});

describe("shop time zone fallback", () => {
  it("an unknown time zone when creating a shop is saved as America/Chicago", () => {
    const parsed = CreateShopInput.parse({ ...shop, timezone: "Mars/Olympus_Mons" });
    assert.equal(parsed.timezone, "America/Chicago");
  });
});

/** The same list as the check on the expense tables (drizzle 0025). */
export const EXPENSE_CATEGORIES = [
  "rent",
  "supplies",
  "resale_products",
  "wages",
  "insurance",
  "licenses_training",
  "marketing",
  "software_phone",
  "equipment",
  "repairs",
  "other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_NAMES: Record<ExpenseCategory, string> = {
  rent: "Rent",
  supplies: "Supplies",
  resale_products: "Products to resell",
  wages: "Wages",
  insurance: "Insurance",
  licenses_training: "Licenses and training",
  marketing: "Marketing",
  software_phone: "Software and phone",
  equipment: "Equipment",
  repairs: "Repairs",
  other: "Other",
};

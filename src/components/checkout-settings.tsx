import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { parsePercent, percentText } from "@/lib/money-input";
import { updateShop } from "@/lib/owner.functions";
import type { SaleSettings } from "@/lib/sale-totals";

const MAX_TAX_THOUSANDTHS = 30_000;
const MAX_CASH_DISCOUNT_THOUSANDTHS = 20_000;
/** The cash discount is saved in hundredths of a percent, tax in thousandths. */
const THOUSANDTHS_PER_BASIS_POINT = 10;

const inputClass =
  "bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface focus:border-primary focus:outline-none";

export function CheckoutSettings({ shopId, saved }: { shopId: string; saved: SaleSettings }) {
  const qc = useQueryClient();
  const [taxRate, setTaxRate] = useState(percentText(saved.taxRateThousandths));
  const [taxServices, setTaxServices] = useState(saved.taxServices);
  const [taxProducts, setTaxProducts] = useState(saved.taxProducts);
  const [cashDiscount, setCashDiscount] = useState(
    percentText(saved.cashDiscountBasisPoints * THOUSANDTHS_PER_BASIS_POINT),
  );

  const taxThousandths = parsePercent(taxRate);
  const cashThousandths = parsePercent(cashDiscount);
  const taxError =
    taxThousandths === null || taxThousandths > MAX_TAX_THOUSANDTHS
      ? "Enter a rate from 0 to 30, such as 8.25"
      : null;
  const cashError =
    cashThousandths === null ||
    cashThousandths > MAX_CASH_DISCOUNT_THOUSANDTHS ||
    cashThousandths % THOUSANDTHS_PER_BASIS_POINT !== 0
      ? "Enter a percentage from 0 to 20, such as 4"
      : null;

  const save = useMutation({
    mutationFn: () =>
      updateShop({
        data: {
          shopId,
          patch: {
            tax_rate_thousandths: taxThousandths ?? 0,
            tax_services: taxServices,
            tax_products: taxProducts,
            cash_discount_basis_points: (cashThousandths ?? 0) / THOUSANDTHS_PER_BASIS_POINT,
          },
        },
      }),
    onSuccess: () => {
      toast.success("Checkout settings saved.");
      qc.invalidateQueries({ queryKey: ["owner", "shops"] });
      qc.invalidateQueries({ queryKey: ["checkout", shopId] });
      qc.invalidateQueries({ queryKey: ["public"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm">
      <div className="flex flex-col gap-1">
        <h2 className="font-headline-md text-headline-md text-on-surface">Tax and cash discount</h2>
        <p className="text-on-surface-variant text-body-md">
          Tax is added on top of your listed prices. Ask your state or your accountant which rate
          applies and what's taxable: we don't decide that for you.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-label-md text-label-md text-on-surface-variant">
            Sales tax rate (%)
          </span>
          <input
            inputMode="decimal"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
            className={inputClass}
          />
          {taxError && <span className="text-error text-label-sm">{taxError}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-label-md text-label-md text-on-surface-variant">
            Cash discount (%)
          </span>
          <input
            inputMode="decimal"
            value={cashDiscount}
            onChange={(e) => setCashDiscount(e.target.value)}
            className={inputClass}
          />
          {cashError && <span className="text-error text-label-sm">{cashError}</span>}
          <span className="text-text-muted text-label-sm">
            0 is off. Your listed price is the card price. Clients who pay all of it in cash get
            this much off services and products, and your shop page says so.
          </span>
        </label>
      </div>
      <fieldset className="flex flex-wrap gap-6">
        <legend className="font-label-md text-label-md text-on-surface-variant mb-2">
          Charge tax on
        </legend>
        <label className="flex items-center gap-2 text-on-surface">
          <input
            type="checkbox"
            checked={taxServices}
            onChange={(e) => setTaxServices(e.target.checked)}
          />
          Services
        </label>
        <label className="flex items-center gap-2 text-on-surface">
          <input
            type="checkbox"
            checked={taxProducts}
            onChange={(e) => setTaxProducts(e.target.checked)}
          />
          Products
        </label>
      </fieldset>
      <button
        type="button"
        onClick={() => save.mutate()}
        disabled={save.isPending || taxError !== null || cashError !== null}
        className="self-start bg-primary text-on-primary rounded-lg px-5 py-2.5 font-label-md font-bold disabled:opacity-50"
      >
        {save.isPending ? "Saving…" : "Save checkout settings"}
      </button>
    </section>
  );
}

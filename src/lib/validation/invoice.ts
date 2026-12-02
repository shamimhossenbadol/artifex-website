// Saved invoices (ADR-094): the invoice maker's form is stored as JSON, so it is checked with
// this schema when it is saved and again when it is reopened. Limits match the form's inputs.
import { z } from "zod";
import {
  ADVANCE_METHODS,
  DOCUMENT_KINDS,
  INVOICE_TERMS,
  INVOICE_UNITS,
  SIGNATURE_LIFT_MAX_MM,
  TERMS_GAP_MAX_MM,
  type AdvanceMethod,
  type DocumentKind,
  type InvoiceDraft,
  type InvoiceTermId,
} from "@/lib/invoice";

/** z.enum needs a non-empty tuple; these lists come from the form's own constants. */
const tuple = <T extends string>(values: readonly T[]) => values as [T, ...T[]];

/** More rows than one A4 page can hold; just a sanity cap. */
export const MAX_SAVED_ITEMS = 200;
export const MAX_SAVED_RE_ADVANCES = 50;

const text = (max: number) => z.string().max(max);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const method = z.enum(tuple<AdvanceMethod>(["", ...ADVANCE_METHODS.map((m) => m.value)]));
const key = z.number().int().nonnegative();

export const invoiceDraftSchema = z.object({
  kind: z.enum(tuple<DocumentKind>(DOCUMENT_KINDS.map((k) => k.value))),
  date: day,
  invoiceNumber: z.string().regex(/^\d{0,6}$/),
  customerName: text(80),
  customerPhone: text(30),
  customerAddress: text(240),
  items: z
    .array(
      z.object({
        key,
        description: text(120),
        quantity: text(12),
        unit: z.enum(tuple<string>(INVOICE_UNITS)),
        unitPrice: text(14),
      }),
    )
    .min(1)
    .max(MAX_SAVED_ITEMS),
  discount: text(14),
  advance: text(14),
  advanceMethod: method,
  reAdvances: z
    .array(z.object({ key, amount: text(14), date: day, method }))
    .max(MAX_SAVED_RE_ADVANCES),
  signatureSide: z.enum(["left", "right"]),
  signaturePosition: z.enum(["auto", "bottom", "up"]),
  signatureLift: z.number().int().min(0).max(SIGNATURE_LIFT_MAX_MM),
  terms: z
    .array(z.enum(tuple<InvoiceTermId>(INVOICE_TERMS.map((t) => t.id))))
    .max(INVOICE_TERMS.length),
  termsGap: z.number().int().min(0).max(TERMS_GAP_MAX_MM),
  salesman: text(60),
}) satisfies z.ZodType<InvoiceDraft>;

/** The number typed into the hidden reopen box (ADR-095): 1–6 digits, e.g. "88" or "000088". */
export const savedInvoiceNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{1,6}$/);

export const savedInvoiceIdSchema = z.number().int().positive();

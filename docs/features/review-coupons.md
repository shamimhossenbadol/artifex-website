# Review coupons (ADR-125)

Customers who **bought** review us on the website and get a coupon for their next purchase.

## Flow

1. **Salesman** (lead app `/lead`, after a sale): taps the **gift** button in the header. The phone calls `POST /api/showroom/review-invites` (Bearer phone token, ADR-116). The server answers `{ url, expiresAt, couponsEnabled, qr: { size, path } }` and the app shows the QR full screen (screen kept awake). "New customer" makes a fresh link. 401 → the app asks for a new connect code; 429 → 40 links per phone per Dhaka day reached.
2. **Customer** scans → `/review/<token>`: the usual review form, headlined "get a coupon for up to 10% off" while coupons are on. Submit → the link is used up, the review is stored **PENDING** (source `invite`) and the coupon (`AFX-XXXX-XXXX`) opens as a ticket in a centred dialog with a Copy button (ADR-126); "Show my coupon" reopens it. The discount isn't shown.
   - Expired (7 days), unknown or malformed link → "This link has expired" with a link to `/review`.
   - Used link opened again → the same coupon code (until revealed), or "we've got your review".
3. **Owner/staff at the next purchase**: Admin → Reviews → **Coupons** → type the code → **Reveal discount** (confirm). The percent shows once and the coupon is used; a second reveal is refused.

The generic `/review` page never gives a coupon. The admin switch turns coupons off for new reviews; links still work (review only), and coupons already given can still be revealed.

## Odds

`drawCouponPercent` (`src/lib/review-coupons.ts`): roll 0–99; < 80 → 1–3%, < 95 → 3–5%, else 5–10% (whole percent, uniform within the tier). Randomness from `node:crypto`.

## Security

| Threat | Guard |
|---|---|
| Non-buyer gets a coupon | Links only from a connected, active salesman phone; generic `/review` has none |
| Link reused or shared | One transaction claims it with `usedAt IS NULL AND expiresAt > now`; 7-day expiry |
| Guessing a link | 128-bit token; only its SHA-256 is stored |
| Guessing a coupon | Lookup and reveal are admin-only (`requireAdmin`); ≈ 8.5 × 10¹¹ codes |
| Coupon used twice | Reveal is a conditional update; only the first call gets the percent |
| Link leaks via Referer or search | `referrer: no-referrer`, `noindex, nofollow` |
| Phone stolen | Owner removes the phone (ADR-116); 40 links per day cap |
| Salesman farming coupons | Each coupon names the salesman; the owner sees them in the Coupons list |

## Files

- Schema: `ReviewInvite`, `ReviewCoupon`, `SiteSetting.reviewCouponsEnabled` (`prisma/migrations/20261208010000_review_coupons`)
- `src/lib/review-coupons.ts`, `src/lib/qr.ts`
- `src/server/repositories/review-coupon.repo.ts`, `src/server/services/review-coupon.service.ts`
- `src/app/api/showroom/review-invites/route.ts`
- `src/server/actions/review.actions.ts` (`submitInvitedReviewAction`), `src/server/actions/review-coupon.actions.ts`
- `src/app/(site)/review/[token]/page.tsx`, `src/components/reviews/CouponCard.tsx`, `ReviewForm.tsx` (`invite` prop)
- `src/components/lead-app/InviteScreen.tsx`
- `src/app/admin/(panel)/reviews/coupons/page.tsx`, `src/components/admin/reviews/CouponControls.tsx`
- Tests: `tests/unit/review-coupons.test.ts`

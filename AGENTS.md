# opencourier-request-web

## Overview

The partner (restaurant) facing request UI: Next.js 14, React, Radix UI, Tailwind,
react-hook-form, zod. Dev server on port 3090, using the backend's `partner` API.

**Read the workspace rulebook first: [`../AGENTS.md`](../AGENTS.md).** This repo sits inside the co-op workspace, and that file binds it: co-op values, locked decisions, domain language, boundaries, and the skill workflow every change goes through ("How work gets done here"). Tools that stop at this repo's git root will not find it on their own. This file only adds what is specific to this component.

## Key files

| File | Owns |
|---|---|
| `src/pages/api/partner-auth/` | Server-side login and logout; sets the httpOnly `oc_partner_session` cookie |
| `src/pages/api/partner-proxy/[...path].ts` | Attaches the bearer token server-side and forwards to the backend |
| `src/utils/partnerSession.ts` | Reads `MANUAL_REQUEST_PROXY_TARGET`, the backend address |
| `src/pages/manual-request/` | The request form itself |
| `src/modules/saved-customers/` | Saved customers: the Customers page (`/manual-request/customers`), the order form's picker and save tick (spec 0005) |
| `src/modules/manual-request/utils/geocode.ts` | The address lookup, from the browser to public Nominatim, giving up after 8 s; `addressPinKey` says when a map point no longer fits its address |
| `src/modules/manual-request/utils/orderForm.ts` | The order form's rules (spec 0006): the total and its cents, Ready in, the rider note, price expiry, the search area |
| `src/modules/portal/components/PortalFrame.tsx` | The frame every page sits in, and the sign in gate (there is no `/login` page) |

## Commands

Yarn 1.22, **not Corepack**: run `node node_modules/.bin/next dev -p 3090` and
`node node_modules/.bin/jest`. Lint: `npx yarn@1.22.22 lint` (or `node node_modules/.bin/eslint --ext .js,.ts,.jsx,.tsx src`;
row 129): Next's `next/core-web-vitals` plus `i18next/no-literal-string`, so text written between JSX tags fails it and
goes in `src/i18n/resources` (en.ts and el.ts) instead; tests are exempt. `--max-warnings 1` is the measured baseline
(the co-op's sign, an `<img>` kept on purpose in `OpenCourierSign.tsx`): fixing it, lower the number in `package.json`. `next build` also runs this
ESLint now, so a lint error fails the build. The rule runs in `jsx-text-only` mode: it misses text in `{"..."}`, ternary
strings and attributes such as `placeholder` or `aria-label` (`jsx-only` flags about 180 non text strings), so check those by eye. Full list in the workspace rulebook.

## Gotchas

- The look comes from the workspace's `design-system-new/` (spec 0082): `src/admin-web-components/styles/theme.css` and
  `src/tailwind-config/opencourier-theme.ts` are generated copies, never edited here. `opencourier-design-system/` is the old one.
- The browser never holds a credential. Never add an API key path, not even as a fallback.
- Money goes to the backend in whole cents: `orderTotalValue` 1250 is 12,50 € (decision 27.5; the column is
  an `Int`, and `formatMoney` divides by 100). Never send a euro decimal.
- cmdk 1.x writes `data-disabled="false"` on every enabled item, so a Tailwind `data-[disabled]:` variant
  matches them all; use `data-[disabled=true]:` (`Command.tsx`). JSDOM applies no Tailwind, so a tap that
  CSS blocks only shows in a real browser: check pickers by tapping, not with Enter.
- A test order with the save tick on and an already saved phone updates that saved customer (spec 0005,
  AC-4). Never reuse a fixture customer's phone in a test order.
- The partner proxy forwards a body only for POST, PATCH and PUT, and only a real one: Next.js turns no
  body into `{}`, which the backend would read as a body it never asked for.
- A dispatch stop (spec 0014, 0095): a strip on every page shows the backend's own sentence from `GET /dispatch-state` through the
  partner proxy, read every minute while the tab is visible; a refused quote already carries the same sentence.
- The drop off point is the pin the restaurant confirmed on the map (spec 0016). `confirmedPin` keeps the point and the
  `addressPinKey` it was confirmed for, and `isPinConfirmed` derives the state on every render; an address edit clears the
  point and its full address text. Get price and the dialog's Save never look an address up ("Show on map" does).
- Leaflet loads only through `PinMap`'s `next/dynamic` with `ssr: false` (it needs `window`); react-leaflet is ESM only and
  next/jest does not transform it, so tests mock `PinMapCanvas`. The map's box needs `isolate`, or Leaflet's z-index (up
  to 1000) paints over the sticky header and the fixed Get price bar.
- Floor and doorbell are their own fields (`dropoffFloor`, `dropoffDoorbell`; saved customer `floor`, `doorbell`;
  `addressLine2` is no longer written). `dropoffSellerNotes` is the note alone; `dropoffNotes` keeps "Floor: · Doorbell:"
  for admin, cut to its 255 character column by character (`Array.from`), never splitting an emoji.
- Polling goes through `usePolledFetch` (spec 0017): every 30 s while the tab is visible, the loading line on the first
  load only, no overlap, and an answer older than the latest request is dropped. A 401 from the partner proxy is handed to
  `PortalFrame` through `onPartnerUnauthorized` (`src/api/partnerSessionEvents.ts`), which checks the session again; only
  that path shows "Your session ended". The session route answers 502 and keeps the cookie on a backend outage, and
  clears it only on 401 or 403, so an outage never signs a restaurant out.
- The restaurant's name, pause and busy state are read once, by `PortalProfileProvider` (`src/modules/portal/portalProfile.tsx`, spec 0095);
  a page takes them with `usePortalProfile()` and never polls for itself. The order form keeps its own single read, on purpose: a poll must
  not change the pickup of an order being typed. A new strip is a new part in `RestaurantStrips.tsx`, not a box on one page.
- The partner list and reads refuse an ended order older than the co-op's period with a sentence; show the backend's
  message, never a generic error (spec 0017).

- The order code (spec 0021) is `orderCodeOf` (`src/utils/orderCode.ts`): the last 6 characters of the delivery id, the
  same rule as adminweb's `shortId` and the courier app's `orderCodeOf`. Change all three together, or the rider's code
  stops matching the restaurant's.

- Loading, empty, failed and not refreshed are the four parts of `src/modules/portal/components/PageState.tsx` (spec 0096). `PageStale` stays
  mounted with `text={null}`: a screen reader hears only a change inside a box it already knew.
- An order's steps and its "what happens next" sentence come only from `src/modules/manual-request/utils/orderSteps.ts`, the rider's line from
  `riderLine.ts` beside it. A new backend status needs a step, a sentence and a badge word, or the page shows no steps.
- The order's page is keyed by its delivery id, so no dialog or state of one leg survives into another. Keep the key.
- A page opens Message Dispatch about an order with `useDispatchChat().open({ deliveryId })` (`src/modules/chat/dispatchChat.ts`). A draft keeps its order.
- A dialog mounted only while open passes `useReturnFocus()` to `onCloseAutoFocus`; a button that goes with its own action uses `useFocusAfterAction`.
- The postal code has no box (spec 0096, AC-26): it comes from the address search, and a retyped street or town clears it.

- `usePolledFetch` resets its answer only when `load` or `enabled` change; a new `intervalMs` keeps the data on screen and only changes the period (Message Dispatch, spec 0034, polls every 5 s open and 30 s closed). Message Dispatch's seen mark is one localStorage key per signed in email (`chatSeenKey`).

- `mapDeliveryInputForPartner` (`src/api/manualRequestApi.ts`) builds the partner API body field by field: a new field the form
  sends must be named there too, or it never reaches the backend and every test that mocks the hook stays green (row 9's
  `boxSize` was dropped this way; `manualRequestApi.boxSize.test.ts` checks the body). The box size goes with the delivery only.

- Multi leg orders (spec 0046): the leg rules are in `src/modules/manual-request/utils/legs.ts`; the form sends the legs one after
  another, leg 1 first (a later failure leaves the sent legs, and the order page's `OrderLegsSection` offers Retry from
  `GET /deliveries/:id/order-legs`). `legNumber` and `legCount` are named in `mapDeliveryInputForPartner`. `ReadyControls`
  takes `otherLegs` so a ready tap applies to every leg; a page showing a leg reads the legs again after any tap.
- Split at pickup (spec 0047): what the backend's `splitOutcome` means to the restaurant is worded only in
  `src/modules/legs/splitOutcome.ts`: `splitOutcomeLine` (SPLIT as "Split at pickup, now in N deliveries", LEFT as the didn't fit
  sentence) and `splitChargeNote` (what the split costs, never an amount; decision 11.10). A leg the split made has no cost
  (null until its first offer, then 0); every sentence must stay true if its charge is later taken back (cross check 5).

- `src/i18n/resources/serverEn.ts` and `serverEl.ts` are word for word copies of the backend's `src/localization/en.ts` and
  `el.ts` (only the export names differ). `src/i18n/translationsParity.test.ts` compares every code with the backend's files
  beside this repo, both ways (row 163), and skips with a warning when the backend folder is absent (`REQUIRE_BACKEND=1` makes that a failure): copy each new or reworded code
  in the same row. It compares with whatever that folder has checked out, uncommitted edits included, so a green run is evidence
  only against that tree.
- The orders page's Edit dialog lives in `src/modules/edit/EditDeliveryDialog.tsx` (rows 165, 168). It reads the order again only
  on the three edit refusals, shows times in browser time, and leaves a time box the restaurant did not touch out of the request
  (the server keeps it); it never sends the ready time, and never a tip (the server keeps a left out tip; row 169).
- A drop off business name is only what the restaurant typed, else `''` (row 140): never copy the customer's name into it,
  or riders' offers carry it before they accept. Anything that shows it falls back to the customer's name with `||`, not `??`.

- A failure the server never answered in words (no connection, an empty error answer, the proxy's 502, the backend's catch all 500 with
  code missing, `UNKNOWN`, `INTERNAL_ERROR` or `ERROR`) gets `NO_ANSWER_CODE` (`noWordsForTheRestaurant`, `src/api/manualRequestApi.ts`),
  and `serverMessage` answers undefined for it, so a page shows its own sentence (row 151). A new call path that builds its own error
  uses the same function.
- Password reset by email (row 153): `src/pages/api/partner-auth/forgot-password.ts` and `reset-password.ts` forward only the named fields
  (`src/utils/forwardPasswordReset.ts`) to the backend's public partner routes and set no cookie; the restaurant signs in again after.
  The backend counts them per caller address and per email (spec 0065), so every call to the backend passes the caller's
  address on with `forwardedForHeader` (`src/utils/forwardedFor.ts`); a new route that calls the backend does the same.
  A 429 is worded by status (`TOO_MANY_REQUESTS_CODE`, `isTooManyRequests`), never by the throttler's English.
- My Orders (spec 0097): `useOrderList` holds tab, text and page. Each answer carries `asked`, and one for another tab, text or page counts as none; the page number is kept with the list it was chosen for. `usePolledFetch` keeps an error with the `load` it came from, so pass a stable `load`.
- The order page stops reading once the order has ended, except while cancelled food may still come back (row 386, `returnedFoodKey`). A
  field an older server does not send is asked as `!== false` (`hadRider`) or shows nothing (`foodOutcome`).

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

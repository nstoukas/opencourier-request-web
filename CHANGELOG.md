# Changelog — co-op fork of `opencourier-request-web`

This fork adapts [Princeton-HCI/opencourier-request-web](https://github.com/Princeton-HCI/opencourier-request-web)
for a Greek workers' cooperative. In this fork, request-web is the **restaurant portal**,
where a signed-in restaurant places delivery requests.

Everything below sits on top of upstream `main` on the branch `fix/partial-address-form`
(63 commits, 26 July to 2 November 2026). Each entry names its commit, and the commit message
has the full reasoning and verification notes.

---
The server's split charge sentence of scope row 417 was copied on the branch `fix/weather-pay-words` on 26 December.

Scope row 416 (more pay per order in harsh weather, spec 0112, GA) was built on the branch `feat/harsh-weather-supplement` on 26 December, after its backend half. A strip says when harsh weather adds to the delivery price. The price before sending and the order's page say how much of it is for harsh weather and that all of it goes to the rider. A cancelled order says so only when the rider was paid it.

The new server sentences of scope row 415 (coming shifts and changing one date, spec 0111) were copied on the branch `feat/coming-shifts` on 25 December.

Scope row 414 (the restaurant is told when the co-op takes its charge back, spec 0110, GA) was built on the branch `feat/correct-cancel-waive-charge` on 25 December, after its backend half. A cancelled order says "The co-op took back its charge of €3.48" where the charge stood, on the order's page, in My Orders and beside each leg. It never says who waived it or why. Also fixed: in an order's list of legs, a leg its rider left because it didn't fit one box now says so. With an older server everything else reads as before. Tests by agy; reviewed by Fable and agy.

The two server sentences of scope row 412 were copied on the branch `fix/webhook-inner-addresses` on 25 December.

Scope row 408, tests only, on the branch `fix/storage-test-sees-assignment` on 25 December: the test that guards what the portal keeps in the browser also sees keys written by assignment, and a `set-cookie` header in any letter case.

The four server sentences of scope row 404 were copied on the branch `feat/pay-owed-after-outage` on 25 December.

Scope row 386 was built on the branch `feat/food-outcome-and-policy-names` on 25 December, after its backend half. When an order is cancelled after its pickup, the page says what happened to the food: the rider was told to bring it back, it was returned, it was not, or after 24 hours that nobody recorded it. An open order page keeps reading until there is an answer. With an older server everything reads as before.

Scope rows 387, 391, 392 and 401 were built on the branch `feat/second-round-greek-and-more` on 24 December, after their backend halves. Complaint refusals read in Greek, and an order no rider ever took has no complaint button. A wrong address shows a page with a way back. The keyboard keeps its place after a ready button, a refused save and Next. Small fixes: "Another customer", a mistyped email, no invented time on a delivered order, "The food is ready", and an order reference of at most 100 characters.

Scope rows 384 and 385 (after their backend halves) were built on the branch `feat/second-round-server` on 24 December. The customer's phone must be one that can be dialled. The price bar and the order keep a short address, "street number, town postcode", also for customers saved earlier. When nothing is found the page says to try the street alone.

The copied server sentences of scope rows 359 and 369 were added on the branch `feat/dispatch-second-round` on 24 December.

Scope row 361 (a restaurant saved without a region can order) was built on the branch `fix/second-round-majors` on 24 December. The pickup address needs a town, no longer a region, which the admin page leaves empty after an address search.

Scope row 348 (a restaurant isn't told to have food ready that already left) was built on the branch `fix/restaurant-food-already-left` on 24 December, after its backend half. When an admin gives an order to another rider after its pickup, the badge says "Changing rider", the page says the order has already left the shop, the steps stay at Picked up, and the ready buttons are gone. With an older server everything reads as before.

Scope row 334 (an offer an admin accepts for a rider is recorded as the admin's) was built in the backend on 23 December; here only its new sentence (`ACCEPTED_BY_ADMIN`, English and Greek) is copied, on the branch `feat/admin-accept-on-record`.

Scope row 327 (tabs and search on My Orders, spec 0097) was built on the branch `feat/orders-tabs-search` on 23 December, after its backend half. My Orders has two tabs, In progress and Finished, and one search box for a code, a customer or the restaurant's own reference. During a search each tab shows how many orders it found. The searched text is never in the address or in storage: it survives Back and goes with a reload or a sign out. Also here: a failed refresh no longer shows for a moment as "did not load" when the page asks for something else (`usePolledFetch`, so every page).

Scope row 315 (orders, customers and the other restaurant pages in the new design, spec 0096) was built on the branch `feat/orders-customers-new-design` on 23 December. My Orders shows cards in up to three columns, with plain status words. An order's own page shows its steps and one sentence about what happens next, and a message to dispatch can now carry the order it is about (`298e207`, `f2c439a`). The page no longer shows the vehicle or tips; the fields rarely read stand under More. The postal code box is gone: the code comes with the address search and goes when the street or town is retyped (`014fded`, `f1ff2d1`). Sign in, password reset, privacy and the chat panel have the new look, and a failed sign in says whether the password was refused or nobody answered (`8e44f6d`, `31df57f`). Loading, empty and failed pages look the same everywhere, with Try again. Reviewed by Fable: ten findings, eight fixed (`93609f1`). Tests by a Claude Sonnet agent, agy out of quota.

Scope row 314 (the frame and the order form in the new design, spec 0095) was built on 23 December. It changes the look and the order of things on the page; what an order asks, checks, prices and sends is the same, and the tests of what is sent pass with nothing they expect changed. First, the old admin mode nobody could reach is gone, with its `NEXT_PUBLIC_` settings, on the branch `chore/remove-admin-mode` (`ab4a72f`). Then, on `feat/order-form-new-design`: every page has the co-op's sign, the restaurant's own name, three links and three buttons at the top; paused, busy, disabled and a dispatch stop each have a strip on every page; Pause and Busy ask in a small dialog; the form has three parts, with the box size as three cards; the bar says how many fields are left to check; the map has large zoom buttons (`0d0a06c`). The page asks for the restaurant's state once instead of once per part. Reviewed by Fable: eleven small findings, all fixed (`1244cf5`). Tests by a Claude Sonnet agent, agy out of quota (`d3ccaad`).

Scope row 307 (new design foundation) was built on the branch `feat/new-design-foundation` on 22 December, from spec 0082. It changes the look only. Colours, corners and sizes come from two files generated from the design's `tokens.json` (`theme.css` and `opencourier-theme.ts`), copied byte for byte; a test compares them. Fields have a darker edge, outline buttons their own lighter one, cards are flat, and one focus ring is used everywhere, red buttons included. A button with a long Greek label on two lines grows instead of spilling. The order form keeps its 48 px controls and 16 px text at every width. Reviewed by Fable; tests written by agy; every page seen in a browser in Greek at 360, 768 and 1280 px. The seven server sentences of row 324 are copied too.

Scope row 325 (My Orders shows who each order is for) was built on the branch `feat/list-shows-customer` in the backend and here on 22 December. Each order in the list now shows its customer's name and address, in the same words as the order's own page (`48c7f79`). Most orders are stored with an empty address line, so both pages now build it from its parts with one shared function; the house number is never dropped. An order whose customer was erased says so instead, and a long name wraps, so the page has no sideways scroll at 360 px. Reviewed by Fable; tests written by agy; seen in a browser in Greek and English. The six webhook sentences of row 291, which this app had missed, are copied too, so the test that compares the words with the backend's passes again.

Scope row 297 (someone who comes back after an erase gets a new login email) was built on the branch `fix/login-email-on-return` in the backend and the admin site on 19 December. The server's new refusal, `RESTAURANT_NEEDS_EMAIL`, is copied here in English and Greek, so the test that compares the copies still passes. Restaurants never meet it.

Scope row 296 (an erase holds its request, and a person who comes back is handled) was built on the branch `fix/erase-holds-its-request` in the backend and the admin site on 19 December. The server's new refusal, `RESTAURANT_ERASED`, is copied here in English and Greek, so the test that compares the copies still passes. Restaurants never meet it.

Scope row 292 (the portal says in Greek that an order is too old to open) was built on the branch `fix/order-too-old-code` on 19 December, after its backend half. A restaurant's own ended order past the co-op's history days showed the server's English sentence in the Greek portal. The server now sends it with a code of its own and the number of days, and the portal says it in the reader's language: "This order is older than 30 days. The co-op can look it up for you." or «Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.» (`557589b`). An order that is not there still reads as not found. With a server older than this the English sentence shows, as before. Tests by agy (`0a5df60`), put backs redone by hand. Reviewed by Fable (approve with nits). 175 suites, 2349 tests pass.

Scope row 46, slice 4 (the restaurants' privacy notice, spec 0078, AC-21, AC-22 and AC-24 to AC-26, GA) was built on the branch `feat/privacy-slice-4` and merged in on 18 December, after its backend half. `/privacy` shows the restaurants' notice to anyone, signed in or not, with a Draft label until the co-op approves it; a link stands in the footer and under the sign in card. Signed in, the page starts with a ready sentence and link for the restaurant's own customers, in Greek and English, each with a Copy button. After the first approval, or one marked "Show this to everyone again", a signed in restaurant sees the notice once and one tap closes it; it never opens on the order form, over another dialog or for a draft, and only the browser remembers it was shown (`094b978`, `4bf806e`). The notice is drawn without making any HTML from its text, and it comes through a small route of this site, so the browser never learns the backend's address. The server's sentences were copied again, slice 3's included, which had been left out (`24ac541`). Reviewed by Fable (changes requested, all fixed): the route passes the reader's address on, so all readers are not counted as one at the backend's request limit, and the one time screen also waits while someone types (`4ff5a44`, `8579c60`). Tests by fresh Claude agents, agy out of quota (`e9368f2`, `8275172`). One test fails when code sets a cookie or storage key that the notice does not list. 173 suites, 2322 tests pass.

Scope row 46, slice 2 (a complaint whose words were erased, spec 0078, AC-7, GA) was built on the branch `feat/privacy-slice-2` and merged in on 17 December, after its backend half. Two years after a case closes the server erases the words people wrote in it. On the order's page a restaurant's own complaint then says "(text erased)" / «(το κείμενο διαγράφηκε)» where its words were, and where the co-op's note or reason was; the category, the dates and the finding stay. A "No fault" decision may never have had a note, so it gets no erased line. The server's two new refusal sentences are copied word for word, so the test that compares the copies still passes (`1419c25`). Reviewed by Fable (approve; its one finding, two screenshots in the commit, was fixed by taking them out of the commit before the branch was pushed). Tests by a fresh Claude agent, agy out of quota (`79901d0`). Rebased onto row 290 on 17 December; 166 suites, 2195 tests pass, `next build` passes, and the order pages render against the merged backend. Decision 46.50.

Scope row 290 (an order that is not there is said in the reader's language, from the backend's review of 16 December) was built on the branch `fix/delivery-not-found-words` and merged in on 16 December. Editing or cancelling an order the server does not know showed its English "Delivery not found" in the Greek portal; it now reads "This order was not found." or «Η παραγγελία δεν βρέθηκε.» (`19f2c86`). The sentence about an order older than the history period has the same code and is still in English only. 165 suites, 2209 tests pass.

Scope row 46, slice 1 (an old order loses its customer, spec 0078, GA) was built on the branch `feat/privacy-slice-1` and merged in on 16 December, after its backend half. When the server has erased the customer from an ended order, My Orders, the card of an order sent in legs and the order's page say "Customer details erased" («Τα στοιχεία του πελάτη διαγράφηκαν») in place of the name, phone, floor, doorbell and notes, with only the town under it. Such an order takes no new product report and no resend of a missing leg, because both need what was erased; the reports already sent and a complaint about the rider stay (`172c95a`, `f6c8116`). Reviewed by Fable (approve); from its findings the admin mode says the line for the pickup note too, one erased leg is enough for the legs card, and no dash is left where no town is known (`3c64ddc`). Tests by a fresh Claude agent, agy out of quota (`54af894`), with one added for each fix. Checked live: an ordinary order and an order in legs look as before; the dev database has no erased order, so that wording is covered by tests only. Decisions 46.25, 46.26 and 46.29. 164 suites, 2206 tests pass.

Scope row 283 (a typed address can be ordered with the address service down, from row 240's live check) was built on the branch `fix/typed-address-service-down` and merged in on 16 December. With the service not answering, Show on map opened no map, so a newly typed address could not be ordered. It now opens the map at the restaurant, or Volos centre without a pickup point, with the line spec 0073 gives, and refuses the pin until the map is moved to the customer's entrance; the saved customer dialog had the same dead end and follows the same rule. Too many requests and a lost session open no map, as before (`6616152`, tests `ec2b893`). Reviewed by Fable (pass); from its findings the line shows once instead of twice and the refusal names Volos centre when that is what the map shows (`a3ea07f`).

Scope row 281 (a note that is too long is refused in words, from row 266's fixer) was built on the branch `fix/note-length-in-words` and merged in on 15 December, with the backend half, which refuses a note over 255 characters with `PICKUP_NOTE_LENGTH` or `DROPOFF_NOTE_LENGTH`. The Edit dialog's pickup note box had no limit; it now stops at 255 characters with the counter the drop off note uses, and both refusals are copied in English and Greek (`e7d858b`, tests `52b5fe3`).

Scope row 280 (a full address never loses its house number, found in row 279) was built on the branch `fix/full-address-keeps-number` and merged in on 15 December. The full address line left the number out for a street that starts with it ("25 Μαρτίου" at number 25). No form could reach this today, since the number is sent inside the street; the line now keeps it whatever is sent (`6cd3e96`, tests `a0f9cca`).

Scope row 274 (remove the unused dependencies, from the Fallow run) was built on the branch `chore/remove-unused-packages` and merged in on 15 December. `lodash` and its types, which nothing used, are gone (`f370d0b`).

Scope row 275 (delete the storefront leftovers and unused components, from the Fallow run) was built on the branch `chore/delete-storefront-leftovers` and merged in on 15 December. 26 files no page reached are gone, mostly copies of adminweb's components, with the 14 packages only they used (`8cb540d`, `b1b77db`, `86311bf`). The script every page loads first drops from 321 kB to 206 kB. The suite is unchanged at 2134 passing tests.

Scope row 278 (the web apps install from scratch on Node 20, found in row 273) was built on the branch `fix/install-on-node-20` and merged in on 15 December. `@testing-library/jest-dom` 6.10.0 asks for Node 22 or newer, so `yarn install` refused on Node 20, the version this project uses. It is now `~6.9.1`, the last release that accepts Node 20 (`2eb3d6c`); it is used by tests only.

Scope row 273 (every package a component imports is declared, from the Fallow run) was built on the branch `fix/declared-packages` and merged in on 15 December. `requireindex`, which `src/lintGuard.test.ts` names, is now a declared dev dependency at the version already installed (1.1.0); no installed package changed.

Scope row 271 (map tiles come from a service the co-op chooses, spec 0077) was built on the branch `feat/coop-map-tiles` and merged in on 15 December. The pin map loaded its background from OpenStreetMap's public server, which told it roughly where each customer lives. It now draws the co-op's own map file of the Volos area from this app's own address (`/tiles/`, prepared by `./devup.sh tiles-data`), in Greek, through `src/modules/map/CoopTileLayer.tsx` and protomaps-leaflet 5.1.0, and asks no other host for anything; without the file the map keeps a plain background and says so, and the pin still works. `src/noPublicTiles.test.ts` fails if a public tile address comes back (`dc91e6a`, `3b35abf`, `e0237a9`, `307087f`; tests by agy `2dee8f2`). Reviewed by Sonnet (approve with nits). While ruling, a live check found that holding the map inside the area moved the customer's pin, which is the map's centre: zooming out and in near the edge, or turning a phone while zoomed out, left it up to 1.9 km away. Zooming out now stops where the view around the pin would leave the area, and after a resize or a newly picked address the map goes back on the pin exactly (`335886d`, `61ebc66`; tests on the real Leaflet by a fresh Claude subagent, agy out of quota, `79f0e2e`, `33ca476`).

Scope row 267 (a complaint can be decided as no fault, spec 0075) was built on the branch `feat/complaint-finding` and merged in on 13 December; the backend half was merged the same day. On the order page a decided complaint shows its finding word (No fault, Upheld, Unclear, in Greek too) in place of the "Outcome" heading, with the note under it; an old decision, or a finding the page does not know, keeps "Outcome" over its text. The three server sentences are copied and `COMPLAINT_OUTCOME_LENGTH` is removed (`34839b5`). Tests by a Claude subagent while agy was out of quota (`7c3ccec`, among them a value 5 check that nothing tallies findings), put backs redone by hand. Reviewed by Fable (approve). Verify is still owed.

Scope row 263 (a dispatch stop takes a written reason, from the test round) was built on the branch `fix/dispatch-stop-reason` and merged in on 13 December; the backend half was merged the same day. An admin's own short words for a stop (`reasonText`) now follow the stop sentence after a colon, as the backend's English does, on the order page's banner and on a refusal during a stop; they are shown as written, never translated (`8a2f835`, the colon `2ed8f86`). `DISPATCH_STOP_REASON_TEXT_LENGTH` and row 268's `ADMIN_DISPLAY_NAME_LENGTH` are copied word for word. Tests by a Claude subagent while agy was out of quota (`fdf69a6`), put backs redone by hand.

Scope row 250 (restaurant app cosmetic fixes from the test round) was built on the branch `fix/restaurant-cosmetic` and merged in on 13 December. Floor and doorbell boxes line up when a label wraps (CSS subgrid) in the order form and the customer dialog; placeholders read as examples ("π.χ. 3", "π.χ. Παπαδοπούλου"); the customer dialog's address label is plain, not capitals; the Edit dialog says it has no description on purpose, which stops Radix's warning; the header links, chat, Sign Out and ΕΛ/EN are 44 px targets; and the links' row fades on the side that has more (`7cdcf07`). Ruled out: the chat read mark clipping (not reproduced at 320 and 390 px), a `webcheck.js` width check (a workspace file) and a new phone navigation (a design decision). By review ruling the writer that builds the saved street line keeps its old body (`be80816`). The row first showed a street that ends with its number once ("Ermou 120", not "Ermou 120 120"), but that rule could not tell a repeat from "Πάροδος 3" at number 3, and it also built the pickup street sent on every quote and order. The operator ruled that a house number is never dropped, better shown twice (decision run9.61): `streetAndNumber` now always appends it, so a stored repeat reads "Ερμού 120 120" (`4fd6a0e`). Tests by a Claude subagent while agy was out of quota (`6d0a61b`) and, after the ruling, by a fresh Claude subagent (`817d518`, reading the quote and order bodies through the real form), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 249 (the customer name has a length limit, from the test round) was built on the branch `fix/customer-name-limit` and merged in on 13 December; the backend half, which refuses the same with `CUSTOMER_NAME_LENGTH` where a long name used to come back as a bare 500, was merged the same day. The order form and the saved customer dialog refuse a customer name over 100 characters ("Keep this to 100 characters", with the counter the floor and doorbell use), and `CUSTOMER_NAME_LENGTH` is copied (`d1ff339`). By review ruling the backend checks the pickup and business names the same way: `PICKUP_NAME_LENGTH`, `PICKUP_BUSINESS_NAME_LENGTH` and `DROPOFF_BUSINESS_NAME_LENGTH` are copied word for word, and since the pickup names come from the restaurant's profile, a profile name over 100 is said before the backend would refuse every order (`3d73019`). Tests by a Claude subagent while agy was out of quota (`bc4cce9`), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 246 (restaurant form and sign in wording, from the test round) was built on the branch `fix/form-sign-in-wording` and merged in on 13 December; the backend half, a restaurant's reset mail saying "on the sign in page" rather than "in the app", was merged the same day. The street label no longer mentions a PO box (the US original) and reads "Street and number". A malformed email at sign in is said as one before sending, instead of "email and password do not match", and by review ruling so is a 400 from the sign in route that names the email. Greek says «κωδικός πρόσβασης» for the password and «κωδικός επαναφοράς» for the emailed code all through sign in and reset (`ac4d1b0`, review rulings `853cc6b`). The new `server.mail.resetBodyWebsite` and the Greek `RESET_CODE_REFUSED` and `RESET_BY_EMAIL_OFF` are copied word for word (`7746bce`, `853cc6b`). Tests by a Claude subagent while agy was out of quota (`2606a52`), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 245 (a new saved customer is not "used", from the test round) was built on the branch `fix/customer-never-used` and merged in on 13 December; the backend half, where a customer's last use stays empty until an order makes or uses it, was merged the same day. A customer never used reads "not used yet" / «αχρησιμοποίητος» on the Customers card instead of "used less than a minute ago" (`c67cdce`). By review ruling the backend sorts on last use, or the day added when never used, so a new customer starts near the top and sinks like any other; the page's comments follow (`231f277`). Tests by a Claude subagent while agy was out of quota (`4b48e4a`: a hand Add or an Edit never marks a customer used, every order path does), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 242 (the order page shows the right times, from the test round), request-web half, was built on the branch `fix/order-times-right` and merged in on 13 December; the backend half, which keeps the estimate (`dropoffEta`) current, was merged the same day. The Schedule section showed the delivered moment as "Dropoff ready" and an estimate fixed at pricing. Now it reads "Picked up" only when the status (or the status a cancel came from) proves it, "Estimated delivery" while the order is on its way, "Delivered" or "Drop off time asked", then the deadlines; the ready time stays in the ready controls, the older admin mode view follows the same rules, and the labels match adminweb's (`748692b`). Tests by a Claude subagent while agy was out of quota (`dac985c`), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 235 (the notes the rider sees are said once, from the test round) was built on the branch `fix/notes-said-once` and merged in on 13 December, with its admin and courier app halves. The order page's detail list keeps the line breaks a note was written with (`whitespace-pre-line`), so a two line note reads as two lines (`fb6a2b3`). The courier app takes the floor and doorbell line this portal writes for admin (`composeAdminNote`) off the customer's note with a hand copy; a comment at both ends now says a wording change is made in both, in the same row (`9b19807`). Tests by a Claude subagent while agy was out of quota (`19b1834`, `composeAdminNote` pinned with the strings the courier app's tests use), put backs redone by hand. Reviewed by Fable (approve with nits).

At the merge `serverEn.ts` and `serverEl.ts` were made the backend's `en.ts` and `el.ts` again, word for word (`f7cec9d`): row 252's 15 `SETTING_*` codes, the new codes of rows 236, 253, 254 and 268, row 262's `NO_COURIER_AVAILABLE_SKIPPING`, `CANCELED_BY_ADMIN_WITH_NOTE` and the cancel templates row 255 worded, and row 246's reset mail sentence. Merged 13 December.

The same merge updated eleven older tests that pinned a screen another merged row had changed on purpose (`5cbefb8`); with these rows the suite is at **2036 passing tests** (157 suites), checked against the merged backend default `6535f66`.

Scope row 227 (the emergency contact is a callable number, from the test round) copied the backend's new code `EMERGENCY_PHONE_NOT_INTERNATIONAL` word for word (`125b9df`), which the parity test checks. Merged 13 December.

Scope row 240 (address lookup does not depend on the public map service, from the test round; spec 0073) was built on the branch `feat/address-search-via-backend` and merged in on 13 December, after the backend's address search route. The address search, Show on map and the pickup lookup at Get price no longer call the public map service from the browser: they ask `/api/partner-proxy/address-search`, the backend's route to the co-op's own service, and the old viewbox and 8 second browser timeout are gone. A search that does not answer shows one line ("Search isn't answering. Type the address and place the pin.") and opens Type it in the order form; too many searches has its own sentence, and a lost session is left to the portal's session check. `ADDRESS_SEARCH_UNAVAILABLE` is copied word for word (`f51ae8e`; tests by agy `86a7fc5`, put backs redone by hand; the full suite on the merged branch 1746 pass, the parity test against the merged backend included).

Scope row 247 (the product report form says why it cannot send, and that it sent, from the test round) was built on the branch `fix/product-report-form-says` and merged in on 13 December, after the backend's new list route. On an order with no items Send stayed grey with no reason, the choice rows had no labels or pressed state, and after a reload nothing showed a report had been sent, so duplicates were easy. Now the form says under Send what it still needs, the choice rows are labelled radio groups, and the sent reports show above the form, read again after each send, with the form fresh for another (`94ff59a`, `24e7aed`). An item named `__other__` is no longer taken for "Something else": the card keeps the pill's own value and cuts it only on send (`2594443`). Tests by agy (`6e00975`), put backs redone by hand.

Scope row 243 (a cancel and its charge are said on the restaurant page, from the test round) was built on the branch `fix/cancel-said-on-page` and merged in on 13 December, with the backend's half. A cancelled order now says who asked and any charge with its reason on the order page, My Orders and both leg lists, and an order with no items reads "No items listed" instead of an English "Package ×1" (`792cdfd`). Tests by agy (`4e09ba1`), put backs redone by hand.

Scope row 248 (ready and pause controls say when they cannot work, from the test round) was built on the branch `fix/controls-say-why` and merged in on 13 December. The +5, +10 and +15 buttons stayed on orders older than 3 hours, where the backend always refuses them, and while paused Get price was grey with no reason. Now the delays are hidden by the backend's own 3 hour rule on the backend's clock (read from `X-Server-Date`, which the proxy now passes on), they go away by themselves when the time runs out, and Get price says why it cannot be used (`565ff76`, review fixes `a88e5a1`). Tests by agy (`fc6238b`), put backs redone by hand. Reviewed by Fable (approve with fixes).

Scope row 241 (order pages show plain words and the order code, from the test round) was built on the branch `fix/order-pages-plain-words` and merged in on 13 December. The order page showed raw values ("MOTORCYCLE", "MEET AT DOOR"), the Edit dialog the admin's note, technical ids and coordinates, and My Orders the full internal id. Now every value is worded in the restaurant's language, the order code names the order wherever it appears (the toast too), the restaurant's reference has its own label, and the technical fields are gone (`716ff56`, review fixes `4013f91`). Tests by agy (`2bd5c92`), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 239 (addresses keep their house number, spec 0071, from the test round) was built on the branch `fix/house-number-kept` and merged in on 12 December. Most Volos streets have no house numbers on the public map, so picking a search result dropped the number the restaurant had typed, the list repeated the same street in Greek and English, and a saved customer's card showed the map's long text. Now the typed number is kept on the picked street ("Κουμουνδούρου 20"), the pin map says "The number isn't on the map. Check the pin." until the pin is confirmed or moved, the search asks for Greek first and shows at most 5 distinct short lines, the box and the customer card show "street number, town", and the order and the saved customer are sent with the numbered street and the confirmed pin (`c110efd`; review fixes after Fable `79e806a`: a street name's own number is never read as the house number; tests by agy `35520de`, 1476 pass, put backs redone by hand). Checked live in Chrome on 12 December: "Κουμουνδούρου 20" picked on a numberless Volos result was stored as the order's street with the confirmed pin, and the saved customer kept it too.

Scope row 220 (a stuck offer is visible and can be cleared; spec 0069) copied the new server codes `RIDER_HAS_JOB` and `STUCK_OFFER`, `STUCK_OFFER_PAIR`, `STUCK_OFFER_ADD_ON` word for word. Merged 12 December.

Scope row 218 (a dispatch stop pays the rider once, on the record; spec 0068) copied the three new pay event codes word for word (`a32ca26`). Merged 12 December.

Scope row 251 (every server sentence a person reads has Greek words, from the test round) copied the backend's new codes word for word (`5357f48`): the quote refusals `QUOTE_*`, the settings refusals `SETTING_*` and the chat group's `REPORT_LINE`. The order form's Get price already words a refusal by its code, so "no rider free" and "outside the area" now read in Greek. Tests by agy (`15bcd39`); plainer Greek after review (`d965336`). Merged 11 December.

Scope row 219 (Reassign offers only riders who can take the job, from the test round) added the server code `RIDER_OFFLINE` (an admin's reassign or hand offer to an Offline rider is refused); its wording is copied here word for word in both languages, which the parity test checks (merged 11 December).

Scope row 238 (the portal header fits a phone and a tablet, from the test round) was built on the branch `fix/portal-header-fits` and merged in on 11 December. At 390 and 820 px the page scrolled sideways and Sign Out was off the screen: the header's right hand group could shrink below its buttons, and the 768 px header box was too narrow for the links beside the labelled chat and Sign Out. The right hand group never shrinks now, the links take what is left and scroll sideways inside the header when short of room, the chat and Sign Out labels show from 1024 px (where the header box widens to 1024 px) and are named icons below, and the signed in email (squeezed to nothing before) is Sign Out's tooltip (`2db4664`; tests by agy `c8cc1d9`, class contracts, 1391 pass). Reviewed by Fable (approve with nits). Measured in headless Chrome: no sideways scroll and Sign Out on screen from 320 to 1280 px, Greek and English.

Scope row 206 (a request limit for each restaurant, spec 0065), request-web half, was built on the branch `feat/request-limit-per-account` and merged in on 4 December, in the unattended run, with the backend half. Every call this server makes to the backend (sign in, the session check, both reset routes, the partner proxy) carries `X-Forwarded-For` with the caller's own address appended (`forwardedFor.ts`; nothing when no address is known), so the backend counts each caller apart. A 429 is worded "Too many requests. Wait a minute and try again." («Πολλά αιτήματα. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.») on the order, edit, cancel and saved customer screens, which keep what was typed; a background refresh refused that way stays quiet, and a 429 on the session check never signs a restaurant out (`2784f4d`, review fixes `949ebb3`; tests by agy `2ecd6f4`, `fdc80eb`, 1384 pass). Reviewed by Fable (approve with nits). Checked live: through request-web, one restaurant's 31st request answered 429 while another restaurant's passed.

Scope row 193 (the English split size line names the size) needed the server's reworded sentence `BOX_SIZE_SET_BY_SPLIT` (the two sizes as size words, not the raw codes), copied word for word on the branch `fix/split-size-line-words` and merged in on 3 December, in the unattended run (`6b67594`). The copy test compares it with the backend's and fails with the old line (checked by hand in adminweb).

Scope row 188 (a split that keeps an assumed size is on the record, spec 0059) needed the server's new sentence `BOX_SIZE_CONFIRMED_BY_SPLIT` in both languages, on the branch `fix/split-confirms-assumed-size`, merged in on 2 December (`c9a046d`; test by agy `48521a6`). The copy tests fail with the sentence removed or a word changed (checked by hand).

Scope row 186 (Withdraw offer, spec 0058) needed only the server's new sentences (`OFFER_WITHDRAWN_BY_ADMIN`, its `WITH_REASON` variant, `OFFER_NOT_OPEN`), copied word for word on the branch `feat/withdraw-offer` and merged in on 1 December (`06c9c44`).

Scope row 184 (confirming an assumed size, spec 0057) needed only the server's new sentence `BOX_SIZE_CONFIRMED_BY_RESTAURANT`, copied word for word on the branch `feat/confirm-assumed-size` and merged in on 1 December (`9084d45`).

Scope row 182 (an admin finishes a picked up delivery for the rider, spec 0055) needed only the server's new sentences (`DROPPED_OFF_BY_ADMIN`, `ADMIN_FINISH_TOO_LATE`, the `FINISH_*` refusals), copied word for word on the branch `feat/admin-finish-for-rider` and merged in on 1 December (`6df3211`, `5f4d21b`).

Scope row 183 (REJECTED leaves the admin menu, spec 0056) needed only the server's new sentence `ADMIN_REJECTED_REFUSED`, copied word for word on the branch `fix/admin-rejected-refused` and merged in on 1 December (`b688afd`, `08e431b`). The existing copy test fails if it is missing (checked by hand).

Scope row 178 (the portal's edit sends only what the restaurant changed) was built on the branch `fix/edit-sends-only-changes` and merged in on 26 November, in the unattended run. It pairs with the backend half (`a597878`), which made those fields optional. Every save of the Edit dialog sent the order reference, both notes and the drop off point from the copy the dialog opened with, plus a fixed default for both verification rules, so a value changed through the API while the dialog was open was undone. Now the reference and each note are sent only when the box differs from the order the dialog last read (an emptied note sends `''`; a stored null over an empty box sends nothing), the point and both rules are never sent (the point left the input type, so the compiler refuses a caller that adds it back), and a save that changes nothing sends `{}` (decisions 178.8 to 178.10; `9ccd3be`). An order with no stored point can now be edited: the missing coordinates refusal and its two translations are gone. Tests by agy (`14d127a`, 1325 pass; one renders the real dialog over the real hook and checks the raw body; put backs by hand). Checked on dev: with the reference and both rules changed through the API while the dialog was open, a notes only save sent `{"dropoffNotes":" [row 178 check]"}` and the database kept all three. Reviewed by Fable; the nits that held were fixed (`011139f`).

Scope row 172 (a single order left taken but not accepted is completed or given back) needed only the server's new sentences here, copied word for word on the branch `fix/claimed-single-swept` and merged in on 26 November: `ACCEPTED_ALONE_BY_SWEEP`, `ACCEPT_GIVEN_BACK` and its reasons (`enum.acceptGivenBackReason`), in English and Greek. Row 163's test compares them with the backend's.

Scope row 169 (the portal's edit keeps the tip as it is) was built on the branch `fix/edit-keeps-tip` and merged in on 25 November, in the unattended run, after its backend half. The Edit dialog has no tip box, yet every save sent `tipByCustomer: 0`, so an order whose tip the restaurant's own system had set through the API lost it on any portal edit made before a rider held the order. The tip is rider pay. The edit now leaves the tip out, and the server keeps a left out tip as it is (decision 169.1; `db52d6d`, rebased as `ce68bcd`). Tests by agy (`9f63b93`, 1305 pass: the real update hook's body has no tip key; sending 0 or null fails them). Checked on dev: an API tip of 300 cents survived a notes only save in the portal, with no second `TIP_CHANGED` line.

Scope row 163 (every copied server sentence is checked against the backend) is tests only, written by agy on the branch `test/server-copies-checked` and merged in on 25 November. `src/i18n/translationsParity.test.ts` loads the backend's `en.ts`, `el.ts` and `event-messages.ts` from the sibling folder and compares every server group, English and Greek, and the event codes, both ways and word for word, so a copy that drifts from the backend fails the suite (`fbc04ca`, follow up `7fd4122`). The two copies' headers now name the test (`a462e2f`). It compares with whatever the backend folder has checked out. With no backend folder beside the repo it skips with a warning; `REQUIRE_BACKEND=1` turns that into a failure; a backend with a file missing fails, naming it. 1296 pass; every put back repeated by hand; reviewed by Fable.

Scope row 168 (the portal's edit keeps the order's times as they are) was built on the branch `fix/edit-keeps-times` and merged in on 25 November, in the unattended run, with its backend half. The Edit dialog cut each stored time to the minute and read it back as browser time, so every save moved the times by Athens's offset, and it invented a deadline (now plus one hour) where none was set. Now the boxes show the stored times in browser time, a box the restaurant leaves alone is left out of the request (the server keeps the time; decision 168.2), a changed box sends its time, a cleared one sends no time, and a half typed time refuses the save ("A time is not finished. Complete it or clear it." / its Greek). The ready time is never sent (`4826925`, `fa0a10f`). Tests by agy (`e93ec30`, `b30fae0` and after, 1271 pass; Athens zone pinned; put backs by hand); a notes only save on dev left every time unchanged to the second.

Scope row 165 (after a refused edit, the portal shows the order as it is now) was built on the branch `fix/edit-refusal-reload` and merged in on 25 November, in the unattended run. When the server refused a restaurant's edit, the Edit dialog showed the message but kept the restaurant's own values, so a second save sent the same stale edit. The dialog moved to `src/modules/edit/EditDeliveryDialog.tsx` (no test may sit under `src/pages`). On one of the three edit refusals (`PARTNER_EDIT_ORDER_ENDED`, `PARTNER_EDIT_POINT_HELD`, `PARTNER_EDIT_CHANGED`) it reads the order again, fills every box from it and says "The boxes now show the order as it is." / "Τα πεδία δείχνουν τώρα την παραγγελία όπως είναι."; the next save sends the order's current id, point and ready time; Save waits for the reread; any other failure keeps the typed values (`b0c8d8d`, review fix `8afbb8f`). The orders list is read again when the dialog closes. Tests by agy (`9ac0267`, `a350943`, 1249 pass; nine put backs by hand), checked on dev in both languages, reviewed by Fable. The dialog has no tip or drop off point box, so those are not shown.

Scope row 161 (the partner edit's status check is a conditional write) needed only the server's new refusal here: `PARTNER_EDIT_CHANGED`, "This order just changed. Look again before you save.", is copied word for word in English and Greek (`41af3a8`, merged in on 25 November), so the edit dialog can show it in the restaurant's language. Compared with the backend's by script; translation tests pass (73).

Scope row 160 (a restaurant's tip change is on the record) needed only the server's new sentence here: `TIP_CHANGED_BY_RESTAURANT` is copied word for word in English and Greek, together with rows 146 and 149's `ADD_ON_JOINED` and `ADD_ON_LEFT`, which this copy had missed, so both files match the backend's again (`53ac454`, merged in on 25 November). The portal shows no event lines yet; the copy keeps the files equal. Suite: 1232 pass.

Scope rows 151, 152 and 153, built in the unattended run of 24 November and merged in that night:
- **Failures the server never answered show the page's own sentence (row 151).** No connection, an error answer with no words in it, the proxy's 502 and the backend's catch all 500 now get the code `NO_ANSWER`, and every page shows its own sentence in the restaurant's language instead of "Request failed (HTTP 500)" or "Backend unreachable." (`ed11323`, review fix `e87dcd0`).
- **A restaurant resets its own password by email (row 153).** "Forgot your password?" on the sign in card asks for a code by email, then takes the 6 digit code and a new password, checked on the page first, then says to sign in again, and when the API key was switched off, to ask the co-op for a new one. Two server routes forward the calls to the backend, so the browser talks only to its own origin; no cookie is set. Run end to end on dev through Mailpit (`34da3f9`, review fix `deab9b8`).
- Tests for both by agy (`2f4106b`). Row 152's two partner edit refusals are copied word for word into the server template files (`b98411e`).
Each row was reviewed by Fable; the findings that held were fixed.

Scope row 140 (the drop off business name in offers) was built on the branch `fix/business-name-not-customer` and merged in on 24 November, with its backend half. When a restaurant left the business field empty, this app used to send the customer's name as the drop off business name, and riders' offers carried it before they accepted. Now an order sends only a business name the restaurant typed (trimmed), else an empty one; a new leg from the Retry carries only the source order's own business name, and never an older order's copied customer name. The order page falls back to the customer's name with `||`, so an empty business name never shows a blank heading (`d4e101a`, review nits `3151759`; tests by agy, `54a9850`). Reviewed by Fable; the findings that held were fixed.

Scope row 128 (auto accept takes stacked pairs) needed only the server's new event wording here: `ACCEPTED_TOGETHER_AUTOMATICALLY` is copied word for word in English and Greek, and the unused `STACK_NOT_AUTOMATIC` is deleted (`97632b5`, merged 23 November).

Scope row 133 (request-web's last lint warnings) was built on the branch `chore/lint-leftovers` and merged in on 23 November. The ready controls' effect now names the three ready fields it follows, so lint has no hook warning left; it still runs at the same moments and keeps a tap's answer until the page's copy changes. The lint limit drops to 2 warnings (the two logo images), and `@tanstack/react-table`, unused since row 129, is removed (`ba57789`, review fix `eae3705`; tests by agy, `384e5d1`). Reviewed by Fable; the findings that held were fixed.

Scope row 129 (lint and a hard coded text check) was built on the branch `chore/request-web-lint` and merged in on 23 November. request-web had no ESLint at all; now `yarn lint` runs Next's `next/core-web-vitals` set plus `i18next/no-literal-string`, so a sentence written between JSX tags fails lint (and `next build`) and belongs in the i18n files instead; tests are exempt. Its first run found 43 hard coded texts, all in upstream components and Storybook stories nothing imports, which were deleted. Three hooks that left out `t` now take it, so a message worded after a language switch follows the new language; the warning baseline is 3 (`689b23f`, review fixes `e0be78d`; guard test by agy, `4ad029d`). Reviewed by Fable; the findings that held were fixed.


## Security

### Partner credential moved out of the browser (Unit 3b) — `202f7ba`
- **Before:** a partner API key was compiled into the browser bundle through
  `NEXT_PUBLIC_MANUAL_REQUEST_API_KEY` and kept in `localStorage`. Anyone with devtools
  could copy it and submit deliveries as that restaurant.
- **After:** the browser never holds a credential.
  - Next.js route handlers under `src/pages/api/partner-auth/` handle login, session and
    logout, and set an **httpOnly** `oc_partner_session` cookie.
  - `src/pages/api/partner-proxy/[...path].ts` attaches the bearer token on the server.
  - The browser only ever talks to its own origin. The `/backend-api` rewrite is deleted.
- The API-key path was removed outright, not kept as a fallback. The "Sign Up" button went
  too, since the backend endpoint was removed (backend `ed3b762`).
- ⚠ The old key is still in this repo's upstream history, and `local.env` still carries
  upstream's Google Maps key. **Both need rotating**; deleting the lines doesn't undo the
  leak.

### Session cookie lifetime — `8859acf`
- The cookie's `Max-Age` was about 100 years for a token that lasts 36.5 days. The
  backend's `expiresIn` is in milliseconds, but `Max-Age` is in seconds. The value is now
  converted and floored so the cookie can never outlive its token.

## Added

On 2 November rows 29, 32, 31 and 28 were merged in. The GA rows (29 and 32) have the entries
below; rows 31 and 28 are recorded in the workspace's scope and walkthroughs.

### Greek interface (scope row 47, spec 0054, Beta) and its loose ends (scope row 124)
Built on `feat/greek-interface` and `fix/greek-loose-ends` and merged on 23 November, with the backend, adminweb and
courier app halves.
- The portal is in Greek by default with English available: i18next 25 and react-i18next 15, the language kept in the
  `oc_lang` cookie and read on the server, so the first render is already in it (a broken cookie reads as Greek), and a
  ΕΛ / EN switch in the header and on the sign in. `<html lang>` and the map's zoom tooltips follow it. `7fa4245` to
  `2e7d331`, `61a8363`, `df5d69e`
- Every word on the order form, the order page, the history, legs and cancel dialogs, saved customers, availability, the
  record, ready times, complaints, product reports and chat moved into `el` and `en` files. Dates and times in Athens
  time and the 24 hour clock in both languages, money `1.234,56 €` or `€1,234.56`, km and minutes with the language's
  decimal mark, so the wait record reads "0,3 λεπτά" (`2362ad6`). The order page shows a Greek address in Greek order;
  a typed address is sent exactly as before (`cf270ea`).
- Signed in, the switch also saves to the restaurant's account (`PUT partner/v1/auth/language`, through the partner
  proxy), and sign in follows the account's language, as admin does. `47bf80d`, `452d77f`
- Row 124: server refusals (with their numbers and times), the dispatch stop banner and the not accepting line read in
  the restaurant's language, from a copy of the backend's templates (`serverEn.ts`, `serverEl.ts`) and adminweb's
  renderer. An error with no code keeps its own message as before, a timeout reads the portal's own sentence in either
  language, and a sentence that cannot be worded falls back to the server's English instead of breaking the page.
  `6ca0033`, `e96abcb`, `24e61e1`
- Review fixes: the red cancel button reads Ακύρωση, messages kept on screen are translated when shown, "στη 01:05" at
  one o'clock and "στις" otherwise. `b30df78`, `c2b44fe`, `bfb67c8`; tests by agy, `75a364a`, `4c4aac4`, `8aba6c7`,
  `d78a8f1`, `158bdaf`. Reviewed by Fable (row 47) and a fresh Opus session (row 124).
- Still open: the three copies of the server's templates (backend, adminweb, here) are not checked against each other,
  other uncoded failures ("Backend unreachable.") still show developer English, and the Greek waits for a Greek
  speaking member's check before go live (scope row 127).

### Fixes from the cross family review of rows 79, 10 and 11
The cross family review (agy, `/crosscheck review`) that rows 79, 10 and 11 owed was given on 22 November;
its fixes were built on `fix/agy-owed-reviews` and merged the same day. Rows 79 and 11 needed no change here.
- Row 10: on an order page, "+ minutes" sent each other leg the ready time the page last read, so a
  second tap before the page read the legs again sent an old time, and the legs' times drifted apart
  (a leg rider who came early waited, charged to the restaurant). The controls now keep each leg's
  answer and send it while the page still shows the time it showed at that tap; on a leg's page the
  ready buttons wait until the order's legs were read once (a line says so meanwhile). `4a7dfbf`
- Row 10: the order page reads the other legs again every 30 s while the tab is visible, so another
  leg's new status and rider show without a reload. `8212a02`
- Row 10: an order card in the history with a leg missing from its list (on another page of it, or
  never sent) no longer offers Cancel all or the ready buttons, which acted on the legs shown only and
  left a live leg to be dispatched; it links to the order page, which reads every leg. `43c44f7`;
  tests by agy, `d3d38e3`.

### Complaints about a rider (scope row 83, spec 0052, Beta)
Built on `feat/complaints` and merged on 22 November, with the backend, adminweb and courier app halves.
- A delivered or cancelled order's page has a complaint section under Courier: the restaurant files a
  complaint about the order's rider (a category from pills and a few lines, text only), sees each of its
  complaints with its status and, once decided or withdrawn, the outcome. The rider's reply is never
  shown to the restaurant, and the file button hides while one of its complaints on the order is open.
- Refusals show the server's own sentence and other failures the section's (`restaurantErrorText`, now
  shared with the order page); after a failed send the list is read again, since the complaint may have
  been stored. `fce45db`, `4716b3c`, review fixes `9d58701`, `312869d`; tests by agy, `a8fb3e7`, `cfca04c`.

### Split at pickup (scope row 11, spec 0047, GA)
- A rider who finds an order does not fit one box asks dispatch to split it at the restaurant. The
  order then says "Split at pickup, now in 2 deliveries" (on its page under "Leg 1 of 2", on the
  history's order card), and an order the rider had to leave unsplit says "Cancelled: didn't fit one
  box, send it again with the right sizes", on its own row and on its leg's line in an order card.
  The wording lives in one function, `splitOutcomeLine`. The charge a split brings shows on the
  admin statement, not here. `6393b56`, review fixes `ef59186`; tests by a Fable subagent while agy
  was out of quota, `64ce36f`, `4232e37`. Owes a cross family review once agy is back.
- What a split costs the restaurant (operator, decision 11.10): one line under the split line says
  each extra box a rider takes is charged at its rider's pay (and the split wait when the co-op pays
  waits) on the co-op's statement, the customer paying nothing more; a leg the split made says why it
  has no cost, and once ended states the rule (nothing charged if no rider had accepted it).
  `splitChargeNote`. `881c6a7`, review fixes `5aca1a8`; tests by a Fable subagent, `ca70d0b`.

### Multi leg orders (scope row 10, spec 0046, GA)
- The order form asks "How many boxes?" (1 to 4) and a size for each box. Above one box it asks a
  price per box, shows the order total large with "2 deliveries × 3,56 € = 7,12 €" (a line per leg
  when the prices differ), and sends the boxes as separate deliveries ("legs"), leg 1 first, sharing
  the first quote's id as the order reference; the order total goes on leg 1 only. Each leg has its
  own rider and its own full pay. `785548a`
- A leg that could not be sent stops the sending with the backend's reason; the order page lists every
  leg with its status and rider, says which was never sent, and offers its size, a fresh price and
  Retry (not once the rest of the order was cancelled). Cancel all asks once who wanted it and cancels
  each leg through the usual cancellation. The history shows an order's legs in one card. Food ready and
  "+ minutes" apply to every open leg. Review fixes `0d13d59`; tests by a Fable subagent while agy was
  out of quota (`6565f6f`, `19bcf3d`). Owes a cross family review once agy is back.

### Box size on the order form (scope row 9, spec 0043, GA)
- The order form's size row is now "Box size": nothing is chosen when it opens, Get price
  refuses with "Choose the box size" until the restaurant picks Small, Medium or Large, and a
  line under the pills says what each means. The size goes to the backend as `boxSize` with
  the delivery, never with the price request. `4ec676a`
- Review blocker, fixed before merge: `mapDeliveryInputForPartner` rebuilds the partner body
  field by field and dropped `boxSize`, so every order would have arrived as an assumed Medium.
  Checked live by sending a Large order from the form. `0bdaaeb` (tests by agy `ce0085c`, `03b9552`)

### Message Dispatch (scope row 111, spec 0034)
Built on `feat/chat` and merged on 18 November, with the backend, adminweb and courier app halves.
- A Message Dispatch button in the signed in header opens a side sheet with the restaurant's one conversation with the co-op's dispatch, through the app's own proxy: the browser holds no credential.
- It asks every 5 s while open and every 30 s while closed, only in a visible tab. A dot says dispatch wrote something new, worked out in this browser for each restaurant.
- Dispatch shows as "Dispatch"; the restaurant's own messages say "read" once dispatch opened them. A message not sent stays, even with the sheet closed, with "Not sent, tap to retry" and the backend's reason when it was refused. Older messages show their date, and a tagged message its order code.
- 735 tests pass; put backs by hand. Reviewed by Fable; every finding ruled and fixed. Decisions 111.4, 111.10, 111.14, 111.15.

### Report a product (scope row 15, spec 0032)
Built on `feat/product-reports` and merged on 9 November, with the backend, adminweb and courier app halves.
- A delivered order's page has Report a product: wrong or missing, the item or something else, and a note.
- 683 tests pass; put backs by hand. Reviewed by Fable.

### Your record (scope row 25, spec 0030): `cfd0a5d` to `390ee2a`
Built on `feat/wait-record` and merged on 9 November, with the backend and adminweb halves.
- My Orders shows the restaurant's own record over 7, 30 or 90 days. The figures name no rider.
- 653 tests pass; put backs by hand. Reviewed by Fable.

### Busy mode and pause (scope row 34, spec 0029): `a8d8b33` to `ac15a88`
Built on the branch `feat/busy-pause` and merged on 9 November, with the backend and adminweb halves.
- **A strip on New Delivery and My Orders.** Busy +5 to +30, Pause for 15 minutes to 2 hours, Stop busy and Resume.
- **While paused or disabled** the form asks for no price and says why, in the server's words. While busy, it says how many minutes the order gains.
- 636 tests pass; put backs by hand. Reviewed by Fable and agy.

### Ready times the restaurant keeps true (scope row 21, spec 0023): `0ca9c07` to `e2cb60e`
Built on the branch `feat/ready-signals` and merged on 9 November, with the backend, adminweb and courier app halves.
- **The order form.** "Ready in" starts on the restaurant's usual prep time.
- **My Orders and the order page.** The ready line with +5, +10, +15 and Food ready until pickup.
- The edit dialog no longer moves the ready time. 596 tests pass; put backs by hand. Reviewed by Fable and agy.

### Optional item lines, each markable as a drink or a side (scope row 103, spec 0028): `ec009aa` to `232985b`
Built on the branch `feat/item-kinds` and merged on 3 November, with the backend and courier app halves.
- **The form.** A collapsed "Add items (optional)" between Size and Order total: a name, a quantity stepper,
  and Drink and Side toggles. With no lines the order sends today's single Package item byte for byte.
- **The price.** Items never drop a price. Send reads them live and checks them without waiting, so the
  second Send guard holds.
- **The order page.** It shows each item's mark.
- Tests by a fresh Claude subagent while agy was out of quota: 519 pass; put back by hand. Reviewed by Fable
  (the label fix in `232985b`).

### "Pin moved by a rider" on a saved customer (scope row 99, from spec 0016): `ab9b33d`, `eeb88ea`
Built on the branch `feat/pin-corrections-shown` and merged on 3 November, with the backend half.
- When a rider at the door moved a saved customer's pin, the Customers page card says "Pin moved by a
  rider on 03/11/2026, 14:32" (Athens time). The mark stays until the restaurant edits the customer to a
  different point; an order never clears it (decision 99.1).
- 5 tests by a fresh Claude subagent while agy was out of quota (462 pass); put back by hand. Reviewed by Fable.

### Cancel asks first, and asks who wants it (scope row 32, spec 0015): `1ce1a4f`, `3059a66`
Needs the backend's row 32.
- Both Cancel buttons open a dialog first: "We need to cancel it" or "The customer asked to
  cancel". Before this, one tap cancelled. The restaurant is charged for its own cancellations,
  and the rider who was on the job is paid by the co-op's rule.
- Tests by agy (`3059a66`): 383 pass; every put the bug back check repeated by hand.

### Dispatch stop banner on the order page (scope row 29, spec 0014): `72782f2` to `ff950bc`
Needs the backend's row 29.
- "No delivery right now" with the backend's sentence while a stop is on, and "Delivery stops
  soon" when one starts within 12 hours. It is read through the partner proxy when the page opens
  and every minute while the tab is visible. If the read fails it shows nothing; a quote is
  refused with the same sentence anyway.
- Tests by agy (`132b6fd`): 365 pass; every put the bug back check repeated by hand.

### Touch friendly order form (scope row 27, spec 0006): `78ffec0` to `d0157ea`
Built on the branch `feat/touch-friendly-order-form` and merged on 27 October. The New Delivery page is
rebuilt for a phone or tablet held in one hand. A repeat order is now: pick the customer, tap when it is
ready, type the total, Get price, Send order.
- **One short column** at phone width, one centered column from 768 px. Every control is at least 48 px
  and every text input uses 16 px text, so phones do not zoom in. The fields the co-op does not use are
  gone (state, ZIP, country, business name, package type and description, special instructions, pickup
  notes, the deadlines); the pickup is one "From:" line from the restaurant's profile.
- **Ready in** is a row of pills (Now, 10, 15, 20, 30 min) and **Size** a row of pills with Small chosen.
  The ready time is fixed at Get price and the delivery sends the same one the price was made for.
- **Order total** is required (0 allowed), typed as "12,50" or "12.50", up to 1000 €, and sent in whole
  cents (1250) on the quote and the delivery, as the backend keeps money. Before, every order went out with 0.
- **Floor and doorbell** and **Note for the rider** now reach the rider: they are sent as one text in
  `dropoffSellerNotes` (the rider app) and `dropoffNotes` (admin). Before, the rider never saw them.
- **Address**: one search box that prefers results near the restaurant (about 15 km, not bounded), with
  the street in Greek order ("Iasonos 12"), an 8 s timeout, and a "Can't find it? Type it" fallback whose
  Town starts as the restaurant's own.
- **A picked saved customer** becomes one short card with Edit and Change.
- **Get price and Send order** are one button in a bar fixed under the thumb on phones. The price, ETA,
  distance, the address it was priced for and "valid until" show above it. Any change drops the price;
  an expired price asks for a new one; errors show in plain words in the bar.
- The status page's "Back to request form" link is a **New order** button.
- **Fixes found by review and browser checks before the merge** (`19eed92`, `e03d0bc`): saved customer
  options could not be tapped at all (a `data-[disabled]` selector matched cmdk's `data-disabled="false"`,
  which also affected row 26's picker); Get price stayed live during the address lookup; a failed lookup
  showed the browser's own error text; a refused search showed nothing; after Change, and then after
  Clear, the old street could be priced with nothing on show.
- Tests by agy (349 pass), each important one shown to fail with its bug put back.

### Saved customers for restaurants (scope row 26, spec 0005): `81fddc2` to `f14d9b5`
Built on the branch `feat/saved-customers` and merged on 26 October, together with the backend and
adminweb halves of the row. A restaurant no longer retypes a regular customer: it saves them once,
with their agreement, and picks them on the next order.
- **A Customers page** (a third header link): the restaurant's saved customers, most recently used
  first, 20 at a time with Show more and "N of M". The search waits 300 ms and needs 2 characters,
  and only the latest search's answer is shown. Add and Edit open a dialog with Name, Phone, the
  address (the order form's address search, in a new compact mode) and Notes for the rider; Save
  looks a typed address up first, so a customer always has a map point. Delete asks first.
- **A Saved customer picker on New Delivery**, above the drop off fields. Picking a customer (click,
  or the arrow keys and Enter) fills the recipient, phone, address with its map point, floor and
  notes, and becomes "Saved customer: <name>" with Change. A screen reader hears the pick and the
  change, and focus moves to what replaced the control that had it.
- **"Save this customer for next time (they agreed)"**, a tick at the end of the drop off card, with
  how long an unused customer is kept (the co-op's setting, read through a new server route,
  `/api/partner-metadata`, that passes on only that number). The save runs after the order is
  confirmed, from the details the order was sent with. If it fails, the order stands and the status
  page says why with a short code in its address (`?customerSave=clash`), never a customer's detail.
- **A picked customer stays editable.** Editing the street, city or zip after a pick makes Get
  Estimate look the address up again, so the quote never carries the old point or the old text
  (`9c0310b`). The address lookup now gives up after 8 s (`acafc1e`).
- Each card's Edit button is named for its customer ("Edit Maria P."), as Delete already was, so a
  screen reader tells the cards apart (found at the row's verify).
- "Unit / Apt" is now "Floor or flat"; the form's state is optional and its country defaults to
  `GR`; the header's links stay on one line (on a phone the row scrolls sideways inside the header).
- Fixed along the way: the partner proxy forwarded `{}` as the body of every `DELETE` and bodyless
  `POST`, because Next.js turns no body into `{}`. It now forwards a body only for `POST`, `PATCH`
  and `PUT`, and only a real one (`81fddc2`).
- Tests: 115 new (`b8e0af0`, `f14d9b5`, and one for the Edit name), 280 in all; 45 checked by hand by putting their bug back.
  Reviewed by Fable and by agy; every finding ruled in `docs/reviews/2026-10-26-*saved-customers*`.

### Order form scoped to the signed-in restaurant (Unit 4) — `f8f4232`, `69960e3`
- The form loads `GET /api/partner/v1/partner/profile` and shows the restaurant's name,
  phone and pickup address as plain text, not editable inputs. Only a co-op admin can
  change them.
- If the restaurant has no address on file, the form says so and won't submit.
- Pickup values in both payloads are read from the profile, not from form state. This
  avoids sending placeholder values in the moment before the form fills in.
- "My Orders" lists the backend's partner-scoped deliveries without re-filtering them in
  the browser.
- A comment marks where the form schema and the usability check must stay in sync. The
  form is only reset for profiles that pass the check.

### Testing
- Added Jest and React Testing Library via `next/jest` (run with
  `node node_modules/.bin/jest`). The suite has grown to 86 tests. `6f8cf6e`

### Sign in and the page frame, after the redesign (row 92) — `0b09369`, `6fe1ddf`, `8acef14`, `f5177a8`
- Every page sits in one frame: a sticky 56px header (app icon, New Delivery, My Orders with
  the current page marked, Sign Out) over one centered column, at most 768px wide. A skip
  link moves keyboard focus straight to the page.
- Signing in is a gate in that frame, not a card on the order page. A signed out visit to
  any address shows the sign in there, and after signing in you stay on that address; Sign
  Out keeps it too.
- The sign in follows the admin sign in board: a card with the co-op mark, Email and
  Password fields and a full width button. A failed attempt shows an Alert in plain words
  chosen from the HTTP status (wrong details, too many tries, server down, empty fields);
  the backend's own text and the status code are never shown. `loginPartner` now keeps the
  status on the error it throws.
- New `Field` component from the design system. Phones first: no page scrolls sideways at
  320px.
- Tests: 20 more, written by agy (165 in all), including the old order page sign in tests,
  moved out of `src/pages`. `5d28624`, `ca25102`

### The OpenCourier design system (row 64) — `ba8fbf8`, `7ee4c4c`, `94670e3`
- The colours and corner radius come from the co-op's design system
  (`opencourier-design-system/tokens/tokens.json`): the `:root` theme in `globals.css`
  and the Tailwind config. Light theme only, still Tailwind 3.
- Button, Badge and Alert have the OpenCourier variants (`success`, `warning`, `info`).
- New `StatusBadge`, `Spinner` and `DetailList` components. Every delivery status shows
  through `StatusBadge` with a readable name ("Dropped Off", not `DROPPED_OFF`); it replaces
  `statusVariant()`, lucide's loader and the status page's `DetailGrid`.
- Icons come from Phosphor (`@phosphor-icons/react` 2.1.10) instead of `lucide-react`.
  Icons are hidden from screen readers by default; the spinner and the toast close button
  carry their own names, and the address search's clear button is named too.
- Money, dates and distances use Greek formats and the Athens time zone
  (`src/utils/format.ts`, a 24 hour clock).
- The browser tab and phone home screen show the app icon (`favicon.ico`, `icon-192.png`,
  `apple-touch-icon.png`).
- On a phone, a long delivery id wraps instead of pushing the status badge out of its card.
- Tests: 59 more, written by agy (145 in all). They check the theme against `tokens.json`,
  every status label, that no lucide import comes back, and the Greek formats; the theme and
  status tests skip cleanly when the design system or backend folder is not beside this
  repo. `d07e1f2`, `7ffe3ea`, `7a036c8`

### The order code on the order's page (row 19, spec 0021) — `4eb433a`, `f6ef38c`
- The order's status page shows "Order code #k3x9qz" big above the full id. That's the last 6
  characters of the delivery id, the same code the rider's app shows when collecting, so staff can
  match the bag at a glance.
- Tests by agy (`f6ef38c`): 457 pass; 2 checked by hand. Reviewed by Fable (approve with nits).

## Fixed

- **The default delivery deadline was in the past.** `toISOString()` converted to UTC,
  but `datetime-local` reads local time, so in Athens the default came out as now minus
  two hours. It is now built from local time. `6d43ea3`
- **Partial addresses no longer throw** while the user is still typing.
  `buildManualRequestFormattedAddress` accepts optional fields. `1d465ae`

## Removed

- The "save pickup as default" `localStorage` feature (`manualRequestDefaultPickup.ts`).
  Pickup now comes from the server. `f8f4232`
- The env var that named a single partner. The session cookie now determines the
  restaurant. `f8f4232`
- Browser env vars `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MANUAL_REQUEST_BASE_PATH`,
  `..._AUTH_MODE`, `..._DEFAULT_PARTNER_ID` and `..._API_KEY`. `MANUAL_REQUEST_BASE_PATH`
  is now server-side only. `202f7ba`
- `package-lock.json` (this repo uses Yarn 1). `1d465ae`

## Housekeeping

- Ignored pipeline artifacts (`.aiflow/`, `plan.md`). `2d78cd7`
- `.run-dev.sh`, a local Node 20 helper that is only useful on the author's machine.
  `1d465ae`
- `AGENTS.md`, context for AI coding tools that points at the co-op workspace rulebook, and a
  `CLAUDE.md` that imports it.

---

## Known open items

- Rotate the leaked partner API key and the Google Maps key, and remove the Maps key from
  the tracked `local.env`.
- The customer search sends its words in the query string to this app's own proxy. Nothing here
  logs it, but a reverse proxy put in front of request-web in production would, unless told not
  to for `/api/partner-proxy/customers` (scope row 45, production hosting).

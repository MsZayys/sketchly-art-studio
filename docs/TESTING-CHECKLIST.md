# Manual testing checklist

Tick each item after you personally test it (serve over http://localhost or your live URL).

## Public site
- [ ] Intro animation shows once per browser session, can be skipped by click, and does not repeat when navigating (new tab/session shows it again)
- [ ] Every nav link, dropdown item and footer link opens a real page; Home reachable from every page
- [ ] Logo shows in intro, header, hero, footer, favicon (no broken images)
- [ ] Page transitions work and Back button restores the page
- [ ] Categories page: all 10 cards; Explore filters gallery; Order this pre-selects the category
- [ ] Gallery: empty state before uploads; after admin uploads: filters, lightbox (arrows, Esc, click outside), Order Similar button
- [ ] Mobile (≈375 px): hamburger menu animates, no horizontal scroll, buttons easy to tap, popups centered
- [ ] Reduced motion (OS setting): animations are minimal and the site is fully usable
- [ ] Keyboard only: Tab order logical, visible focus ring, Esc closes menus/modals

## Ordering
- [ ] Each step blocks "Next" with friendly errors when fields are empty/invalid
- [ ] Image upload: wrong type (e.g. PDF) rejected; >8 MB rejected; >5 images rejected; preview, remove and replace work
- [ ] Review step shows all details; each Edit button jumps to the right step
- [ ] Submit shows progress, then success popup with a reference like `SKT-ABCDE-12345`
- [ ] Order appears in Firestore `orders` (with status Request Received, quote null) and `tracking`; images appear under `orders/<ref>/images`
- [ ] No payment fields or online payment prompts anywhere; message "Every artwork is unique…" is visible

## Tracking & privacy
- [ ] Tracking with correct reference + last 4 digits shows status, category, date, "Not quoted yet"
- [ ] Wrong digits or a wrong reference shows the same generic "couldn't find" message
- [ ] In a private window, try reading `orders` or listing `tracking` through the Firestore REST API or console snippet: must be denied
- [ ] Admin sets a price → customer's tracking page shows the quote and "Cash on delivery"
- [ ] Each status change appears in the customer's timeline; Delivered unlocks the review form; review stays hidden until admin publishes

## Admin
- [ ] Wrong password shows an error; a signed-in user with no `admins/<uid>` document is rejected
- [ ] Overview counts match your orders
- [ ] Orders: search, status filter, newest/oldest sort; detail shows reference images (open large, download)
- [ ] Quote saved, status updated, internal note saved, customer message saved
- [ ] Cancel order and Delete order both ask for confirmation; delete removes order, images and tracking record
- [ ] Gallery: upload, edit, publish/unpublish, delete
- [ ] Reviews: approve/hide/delete, manual add
- [ ] FAQ: add/edit/delete/load defaults; website FAQ updates
- [ ] Settings: announcement bar, contact details and social links update the public site
- [ ] Browser console shows no errors on any page

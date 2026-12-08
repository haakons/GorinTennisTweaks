# GorinTennisTweaks

Gorin tennis has a website, but it could be a lot more friendly and useful.

This is a [Tampermonkey](https://www.tampermonkey.net/) userscript for the Gorin Sports events list on CourtReserve (`app.courtreserve.com/Online/Events/List/7306`) that makes finding a class, or a free court, quick.

## Install

1. Install Tampermonkey (or another userscript manager).
2. Open the [raw script](https://raw.githubusercontent.com/haakons/GorinTennisTweaks/main/gorin-tennis-tweaks.user.js); Tampermonkey offers to install it. It updates itself from this repo.
3. Open the events list while logged in. A **Tennis filter** panel appears at the top right; **⛶ Full page** makes it take over the page (Esc returns). **⚙ Settings** in the panel header holds the things you set once: your level range and the two-column layout.

## What it does

- **Open events only, always.** Full or ineligible events never show.
- **Location button.** Locations come from the site's category names (e.g. `BELLEVUE ADULT TENNIS CLINIC` → Bellevue). Every location the site has is a section of the button, each with its own color; toggle them on and off. Bellevue and Redmond are on by default.
- **Type button:** Adult PP | Adult Clinic | Junior. Junior (off by default) shows events from the `<LOCATION> JUNIOR TENNIS PROGRAM` categories whose name says `13+` or `ALL AGES`, and isn't marked for a younger age (`U12`, `12U`, `U12/U14`, ...) or intro/beginner (`JUNIOR_AGE_RE` / `JUNIOR_SKIP_RE`). For example `13+ VARSITY (601/602)`, `YELLOW BALLS 13+ (501/502)` and `HIGH PERFORMANCE ALL AGES POINT PLAY` show; `HIGH PERFORMANCE U12` and `13+ INTRO STEP 1` don't. `__crtm.juniors()` in the browser console lists every open junior event name and whether it passes.
- **Pick the exact dates** from a two-row grid of the next 14 days. Each date is asked of the site separately, so spots left are *that day's* (the site's list only shows each event's next date). With no date picked you get each event's next date.
- **Level aware.** Set your range in ⚙ Settings (default 2.5–4.0) and the level read from the event name is shown once as a tag. The Level button is labeled with your range, e.g. `< 3.0 | 3.0–4.0 | > 4.0` (below, overlapping, above), and picks which to show; your range is on by default. Too-high and too-low events shown alongside Just right are listed after it, dimmed.
- **Length and price at a glance.** 1 hr vs 1.5 hr (★ for 1.5), drop-in price only. 👍 DEAL (green) when a 1.5 hr+ session is $40 or less; 💸 PRICY (red) when a 1 hr session is $50 or more.
- **Cost button:** 👍 Cheap | Regular | 💸 Pricy, each section toggled separately. Cheap and Regular are on by default. Each day shows how many rows at your level are hidden by price.
- **Time of day button:** Morning (before 12pm) | Afternoon (12–5pm) | Evening (5pm+), each section toggled separately. All on by default.
- **Two columns** (on by default, in ⚙ Settings): first location left, second right. Each location is named once, centered, in a bar at the top of its column that stays visible while you scroll (one bar, when only one location is on); days and rows don't repeat it.
- Events you or your family are registered in are marked.

Turning off every section of a button (Location, Type, Level, Time of day, Cost) means "any" for that button.

## Courts view

**Show: Classes | Courts** at the top of the panel switches to free court time.

- **Bellevue and Redmond side by side**, one column each (Location button to turn either off). Each row is a start time with how many courts are free for the whole length and which ones (`#1, #2, Singles`). Kids' courts are left out (`COURT_SKIP_RE`). A row links to that location's Book a Court page.
- **Length:** 1 hr | 1.5 hr | 2 hr. **Time of day:** the same Morning | Afternoon | Evening button as classes. **Date:** today and the 7 days ahead the site lets members book (none picked = today). Start times already past are skipped.
- **Prices.** The site has no price list, so the panel asks the site for each start time's price the same way its booking form does, for the first free court. Once per location it reads the booking form's data (the court-rental reservation type and your member id) to build that request; nothing is booked. Each row shows the price with tax, as the booking form shows it. The range from the lowest to the highest price seen for that location and length is split in thirds: the bottom third is 👍 off-peak, the top third 💸 prime, the middle regular. For example Redmond at $49–76 for 1 hr: $49–58 off-peak, $67–76 prime. The **Cost** button (Off-peak | Regular | Prime) filters on that. A price is reused for 14 days for the same location, weekday, start and length. If the site stops answering (e.g. the session ended), the panel stops asking after 3 failures and says so; reload the page to try again.
- Tiers are relative: when prime time is fully booked, no prime price appears that day, so the range is narrower and tiers shift until higher prices have been seen once (prices are kept 14 days).

`__crtm.courts()` in the browser console shows whether the page token and price request are known (never their values) and lists the free start times.

Prices and thresholds, the level range's step list, the morning/afternoon/evening cut-offs and the default locations are constants at the top of the script.

## How it works / privacy

The script wraps the page's own `fetch`, turns on "hide full and ineligible" for the page's `ApiLoadEvents` request, and reuses that request (same headers and session cookies) to ask the site for the dates you pick.

The Courts view calls the same endpoints the site's Book a Court page uses: the scheduler config (`/Online/Reservations/Bookings/7306?sId=…`), the bookings for a day (`backend.courtreserve.com/api/scheduler/member-expanded`), the booking form's data (`/Online/ReservationsApi/CreateReservation/7306`, read-only, once per location), and the price quote (`Api_CalculateReservationCostMemberPortal`). They need the page's session token, which the script reads from the page (`window.requestData` and the `RequestData` header the page sends) and keeps in memory only. Your member id and the reservation types are kept in memory only. The quoted prices are kept in this site's `localStorage` (`crtm:prices:v2`); remove that key to forget them.

Nothing is sent anywhere but CourtReserve, and nothing is logged. Your choices are kept in the browser's `localStorage` (`crtm:prefs:v2`).

It depends on the site's internal API and the event naming conventions, so a site change can break it. `__crtm.dump()` in the browser console shows what the panel is showing, which helps when something looks off.

## License

MIT, see [LICENSE](LICENSE).

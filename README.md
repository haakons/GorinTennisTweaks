# GorinTennisTweaks

Gorin tennis has a website, but it could be a lot more friendly and useful.

This is a [Tampermonkey](https://www.tampermonkey.net/) userscript for the Gorin Sports events list on CourtReserve (`app.courtreserve.com/Online/Events/List/7306`) that makes finding a class quick.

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

Prices and thresholds, the level range's step list, the morning/afternoon/evening cut-offs and the default locations are constants at the top of the script.

## How it works / privacy

The script wraps the page's own `fetch`, turns on "hide full and ineligible" for the page's `ApiLoadEvents` request, and reuses that request (same headers and session cookies) to ask the site for the dates you pick. Nothing is sent anywhere else, and no tokens or personal data are read, stored or logged. Your choices are kept in the browser's `localStorage` (`crtm:prefs:v2`).

It depends on the site's internal API and the event naming conventions, so a site change can break it. `__crtm.dump()` in the browser console shows what the panel is showing, which helps when something looks off.

## License

MIT, see [LICENSE](LICENSE).

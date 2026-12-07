# GorinTennisTweaks

Gorin tennis has a website, but it could be a lot more friendly and useful.

This is a [Tampermonkey](https://www.tampermonkey.net/) userscript for the Gorin Sports events list on CourtReserve (`app.courtreserve.com/Online/Events/List/7306`) that makes finding a class quick.

## Install

1. Install Tampermonkey (or another userscript manager).
2. Open the [raw script](https://raw.githubusercontent.com/haakons/GorinTennisTweaks/main/gorin-tennis-tweaks.user.js); Tampermonkey offers to install it. It updates itself from this repo.
3. Open the events list while logged in. A **Tennis filter** panel appears at the top right; **⛶ Full page** makes it take over the page (Esc returns).

## What it does

- **Open events only, always.** Full or ineligible events never show.
- **Your locations, set once.** Locations come from the site's category names (e.g. `BELLEVUE ADULT TENNIS CLINIC` → Bellevue). Click the ⚙ next to *Location* to pick the ones you care about (the first is preferred; each gets a color), then toggle them on and off with the chips. Defaults to Bellevue and Redmond.
- **Adult Point Play / Adult Clinic** chips.
- **Pick the exact dates** from a two-row grid of the next 14 days. Each date is asked of the site separately, so spots left are *that day's* (the site's list only shows each event's next date). With no date picked you get each event's next date.
- **Level aware.** Set your range (default 2.5–4.0) and the level read from the event name is shown once as a tag. Events at your level come first; too-high and too-low ones are hidden behind chips.
- **Length and price at a glance.** 1 hr vs 1.5 hr (★ for 1.5), drop-in price only. 👍 DEAL (green) when a 1.5 hr+ session is $40 or less; 💸 EXPENSIVE (red) when a 1 hr session is $50 or more. Expensive rows are hidden by default; *Deals only* shows just the cheap ones.
- **Evening** chip hides anything starting before 5pm.
- **Two columns** (on by default): first location left, second right.
- Events you or your family are registered in are marked.

Prices and thresholds, the level range's step list, the evening cut-off and the default locations are constants at the top of the script.

## How it works / privacy

The script wraps the page's own `fetch`, turns on "hide full and ineligible" for the page's `ApiLoadEvents` request, and reuses that request (same headers and session cookies) to ask the site for the dates you pick. Nothing is sent anywhere else, and no tokens or personal data are read, stored or logged. Your choices are kept in the browser's `localStorage` (`crtm:prefs:v2`).

It depends on the site's internal API and the event naming conventions, so a site change can break it. `__crtm.dump()` in the browser console shows what the panel is showing, which helps when something looks off.

## License

MIT, see [LICENSE](LICENSE).

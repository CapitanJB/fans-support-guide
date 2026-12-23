# Google Sheets Data Schema: Stadium Security Rules (`STADIUM_RULES`)

This document defines the Google Sheets data model used to dynamically configure **Pocket Guide: Stadium Rules** (`src/components/StadiumRules.astro`) per stadium or competition without editing code or redeploying the app.

---

## 1. Linking Rules to Matches (`rules_id` in `MATCHES`)

Each match in the **`MATCHES`** tab can optionally reference a rule set via column **`I` (`rules_id`)**.

| Col | Index | Field in `match-service.ts` | Required | Description / Example |
|---|---|---|---|---|
| A | `0` | `id` | Yes | Unique match ID (e.g. `MATCH-01`) |
| B | `1` | `homeTeam` | Yes | Home team |
| C | `2` | `awayTeam` | Yes | Away team |
| D | `3` | `date` | Yes | Date (`DD/MM/YYYY` or `YYYY-MM-DD`) |
| E | `4` | `time` | Yes | Local kickoff time |
| F | `5` | `stadiumId` | Yes | POI ID of the stadium |
| G | `6` | `city` | Yes | Host city |
| H | `7` | `competition` | No | Competition name (e.g. `International Cup`) |
| **I** | **`8`** | **`rulesId`** | **No** | **Rule set ID in `STADIUM_RULES` (e.g. `CITY_ARENA_EXAMPLE`). Falls back to `DEFAULT` when empty or unmatched.** |

### Resolution Fallback Order
1. If `match.rulesId` matches a non-empty rule set in `STADIUM_RULES` (case-insensitive, trimmed), that set is displayed.
2. Otherwise, the `DEFAULT` rule set is displayed.
3. If neither exists (or `CSV_URL_STADIUM_RULES` is not configured), `StadiumRules.astro` stays cleanly hidden without errors.

### Naming Convention for `rules_id`
- Use `UPPERCASE_WITH_UNDERSCORES`, ASCII letters/digits only (no spaces or accents).
- Recommended format: `<STADIUM>_<CITY>` or `<STADIUM>_<TOURNAMENT>` (e.g., `STADE_DE_FRANCE_PARIS`, `TOURNAMENT_GENERAL`, `DEFAULT`).

---

## 2. `STADIUM_RULES` Tab Schema (6 Columns, A–F)

| Col | Index | Column Name | Required | Description | Example |
|---|---|---|---|---|---|
| A | `0` | `rules_id` | Yes | Rule set identifier referenced from `MATCHES.rules_id` or `DEFAULT`. | `CITY_ARENA_EXAMPLE` |
| B | `1` | `section` | Yes | Target UI section (see valid values below). | `prohibited` |
| C | `2` | `order` | Yes | Positive integer (`1, 2, 3...`) defining sort order within each section. | `1` |
| D | `3` | `icon` | No | Single emoji (optional; typically empty for `disclaimer`). | `🚫` |
| E | `4` | `text` | Yes | Plain text (no HTML). | `Weapons, fireworks, and glass containers` |
| F | `5` | `url` | Only `official_link` | Absolute `https://` or `http://` URL. Leave empty in all other sections. | `https://example.com/rules.pdf` |

### Valid `section` Values

| `section` | Recommended Count | Rendered in `StadiumRules.astro` |
|---|---|---|
| `header` | 1 per `rules_id` | Accordion header title. Falls back to generic localized title + stadium/city if omitted. |
| `prohibited` | N | **Prohibited** column (red accent). |
| `permitted` | N | **Permitted** column (green accent). |
| `bag_rules` | N | **Bag & Access Policy** block (hidden when empty). |
| `flag_rules` | N | **Flag Policy** block (hidden when empty). |
| `disclaimer` | 0..N | Italic footnote(s) below the rule lists. |
| `official_link` | 0..N | Footer buttons (`target="_blank" rel="noopener noreferrer"`). Only `http://` and `https://` URLs are accepted. |

---

## 3. Quality & Security Principles

1. **Strict literal fidelity:** Never invent bag dimensions, powerbank rules, or exemptions that are not explicitly stated in the official venue regulation.
2. **RFC-4180 CSV escaping:** Quote any cell containing commas (`,`), double quotes (`"` escaped as `""`), or line breaks.
3. **Client-side sanitization:** All `text` and `icon` values are rendered with `textContent` (never raw HTML), and `url` values are validated to `http:` / `https:`.
4. **Graceful degradation:** A network error on `CSV_URL_STADIUM_RULES` never blocks loading `POIS`, `MATCHES`, or `TIMELINE`.

---

## 4. Setup in Google Sheets

1. Create a tab named **`STADIUM_RULES`** in your Google Sheet.
2. Import [`docs/stadium_rules_seed.csv`](./stadium_rules_seed.csv) via **File → Import → Upload → Replace current sheet** (Separator: Comma).
3. Add columns `competition` (col H) and `rules_id` (col I) to your **`MATCHES`** tab.
4. Publish the `STADIUM_RULES` tab to the web as **CSV** (**File → Share → Publish to web**).
5. Copy the resulting CSV URL into `CSV_URL_STADIUM_RULES` (or `PUBLIC_CSV_URL_STADIUM_RULES`) in your `.env` / Netlify environment variables.

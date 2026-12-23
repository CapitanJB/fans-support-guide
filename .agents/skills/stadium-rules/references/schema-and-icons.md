# Schema & Icon Reference (`STADIUM_RULES`)

> Synced with `docs/stadium_rules_schema.md` and `src/services/match-service.ts`.

## 1. Exact Columns (6 Columns, A–F)

| Col | Name | Required | Format / Rule |
|---|---|---|---|
| A | `rules_id` | Yes | `^[A-Z0-9_]+$` (uppercase ASCII, digits, underscores only). E.g., `STADE_DE_FRANCE_PARIS`, `CITY_ARENA_EXAMPLE`, `DEFAULT`. |
| B | `section` | Yes | One of: `header`, `prohibited`, `permitted`, `bag_rules`, `flag_rules`, `disclaimer`, `official_link`. |
| C | `order` | Yes | Positive integer (`1, 2, 3...`), sequential within each `(rules_id, section)`. |
| D | `icon` | No | Single emoji (no spaces). Typically empty in `disclaimer`. |
| E | `text` | Yes | Plain text (no HTML). For `header`, use `Pocket Guide: Stadium Rules (<Stadium - City>)` (or localized equivalent). |
| F | `url` | Only `official_link` | Absolute `https://...` or `http://...` URL. **Empty** in all other sections. |

## 2. `rules_id` Naming Convention

- **Specific stadium:** `<STADIUM>_<CITY>` (e.g., `STADE_DE_FRANCE_PARIS`, `WEMBLEY_LONDON`).
- **Tournament-specific venue rules:** `<STADIUM>_<TOURNAMENT>` (e.g., `ARENA_CUP26`).
- **Shared tournament rules:** `<TOURNAMENT>_GENERAL` (e.g., `CUP26_GENERAL`).
- **Global fallback:** `DEFAULT` (do not overwrite unless explicitly requested).

## 3. Standard Icon Catalog

| Concept | Emoji | Typical Section |
|---|---|---|
| Header / Pocket guide | `📖` | `header` |
| General prohibition / weapons / glass / oversized bags | `🚫` | `prohibited`, `bag_rules`, `flag_rules` |
| Pyrotechnics, flares, smoke bombs | `🎆` | `prohibited` |
| Alcohol, drugs, narcotics | `🍺` | `prohibited` |
| Outside food / drinks | `🍔` | `prohibited` |
| Rigid or pointed umbrellas | `☂️` | `prohibited` |
| Sprays, aerosols, flammable substances | `🧴` | `prohibited` |
| Professional cameras, tripods, drones | `📷` | `prohibited` |
| Megaphones, air horns, noisemakers | `📢` | `prohibited` |
| Laser pointers / promotional items | `✨` | `prohibited` |
| Smoking, cigarettes, e-cigarettes, vapes | `🚭` | `prohibited` |
| Face coverings / balaclavas | `🥷` | `prohibited` |
| Animals (except assistance dogs) | `🐾` | `prohibited` |
| Permitted bag / backpack | `👛` | `permitted` |
| Power bank | `🔋` | `permitted` |
| Mobile phone / compact personal camera | `🤳` | `permitted` |
| Guide / assistance dogs | `🐕` | `permitted` |
| Medication / medical exemptions | `🩺` | `permitted`, `bag_rules` |
| Bag count limit per person | `👤` | `bag_rules` |
| Max dimensions or volume (bags / poles) | `📏` | `bag_rules`, `flag_rules` |
| Cloakroom / bag storage | `📦` | `bag_rules` |
| Mandatory search / inspection | `🔍` | `bag_rules` |
| Arrive early / timing guidance | `⏱️` | `bag_rules` |
| Permitted flags / banners | `🏳️` | `flag_rules` |
| Discriminatory / political / commercial propaganda | `🛑` | `flag_rules`, `prohibited` |
| Official PDF document | `📜` | `official_link` |
| Official web page | `🔗` | `official_link` |

## 4. Minimal Valid CSV Example

```csv
rules_id,section,order,icon,text,url
CITY_ARENA_EXAMPLE,header,1,📖,Pocket Guide: Stadium Rules (City Arena - Example City),
CITY_ARENA_EXAMPLE,prohibited,1,🚫,"Weapons, sharp objects, and glass containers",
CITY_ARENA_EXAMPLE,permitted,1,👛,"1 small bag per person (max. 30 × 20 × 15 cm)",
CITY_ARENA_EXAMPLE,bag_rules,1,🔍,Mandatory security inspection at all entrances,
CITY_ARENA_EXAMPLE,flag_rules,1,🏳️,"Max flag dimensions: 2.0 m × 1.5 m",
CITY_ARENA_EXAMPLE,disclaimer,1,,* Medical exemptions subject to prior documentation.,
CITY_ARENA_EXAMPLE,official_link,1,📜,Official Ground Regulations (PDF),https://example.com/rules.pdf
```

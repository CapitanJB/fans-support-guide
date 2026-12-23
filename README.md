# Fans Support Guide (Boilerplate)

An **Offline-First Progressive Web App (PWA)** designed to provide logistics and safety information for fans at major sporting events.

Built with a **€0 budget stack**, this project serves as a template for organizers, fan groups, or developers who need to deploy a resilient informational tool in high-congestion environments (like stadiums).

## 🚀 Features

- **Offline-First**: Service Workers and `localStorage` cache assets, maps, match schedules, timelines, and stadium rules for reliable performance without internet.
- **Interactive Maps & Deep Linking**: Leaflet.js + OpenStreetMap with category filters, geolocation (`🎯`), and shareable deep links (`?match=ID` and `?poi=ID`).
- **CMS via Google Sheets**: Manage POIs, match schedules (with automatic past-match filtering), timelines (including parking, payments, weather, and contextual contacts), and per-match **Stadium Rules** directly from a spreadsheet—no database setup required.
- **AI-Assisted Stadium Rules (`/stadium-rules`)**: Built-in workspace AI skill and CLI validator to convert official venue regulations into Google Sheets rows.
- **Push Notifications**: Integrated with Firebase Cloud Messaging (FCM).
- **Lightweight & i18n-Ready**: Built-in English/Spanish dictionary (`src/i18n/ui.ts`) optimized for fast loading on mobile devices.

## 🛠️ Tech Stack

- **Frontend**: [Astro](https://astro.build/) (Static Site Generation)
- **Maps**: [Leaflet.js](https://leafletjs.com/)
- **Backend**: Google Sheets (CSV Export)
- **Notifications**: [Firebase](https://firebase.google.com/)
- **Deployment**: [Netlify](https://www.netlify.com/) (Free Tier)

## 📦 Getting Started

### 1. Prerequisites
- Node.js (v22+)
- A Google Account (for Google Sheets)
- A Firebase Project (for notifications)

### 2. Installation
```bash
git clone <your-repo-url>
cd fans-support-guide
npm install
```

### 3. Configuration

#### Environment Variables
1. Copy the template: `cp .env.example .env`
2. Fill in your own values for Firebase and Google Sheets (`CSV_URL_POIS`, `CSV_URL_MATCHES`, `CSV_URL_TIMELINE`, and optional `CSV_URL_STADIUM_RULES`).

#### Google Sheets (CMS)
1. Create a Google Sheet with up to four tabs: `POIs`, `Matches`, `Timeline`, and (optionally) `STADIUM_RULES`.
2. Follow the column structure below (the order of columns is critical):

| Tab | Columns (in order) |
| :--- | :--- |
| **POIs** | `id`, `name`, `category`, `latitude`, `longitude`, `description`, `address`, `icon`, `city` |
| **Matches** | `id`, `homeTeam`, `awayTeam`, `date`, `time`, `stadiumId`, `city`, `competition` *(optional)*, `rules_id` *(optional)* |
| **Timeline** | `matchId`, `type`, `time`, `title`, `description`, `poiId` |
| **STADIUM_RULES** *(optional)* | `rules_id`, `section`, `order`, `icon`, `text`, `url` |

- **Past matches** are automatically filtered out of memory and cache based on `date` (`DD/MM/YYYY` or `YYYY-MM-DD`).
- **Timeline types** automatically map to icons and colors for `Alert`/`Security`, `Transport`/`Logistics`, `Meeting`, `Walk`, `Opening`/`Gates`, `Parking`, `Payments`, `Contacts`/`Emergency`, `Weather`, and `Link`.
- **STADIUM_RULES** dynamically populates `StadiumRules.astro` based on each match's `rules_id` (falling back to `DEFAULT`). Full schema details and a generic seed CSV are provided in [`docs/stadium_rules_schema.md`](docs/stadium_rules_schema.md) and [`docs/stadium_rules_seed.csv`](docs/stadium_rules_seed.csv).

3. Publish each tab to the Web as **CSV**.
4. Copy the CSV URLs and paste them into your `.env` file.

#### 🤖 AI Skill & CLI Validator for Stadium Rules (`/stadium-rules`)
This repository ships with a reusable AI Agent Skill following the `.agents/skills/` convention to turn any official stadium or tournament regulation (PDF, URL, image, or pasted text) into validated `STADIUM_RULES` rows ready for Google Sheets—strictly preserving literal rules and flagging ambiguities or unlabelled pictograms for human review.

**Skill package structure:**
- `.agents/skills/stadium-rules/SKILL.md` — Core extraction workflow and literal-fidelity guardrails.
- `.agents/skills/stadium-rules/references/schema-and-icons.md` — Column schema, `rules_id` naming convention, and standard emoji catalog.
- `.agents/skills/stadium-rules/scripts/validate_rules_csv.mjs` — Zero-dependency Node.js validator and CSV/TSV/clipboard exporter.

**Option A — Agents with automatic `.agents/skills/` discovery (e.g., Antigravity, Codex, etc.):**
Invoke the slash command directly from this workspace (if you just pulled changes, reload skills with `/skills reload` if your client supports it):
```text
/stadium-rules [Stadium / Competition] <PDF path, official URL, image, or pasted text>
```

Examples:
```text
# Local PDF + official link
/stadium-rules Wembley Stadium (London) ./regulations/wembley.pdf | Official URL: https://www.wembleystadium.com/...

# Direct official web page
/stadium-rules Stade de France https://www.stadefrance.com/en/practical-information/prohibited-items

# Pasted regulation text
/stadium-rules City Arena (Example City) | Official URL: https://example.com/rules
[paste official regulation text here]
```

**Option B — Any other AI coding assistant (Cursor, Claude, ChatGPT, Windsurf, etc.):**
Point your assistant to the skill instructions and provide your source regulation:
> *"Follow `.agents/skills/stadium-rules/SKILL.md` and `.agents/skills/stadium-rules/references/schema-and-icons.md` to extract the stadium rules for [Stadium - City] from the attached document/URL, then validate the output with `validate_rules_csv.mjs`."*

**What the skill produces & how to import into Google Sheets:**
1. A proposed `rules_id` (e.g., `STADE_DE_FRANCE_PARIS`) to place in column **`I` (`rules_id`)** of the `MATCHES` tab.
2. A **headerless CSV** (`--out-csv ... --no-header`) ready to import in the `STADIUM_RULES` tab via **File → Import → Upload → Append to current sheet** (Separator: Comma), avoiding duplicate headers and terminal tab-expansion issues.
3. Optional **TSV with real tabs** copied straight to your clipboard (`--clipboard`) so you can press `Ctrl + V` in the first empty cell of column `A`.
4. An **Items for Human Review** checklist highlighting missing dimensions, organizer-dependent rules, or pictograms without matching written text.

**Manual CLI validation & export:**
```bash
# Validate and export a headerless CSV ready for Google Sheets ("Append to current sheet")
node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs path/to/rules.csv --out-csv append.csv --no-header

# Validate, save a real-tab TSV file, and copy directly to the system clipboard
node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs path/to/rules.csv --tsv --no-header --out-tsv rules.tsv --clipboard
```

**Customizing for your fork:**
- Adjust the target output language or tone in `.agents/skills/stadium-rules/SKILL.md` (by default it follows `defaultLang` in `src/i18n/ui.ts` or the language requested in your prompt).
- Customize or extend the emoji mapping in `.agents/skills/stadium-rules/references/schema-and-icons.md`.

#### Firebase
1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Add a Web App and copy the configuration.
3. Add the values to your `.env` file.
4. Enable Cloud Messaging and generate a Web Push (VAPID) key.

#### 🌍 Internationalization (i18n)
The application uses a centralized dictionary system for easy localization. All UI text is managed in `src/i18n/ui.ts`.

**To change the default language:**
1. Open `src/i18n/ui.ts`.
2. Update the `defaultLang` constant:
   ```typescript
   export const defaultLang = 'en'; // Set to 'es' for Spanish
   ```

**To add a new language (e.g., French):**
1. Open `src/i18n/ui.ts`.
2. Add the language code to the `languages` object:
   ```typescript
   export const languages = {
     es: 'Español',
     en: 'English',
     fr: 'Français', // Add this
   };
   ```
3. Add a new translation block inside the `ui` object by copying the `en` block and translating the values.
4. (Optional) Set `defaultLang = 'fr'` to use it as the primary language.

#### 📍 Points of Interest (POI) Categories
The app categorizes locations on the map and in search results. The default categories are:
- **Estadio** (Stadiums)
- **Transporte** (Transport / Metro / Bus)
- **Parking** (Parking)
- **FanZone** (Fan Zones)
- **Seguridad** (Security / Police)
- **Accesos** (Access Gates)
- **Salud** (Health / Hospitals)

**To add a new POI category (e.g., 'Food'):**
1. **Google Sheets**: Start using the new category name (e.g., `Food`) in your POIs spreadsheet.
2. **Translations**: Add the new category to `src/i18n/ui.ts` (e.g., `'categories.food': '🍔 Food'`).
3. **Map Filters**: In `src/components/Map.astro`:
   - Add a new filter button: `<button class="filter-btn" type="button" data-category="Food">{t('categories.food')}</button>`
   - Map the translation in `i18nPayload.categoryTranslations`.
   - Assign a color in `categoryColors`.
4. **Search Emojis**: In `src/components/VenueSearch.astro`:
   - Map the translation in `i18nPayload.categoryTranslations`.
   - Update `getEmojiForCategory` to return an emoji for the new category (e.g., `if (cat.includes('food')) return '🍔';`).

### 🖼️ Required Assets
To ensure the PWA and branding work correctly, you must provide the following files in the `public/` directory:

| File | Description | Recommended Size |
| :--- | :--- | :--- |
| `logos/logo.svg` | Primary logo used in header | SVG or 200x200px |
| `favicon.png` | Browser tab icon | 32x32px |
| `apple-touch-icon.png` | iOS home screen icon | 180x180px |
| `pwa-500x500.png` | Manifest icon (General/Maskable) | 500x500px |
| `screenshot-mobile.png` | App store/Install preview | ~1080x1920px |

*Note: A placeholder `logo.svg` is provided by default.*

### 4. Development
```bash
npm run dev
```

### 5. Deployment
Push your code to GitHub and connect it to **Netlify**. Ensure you configure the build command as `npm run build` and the publish directory as `dist`.

## 📄 License
This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.

## 🤖 AI-Ready
This project includes an `AGENT.md` file with architectural rules and a `/stadium-rules` workspace skill, making it optimized for development with AI assistants like Gemini, ChatGPT, or Claude.

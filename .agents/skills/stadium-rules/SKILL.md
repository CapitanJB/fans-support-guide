---
name: stadium-rules
argument-hint: "[Stadium / Competition] <PDF, URL or text>"
description: >-
  Use this skill when the user provides an official stadium regulation, code of
  conduct, or prohibited-items document (PDF, URL, image, or pasted text) and
  wants to extract and format stadium security rules into rows ready for the
  STADIUM_RULES tab in Google Sheets for Fans Support Guide.
---

# Stadium Rules Generator (`STADIUM_RULES`)

Transforms an official stadium or tournament security regulation (PDF, web page,
image, or raw text) into validated rows ready to import or paste into the
`STADIUM_RULES` Google Sheets tab of **Fans Support Guide**.

## Non-Negotiable Principles

1. **Strict literal fidelity:** Never invent, assume, or extrapolate rules,
   bag dimensions (e.g., do NOT add "A4" unless the source states it),
   powerbank allowances, or medical exemptions that are not explicitly written
   in the source document.
2. **Surface ambiguities explicitly:** Any unclear point, missing detail
   (e.g., bag size not specified, no official PDF URL provided, flag rules
   omitted), official pictogram without matching written text (e.g., a
   "no cigarettes" icon when smoking/vaping is absent from the written list),
   or conditional exception MUST be listed under a dedicated
   **"⚠️ Items for Human Review"** section in the final reply.
3. **Clear, concise language for fans:** Write in the user's target guide
   language (matching the project's `defaultLang` in `src/i18n/ui.ts` or the
   language requested by the user), preserving exact measurements (metric units
   as stated; keep imperial units in parentheses only if present in the source)
   and legal qualifiers (`*`).
4. **No raw HTML or unsafe URLs:** Plain text only (the frontend renders with
   `textContent`). Official links MUST be absolute `https://` or `http://` URLs.

## Workflow

### Step 1. Load Reference Schema & Icon Catalog
Read [references/schema-and-icons.md](./references/schema-and-icons.md) to verify
exact column names, valid `section` values, `rules_id` naming convention, and
standard icons.

### Step 2. Inspect Source Material
- Read the provided PDF (via `read_file`), image, pasted text, or official web page.
- Identify:
  - **Venue / competition name** for `rules_id` (`UPPERCASE_WITH_UNDERSCORES`,
    ASCII only, e.g., `STADE_DE_FRANCE_PARIS`, `TOURNAMENT_GENERAL`) and for
    the `header` row.
  - **Prohibited items** (`prohibited`) — weapons, pyrotechnics, containers,
    alcohol/drugs, umbrellas, cameras/drones, noisemakers, lasers, smoking,
    face coverings, oversized bags, etc.
  - **Permitted items** (`permitted`) — explicitly allowed bags, personal items,
    assistive/medical items, powerbanks (ONLY if explicitly stated or clearly
    covered by personal electronics; otherwise flag for review).
  - **Bag & access rules** (`bag_rules`) — exact max dimensions or volume, bag
    count per person, clear-bag policies, cloakrooms, mandatory searches,
    medical exemptions.
  - **Flag & banner rules** (`flag_rules`) — exact max dimensions, pole length
    and diameter limits, prohibited political/discriminatory/commercial content.
  - **Disclaimers** (`disclaimer`) — footnotes explaining `*` asterisks,
    security inspection/CCTV notices, or organizer overrides.
  - **Official links** (`official_link`) — direct `https://` URLs to the
    official regulation PDF or venue rules page (if available).

### Step 3. Generate & Validate CSV
1. Build the 6-column RFC-4180 UTF-8 CSV:
   `rules_id,section,order,icon,text,url`
   - Quote every field containing commas `,`, double quotes `"` (escaped as `""`),
     or newlines.
   - Start `order` at `1` within each `section` (`1, 2, 3...`).
   - Omit empty sections rather than inventing placeholder rows.
2. Save the generated CSV to a temporary/scratch file (or a target path if
   requested) and run the validator script:
   ```bash
   node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs <path-to-csv>
   ```
   Useful export flags for Google Sheets (avoiding terminal tab-to-space expansion
   and duplicate headers):
   - Export a **headerless CSV** ready for *File → Import → Upload → Append to current sheet*:
     ```bash
     node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs <path-to-csv> --out-csv <path-append.csv> --no-header
     ```
   - Export a **TSV file with real `\t` tabs** and/or copy it directly to the system clipboard:
     ```bash
     node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs <path-to-csv> --tsv --no-header --out-tsv <path.tsv> --clipboard
     ```
     *(Note: `--clipboard` preserves real `\t` tabs and UTF-8 emojis on Windows, macOS, and Linux; if clipboard access is unavailable, it logs a warning while keeping exported files intact.)*
3. Fix any validation errors or warnings before presenting the output.

### Step 4. Deliver Actionable Output to the User
Always include in your final response:
1. **Proposed `rules_id`** and exact value to enter in column **`I` (`rules_id`)** of the `MATCHES` tab.
2. **Row count summary** by section (`header`, `prohibited`, `permitted`, `bag_rules`, `flag_rules`, `disclaimer`, `official_link`).
3. **Path to the headerless CSV ready to import** (`--out-csv ... --no-header`) via *File → Import → Upload → Append to current sheet* (recommended method when working from a CLI/terminal, since copying TSV text from a terminal may expand `\t` tabs into spaces).
4. **TSV output / `--clipboard` status** (and full CSV with header for reference or initial sheet creation).
5. **⚠️ Items for Human Review**: explicit list of any missing details, ambiguities, pictograms without matching written text, or organizer-dependent caveats.

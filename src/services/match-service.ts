/**
 * Match Service - Core engine for match-driven survival guide
 * Fetches data from Google Sheets (POIs, Matches, Timeline, Stadium Rules)
 */

export interface PointOfInterest {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  description: string;
  address: string;
  icon?: string;
  city: string;
}

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  date: string; // DD/MM/YYYY or YYYY-MM-DD
  time: string;
  stadiumId: string;
  city: string;
  competition?: string;
  rulesId?: string;
  stadium?: PointOfInterest;
}

export interface TimelineEvent {
  matchId: string;
  type: string;
  time: string;
  title: string;
  description: string;
  poiId?: string;
  poi?: PointOfInterest;
}

export type StadiumRuleSection =
  | 'header'
  | 'prohibited'
  | 'permitted'
  | 'bag_rules'
  | 'flag_rules'
  | 'disclaimer'
  | 'official_link';

export interface StadiumRuleItem {
  rulesId: string;
  section: StadiumRuleSection;
  order: number;
  icon: string;
  text: string;
  url?: string;
}

export interface StadiumRulesSet {
  rulesId: string;
  header?: StadiumRuleItem;
  prohibited: StadiumRuleItem[];
  permitted: StadiumRuleItem[];
  bagRules: StadiumRuleItem[];
  flagRules: StadiumRuleItem[];
  disclaimers: StadiumRuleItem[];
  officialLinks: StadiumRuleItem[];
}

export type StadiumRulesMap = Record<string, StadiumRulesSet>;

export interface SurvivalData {
  pois: PointOfInterest[];
  matches: Match[];
  timeline: TimelineEvent[];
  stadiumRules: StadiumRulesMap;
}

const URLS = {
  POIS:
    import.meta.env.PUBLIC_CSV_URL_POIS ||
    import.meta.env.CSV_URL_POIS ||
    'REPLACE_WITH_YOUR_GOOGLE_SHEETS_CSV_URL_FOR_POIS',
  MATCHES:
    import.meta.env.PUBLIC_CSV_URL_MATCHES ||
    import.meta.env.CSV_URL_MATCHES ||
    'REPLACE_WITH_YOUR_GOOGLE_SHEETS_CSV_URL_FOR_MATCHES',
  TIMELINE:
    import.meta.env.PUBLIC_CSV_URL_TIMELINE ||
    import.meta.env.CSV_URL_TIMELINE ||
    'REPLACE_WITH_YOUR_GOOGLE_SHEETS_CSV_URL_FOR_TIMELINE',
  STADIUM_RULES:
    import.meta.env.PUBLIC_CSV_URL_STADIUM_RULES ||
    import.meta.env.CSV_URL_STADIUM_RULES ||
    'REPLACE_WITH_YOUR_GOOGLE_SHEETS_CSV_URL_FOR_STADIUM_RULES'
};

const VALID_RULE_SECTIONS = new Set<StadiumRuleSection>([
  'header',
  'prohibited',
  'permitted',
  'bag_rules',
  'flag_rules',
  'disclaimer',
  'official_link'
]);

const DEFAULT_RULES_ID = 'DEFAULT';
const CACHE_KEY = 'survival_guide_data';
const CACHE_EXPIRY = 60 * 60 * 1000; // 1 hour

let inFlightFetch: Promise<SurvivalData> | null = null;

function isConfiguredUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('REPLACE_WITH_')) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function normalizeRulesId(rulesId?: string): string {
  return (rulesId || '').trim().toUpperCase();
}

function createEmptyRulesSet(rulesId: string): StadiumRulesSet {
  return {
    rulesId,
    prohibited: [],
    permitted: [],
    bagRules: [],
    flagRules: [],
    disclaimers: [],
    officialLinks: []
  };
}

function hasRulesContent(rulesSet?: StadiumRulesSet): boolean {
  if (!rulesSet) return false;
  return (
    rulesSet.prohibited.length > 0 ||
    rulesSet.permitted.length > 0 ||
    rulesSet.bagRules.length > 0 ||
    rulesSet.flagRules.length > 0 ||
    rulesSet.disclaimers.length > 0 ||
    rulesSet.officialLinks.length > 0
  );
}

/**
 * Parses STADIUM_RULES CSV rows into a normalized map keyed by uppercase rules_id.
 */
export function parseStadiumRules(rows: string[][]): StadiumRulesMap {
  const rulesMap: StadiumRulesMap = {};

  for (const cols of rows.slice(1)) {
    const rulesId = normalizeRulesId(cols[0]);
    const section = (cols[1] || '').trim().toLowerCase() as StadiumRuleSection;
    const parsedOrder = parseInt((cols[2] || '').trim(), 10);
    const order = Number.isNaN(parsedOrder) ? Number.MAX_SAFE_INTEGER : parsedOrder;
    const icon = (cols[3] || '').trim();
    const text = (cols[4] || '').trim();
    const url = (cols[5] || '').trim() || undefined;

    if (!rulesId || !VALID_RULE_SECTIONS.has(section) || !text) {
      continue;
    }

    if (section === 'official_link' && !url) {
      continue;
    }

    if (!rulesMap[rulesId]) {
      rulesMap[rulesId] = createEmptyRulesSet(rulesId);
    }

    const item: StadiumRuleItem = {
      rulesId,
      section,
      order,
      icon,
      text,
      ...(url ? { url } : {})
    };

    const target = rulesMap[rulesId];
    switch (section) {
      case 'header':
        if (!target.header || item.order < target.header.order) {
          target.header = item;
        }
        break;
      case 'prohibited':
        target.prohibited.push(item);
        break;
      case 'permitted':
        target.permitted.push(item);
        break;
      case 'bag_rules':
        target.bagRules.push(item);
        break;
      case 'flag_rules':
        target.flagRules.push(item);
        break;
      case 'disclaimer':
        target.disclaimers.push(item);
        break;
      case 'official_link':
        target.officialLinks.push(item);
        break;
    }
  }

  const byOrder = (a: StadiumRuleItem, b: StadiumRuleItem) => a.order - b.order;
  for (const set of Object.values(rulesMap)) {
    set.prohibited.sort(byOrder);
    set.permitted.sort(byOrder);
    set.bagRules.sort(byOrder);
    set.flagRules.sort(byOrder);
    set.disclaimers.sort(byOrder);
    set.officialLinks.sort(byOrder);
  }

  return rulesMap;
}

/**
 * Resolves stadium rules for a match: explicit rulesId -> DEFAULT -> null.
 */
export function resolveStadiumRules(
  stadiumRules: StadiumRulesMap | undefined,
  rulesId?: string
): StadiumRulesSet | null {
  if (!stadiumRules) return null;

  const normalizedId = normalizeRulesId(rulesId);
  if (normalizedId && hasRulesContent(stadiumRules[normalizedId])) {
    return stadiumRules[normalizedId];
  }

  if (hasRulesContent(stadiumRules[DEFAULT_RULES_ID])) {
    return stadiumRules[DEFAULT_RULES_ID];
  }

  return null;
}

/**
 * Robust CSV parser that handles newlines and commas within quoted fields.
 */
function parseCSV(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (current !== '' || row.length > 0) {
        row.push(current.trim());
        result.push(row);
        current = '';
        row = [];
      }
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
    } else {
      current += char;
    }
  }

  if (current !== '' || row.length > 0) {
    row.push(current.trim());
    result.push(row);
  }

  return result;
}

async function fetchCSV(url: string): Promise<string[][]> {
  if (!isConfiguredUrl(url)) {
    return [];
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error loading CSV: ${url}`);
  const text = await response.text();
  return parseCSV(text);
}

/**
 * Parses DD/MM/YYYY or YYYY-MM-DD and checks if the match is today or in the future.
 */
export function isCurrentOrFutureMatch(dateStr: string): boolean {
  const trimmed = (dateStr || '').trim();
  if (!trimmed) return true;

  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      if (!Number.isNaN(day) && !Number.isNaN(month) && !Number.isNaN(year)) {
        const matchDate = new Date(year, month, day, 23, 59, 59, 999);
        return matchDate >= new Date();
      }
    }
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map((n) => parseInt(n, 10));
    const matchDate = new Date(year, month - 1, day, 23, 59, 59, 999);
    return matchDate >= new Date();
  }

  return true;
}

function readCachedData(): { data: SurvivalData; timestamp: number } | null {
  if (typeof localStorage === 'undefined') return null;

  const cached = localStorage.getItem(CACHE_KEY);
  if (!cached) return null;

  try {
    const parsed = JSON.parse(cached);
    const rawData = parsed?.data;
    if (!rawData) return null;

    const matches: Match[] = Array.isArray(rawData.matches)
      ? rawData.matches.filter((m: Match) => isCurrentOrFutureMatch(m.date))
      : [];
    const validMatchIds = new Set(matches.map((m: Match) => m.id));
    const timeline: TimelineEvent[] = Array.isArray(rawData.timeline)
      ? rawData.timeline.filter((t: TimelineEvent) => validMatchIds.has(t.matchId))
      : [];

    const data: SurvivalData = {
      pois: Array.isArray(rawData.pois) ? rawData.pois : [],
      matches,
      timeline,
      stadiumRules:
        rawData.stadiumRules && typeof rawData.stadiumRules === 'object'
          ? rawData.stadiumRules
          : {}
    };

    return {
      data,
      timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : 0
    };
  } catch (error) {
    console.error('Error parsing cache:', error);
    return null;
  }
}

export async function getSurvivalData(): Promise<SurvivalData> {
  const cachedEntry = readCachedData();

  if (
    cachedEntry &&
    Date.now() - cachedEntry.timestamp < CACHE_EXPIRY &&
    typeof navigator !== 'undefined' &&
    !navigator.onLine
  ) {
    return cachedEntry.data;
  }

  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async (): Promise<SurvivalData> => {
    try {
      const [poisRaw, matchesRaw, timelineRaw, stadiumRulesRaw] = await Promise.all([
        fetchCSV(URLS.POIS),
        fetchCSV(URLS.MATCHES),
        fetchCSV(URLS.TIMELINE),
        fetchCSV(URLS.STADIUM_RULES).catch((rulesError) => {
          console.warn('Error loading STADIUM_RULES CSV; falling back to cached rules:', rulesError);
          return null;
        })
      ]);

      const pois: PointOfInterest[] = poisRaw
        .slice(1)
        .map((cols) => ({
          id: cols[0] || '',
          name: cols[1] || '',
          category: cols[2] || '',
          latitude: parseFloat(cols[3]),
          longitude: parseFloat(cols[4]),
          description: cols[5] || '',
          address: cols[6] || '',
          icon: cols[7] || undefined,
          city: cols[8] || ''
        }))
        .filter((p) => !Number.isNaN(p.latitude) && !Number.isNaN(p.longitude));

      // Filter out past matches so they are not kept in memory or cache
      const matches: Match[] = matchesRaw
        .slice(1)
        .map((cols) => ({
          id: cols[0] || '',
          homeTeam: cols[1] || '',
          awayTeam: cols[2] || '',
          date: cols[3] || '',
          time: cols[4] || '',
          stadiumId: cols[5] || '',
          city: cols[6] || '',
          competition: cols[7] ? cols[7].trim() : undefined,
          rulesId: cols[8] ? cols[8].trim() : undefined,
          stadium: pois.find((p) => p.id === cols[5])
        }))
        .filter((m) => Boolean(m.id) && isCurrentOrFutureMatch(m.date));

      const validMatchIds = new Set(matches.map((m) => m.id));

      // Filter out timeline events for past matches
      const timeline: TimelineEvent[] = timelineRaw
        .slice(1)
        .filter((cols) => validMatchIds.has(cols[0]))
        .map((cols) => ({
          matchId: cols[0] || '',
          type: cols[1] || '',
          time: cols[2] || '',
          title: cols[3] || '',
          description: cols[4] || '',
          poiId: cols[5] || undefined,
          poi: pois.find((p) => p.id === cols[5])
        }));

      const stadiumRules: StadiumRulesMap =
        stadiumRulesRaw && stadiumRulesRaw.length > 0
          ? parseStadiumRules(stadiumRulesRaw)
          : cachedEntry?.data.stadiumRules || {};

      const result: SurvivalData = { pois, matches, timeline, stadiumRules };

      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            data: result,
            timestamp: Date.now()
          })
        );
      }

      return result;
    } catch (error) {
      console.error('Error fetching survival data:', error);
      if (cachedEntry) {
        return cachedEntry.data;
      }
      return { pois: [], matches: [], timeline: [], stadiumRules: {} };
    }
  })().finally(() => {
    inFlightFetch = null;
  });

  return inFlightFetch;
}

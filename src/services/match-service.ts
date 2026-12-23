/**
 * Match Service - Core engine for match-driven survival guide
 * Fetches data from Google Sheets (POIs, Matches, Timeline)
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

export interface SurvivalData {
  pois: PointOfInterest[];
  matches: Match[];
  timeline: TimelineEvent[];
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
    'REPLACE_WITH_YOUR_GOOGLE_SHEETS_CSV_URL_FOR_TIMELINE'
};

const CACHE_KEY = 'survival_guide_data';
const CACHE_EXPIRY = 60 * 60 * 1000; // 1 hour

let inFlightFetch: Promise<SurvivalData> | null = null;

function isConfiguredUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('REPLACE_WITH_')) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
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
      timeline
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
      const [poisRaw, matchesRaw, timelineRaw] = await Promise.all([
        fetchCSV(URLS.POIS),
        fetchCSV(URLS.MATCHES),
        fetchCSV(URLS.TIMELINE)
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

      const result: SurvivalData = { pois, matches, timeline };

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
      return { pois: [], matches: [], timeline: [] };
    }
  })().finally(() => {
    inFlightFetch = null;
  });

  return inFlightFetch;
}

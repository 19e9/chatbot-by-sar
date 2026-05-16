import { getDatabase } from './database';
import { getSolutionsByIncidentId } from './queries';
import type { Incident, Solution, SearchResult } from '../types';

// Stop words to filter out
const STOP_WORDS = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
    'may', 'might', 'must', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your',
    'this', 'that', 'these', 'those', 'what', 'which', 'who', 'not', 'working',
    'work', 'problem', 'incident', 'help', 'need', 'please', 'can', 'how', 'why',
]);

// Scoring weights
const WEIGHTS = {
    FTS: 0.5,
    KEYWORD: 0.3,
    SYMPTOM: 0.2,
};

/**
 * Normalize query string
 */
function normalizeQuery(query: string): string {
    return query
        .toLowerCase()
        .trim()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ');
}

/**
 * Tokenize query into meaningful words
 */
function tokenize(query: string): string[] {
    return query
        .split(' ')
        .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

/**
 * Build FTS5 query string
 */
function buildFtsQuery(tokens: string[]): string {
    if (tokens.length === 0) return '';

    // Use prefix matching with OR
    return tokens.map((token) => `${token}*`).join(' OR ');
}

/**
 * Search incidents using FTS5 and scoring
 */
export async function searchIncidents(query: string): Promise<SearchResult[]> {
    const db = await getDatabase();

    const normalizedQuery = normalizeQuery(query);
    const tokens = tokenize(normalizedQuery);

    if (tokens.length === 0) {
        return [];
    }

    const ftsQuery = buildFtsQuery(tokens);

    try {
        // FTS search with ranking
        const ftsResults = await db.getAllAsync<{
            id: string;
            rank: number;
        }>(`
      SELECT 
        incidents_fts.id,
        bm25(incidents_fts) as rank
      FROM incidents_fts
      WHERE incidents_fts MATCH ?
      ORDER BY rank
      LIMIT 50
    `, [ftsQuery]);

        if (ftsResults.length === 0) {
            // Fallback to LIKE search if FTS returns nothing
            return fallbackSearch(tokens);
        }

        // Get full incident data
        const incidentIds = ftsResults.map((r) => r.id);
        const rankMap = new Map(ftsResults.map((r) => [r.id, Math.abs(r.rank)]));

        const placeholders = incidentIds.map(() => '?').join(',');
        const incidents = await db.getAllAsync<{
            id: string;
            org_id: string;
            system_id: string | null;
            title: string;
            description: string;
            keywords: string;
            symptoms: string;
            priority: string;
            is_active: number;
            version: number;
            updated_at: string;
            deleted_at: string | null;
        }>(`
      SELECT * FROM incidents 
      WHERE id IN (${placeholders}) 
      AND deleted_at IS NULL 
      AND is_active = 1
    `, incidentIds);

        // Calculate scores
        const results: SearchResult[] = [];

        for (const incidentRow of incidents) {
            const incident = mapIncidentRow(incidentRow);
            const ftsRank = rankMap.get(incident.id) || 0;

            // Calculate keyword matches
            const keywordMatches = tokens.filter((token) =>
                incident.keywords.some((kw) => kw.toLowerCase().includes(token))
            );
            const keywordScore = keywordMatches.length / Math.max(tokens.length, 1);

            // Calculate symptom matches
            const symptomMatches = tokens.filter((token) =>
                incident.symptoms.some((s) => s.toLowerCase().includes(token))
            );
            const symptomScore = symptomMatches.length / Math.max(tokens.length, 1);

            // Combined score (normalize FTS rank to 0-1 range)
            const normalizedFtsRank = Math.min(ftsRank / 10, 1);
            const score =
                normalizedFtsRank * WEIGHTS.FTS +
                keywordScore * WEIGHTS.KEYWORD +
                symptomScore * WEIGHTS.SYMPTOM;

            // Get solutions
            const solutions = await getSolutionsByIncidentId(incident.id);

            results.push({
                incident,
                solutions,
                score,
                matchDetails: {
                    keywordMatches,
                    ftsRank,
                },
            });
        }

        // Sort by score descending
        results.sort((a, b) => b.score - a.score);

        return results.slice(0, 10);
    } catch (error) {
        console.error('FTS search error:', error);
        return fallbackSearch(tokens);
    }
}

/**
 * Fallback search using LIKE (when FTS fails)
 */
async function fallbackSearch(tokens: string[]): Promise<SearchResult[]> {
    const db = await getDatabase();

    // Build LIKE conditions
    const conditions = tokens.map(() =>
        '(title LIKE ? OR description LIKE ? OR keywords LIKE ? OR symptoms LIKE ?)'
    ).join(' OR ');

    const params = tokens.flatMap((token) => [
        `%${token}%`,
        `%${token}%`,
        `%${token}%`,
        `%${token}%`,
    ]);

    const incidents = await db.getAllAsync<{
        id: string;
        org_id: string;
        system_id: string | null;
        title: string;
        description: string;
        keywords: string;
        symptoms: string;
        priority: string;
        is_active: number;
        version: number;
        updated_at: string;
        deleted_at: string | null;
    }>(`
    SELECT * FROM incidents 
    WHERE (${conditions})
    AND deleted_at IS NULL 
    AND is_active = 1
    LIMIT 20
  `, params);

    const results: SearchResult[] = [];

    for (const incidentRow of incidents) {
        const incident = mapIncidentRow(incidentRow);
        const solutions = await getSolutionsByIncidentId(incident.id);

        // Simple scoring based on title match
        const titleMatches = tokens.filter((t) =>
            incident.title.toLowerCase().includes(t)
        ).length;
        const score = titleMatches / tokens.length;

        results.push({
            incident,
            solutions,
            score,
            matchDetails: {
                keywordMatches: [],
                ftsRank: 0,
            },
        });
    }

    return results.sort((a, b) => b.score - a.score);
}

function mapIncidentRow(r: {
    id: string;
    org_id: string;
    system_id: string | null;
    title: string;
    description: string;
    keywords: string;
    symptoms: string;
    priority: string;
    is_active: number;
    version: number;
    updated_at: string;
    deleted_at: string | null;
}): Incident {
    return {
        id: r.id,
        orgId: r.org_id,
        systemId: r.system_id,
        title: r.title,
        description: r.description,
        keywords: JSON.parse(r.keywords || '[]'),
        symptoms: JSON.parse(r.symptoms || '[]'),
        priority: r.priority as Incident['priority'],
        isActive: r.is_active === 1,
        version: r.version,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
    };
}

import { getDatabase } from './database';
import type { User, System, Incident, Solution } from '../types';

// ============ User Profile ============

export async function saveUserProfile(user: User): Promise<void> {
    const db = await getDatabase();

    console.log('💾 Saving user profile to DB:', JSON.stringify(user, null, 2));

    await db.runAsync(
        `INSERT OR REPLACE INTO user_profile 
     (id, email, first_name, last_name, role, org_id, id_number, city, team_leader_city, assigned_system_name, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, user.email, user.firstName, user.lastName, user.role, user.orgId, user.idNumber || null, user.city || null, user.teamLeaderCity || null, user.assignedSystemName || null, new Date().toISOString()]
    );
    console.log('✅ User profile saved successfully');
}

export async function getUserProfile(): Promise<User | null> {
    const db = await getDatabase();

    const result = await db.getFirstAsync<{
        id: string;
        email: string;
        first_name: string;
        last_name: string;
        role: string;
        org_id: string;
        id_number: string | null;
        city: string | null;
        team_leader_city: string | null;
        assigned_system_name: string | null;
    }>('SELECT * FROM user_profile LIMIT 1');

    if (!result) return null;

    return {
        id: result.id,
        email: result.email,
        firstName: result.first_name,
        lastName: result.last_name,
        role: result.role as User['role'],
        orgId: result.org_id,
        idNumber: result.id_number || undefined,
        city: result.city || undefined,
        teamLeaderCity: result.team_leader_city || undefined,
        assignedSystemName: result.assigned_system_name || undefined,
    };
}

export async function clearUserProfile(): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM user_profile');
}

// ============ Systems ============

export async function insertSystem(system: System): Promise<void> {
    const db = await getDatabase();

    await db.runAsync(
        `INSERT OR REPLACE INTO systems 
     (id, org_id, name, description, parent_id, sort_order, is_active, version, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            system.id,
            system.orgId,
            system.name,
            system.description,
            system.parentId,
            system.sortOrder,
            system.isActive ? 1 : 0,
            system.version,
            system.updatedAt,
            system.deletedAt,
        ]
    );
}

export async function getSystems(): Promise<System[]> {
    const db = await getDatabase();

    const results = await db.getAllAsync<{
        id: string;
        org_id: string;
        name: string;
        description: string;
        parent_id: string | null;
        sort_order: number;
        is_active: number;
        version: number;
        updated_at: string;
        deleted_at: string | null;
    }>('SELECT * FROM systems WHERE deleted_at IS NULL ORDER BY sort_order, name');

    return results.map((r) => ({
        id: r.id,
        orgId: r.org_id,
        name: r.name,
        description: r.description,
        parentId: r.parent_id,
        sortOrder: r.sort_order,
        isActive: r.is_active === 1,
        version: r.version,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
    }));
}

export async function deleteSystem(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM systems WHERE id = ?', [id]);
}

// ============ Incidents ============

export async function insertIncident(incident: Incident): Promise<void> {
    const db = await getDatabase();

    await db.runAsync(
        `INSERT OR REPLACE INTO incidents 
     (id, org_id, system_id, title, description, keywords, symptoms, priority, is_active, version, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            incident.id,
            incident.orgId,
            incident.systemId,
            incident.title,
            incident.description,
            JSON.stringify(incident.keywords),
            JSON.stringify(incident.symptoms),
            incident.priority,
            incident.isActive ? 1 : 0,
            incident.version,
            incident.updatedAt,
            incident.deletedAt,
        ]
    );

    // Update FTS index
    await updateIncidentFTS(incident);
}

async function updateIncidentFTS(incident: Incident): Promise<void> {
    const db = await getDatabase();

    // Delete existing FTS entry
    try {
        await db.runAsync(
            `DELETE FROM incidents_fts WHERE id = ?`,
            [incident.id]
        );
    } catch {
        // Ignore if not exists
    }

    // Insert new FTS entry
    if (!incident.deletedAt) {
        await db.runAsync(
            `INSERT INTO incidents_fts (id, title, description, keywords, symptoms)
       VALUES (?, ?, ?, ?, ?)`,
            [
                incident.id,
                incident.title,
                incident.description,
                incident.keywords.join(' '),
                incident.symptoms.join(' '),
            ]
        );
    }
}

export async function getIncidentById(id: string): Promise<Incident | null> {
    const db = await getDatabase();

    const result = await db.getFirstAsync<{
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
    }>('SELECT * FROM incidents WHERE id = ? AND deleted_at IS NULL', [id]);

    if (!result) return null;

    return mapIncidentRow(result);
}

export async function deleteIncident(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM incidents WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM incidents_fts WHERE id = ?', [id]);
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

// ============ Solutions ============

export async function insertSolution(solution: Solution): Promise<void> {
    const db = await getDatabase();

    await db.runAsync(
        `INSERT OR REPLACE INTO solutions 
     (id, org_id, incident_id, title, content, images, attachments, estimated_time, difficulty, tools_required, is_active, version, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            solution.id,
            solution.orgId,
            solution.incidentId,
            solution.title,
            solution.content,
            JSON.stringify(solution.images),
            JSON.stringify(solution.attachments),
            solution.estimatedTime,
            solution.difficulty,
            JSON.stringify(solution.toolsRequired),
            solution.isActive ? 1 : 0,
            solution.version,
            solution.updatedAt,
            solution.deletedAt,
        ]
    );
}

export async function getSolutionsByIncidentId(incidentId: string): Promise<Solution[]> {
    const db = await getDatabase();

    const results = await db.getAllAsync<{
        id: string;
        org_id: string;
        incident_id: string;
        title: string;
        content: string;
        images: string;
        attachments: string;
        estimated_time: number | null;
        difficulty: string;
        tools_required: string;
        safety_warnings: string;
        is_active: number;
        version: number;
        updated_at: string;
        deleted_at: string | null;
    }>('SELECT * FROM solutions WHERE incident_id = ? AND deleted_at IS NULL', [incidentId]);

    return results.map(mapSolutionRow);
}

export async function deleteSolution(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM solutions WHERE id = ?', [id]);
}

function mapSolutionRow(r: {
    id: string;
    org_id: string;
    incident_id: string;
    title: string;
    content: string;
    images: string;
    attachments: string;
    estimated_time: number | null;
    difficulty: string;
    tools_required: string;
    safety_warnings: string;
    is_active: number;
    version: number;
    updated_at: string;
    deleted_at: string | null;
}): Solution {
    return {
        id: r.id,
        orgId: r.org_id,
        incidentId: r.incident_id,
        title: r.title,
        content: r.content,
        images: JSON.parse(r.images || '[]'),
        attachments: JSON.parse(r.attachments || '[]'),
        estimatedTime: r.estimated_time,
        difficulty: r.difficulty as Solution['difficulty'],
        toolsRequired: JSON.parse(r.tools_required || '[]'),

        isActive: r.is_active === 1,
        version: r.version,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
    };
}

// ============ Sync Metadata ============

export async function setSyncMetadata(key: string, value: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
        'INSERT OR REPLACE INTO sync_metadata (key, value) VALUES (?, ?)',
        [key, value]
    );
}

export async function getSyncMetadata(key: string): Promise<string | null> {
    const db = await getDatabase();
    const result = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM sync_metadata WHERE key = ?',
        [key]
    );
    return result?.value ?? null;
}

// ============ Bulk Operations ============

export async function clearAllData(): Promise<void> {
    const db = await getDatabase();

    await db.execAsync(`
    DELETE FROM solutions;
    DELETE FROM incidents;
    DELETE FROM incidents_fts;
    DELETE FROM systems;
    DELETE FROM cached_images;
    DELETE FROM sync_metadata;
  `);
}

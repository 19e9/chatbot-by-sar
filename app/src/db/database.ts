import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

/**
 * Get or create database instance
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;

  db = await SQLite.openDatabaseAsync('troubleshoot.db');

  // Enable WAL mode for better performance
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  return db;
}

/**
 * Initialize database schema
 */
export async function initializeDatabase(): Promise<void> {
  const database = await getDatabase();

  // Pre-check: drop solutions table if it has a stale schema (missing incident_id)
  try {
    await database.execAsync('SELECT incident_id FROM solutions LIMIT 1;');
  } catch {
    await database.execAsync('DROP TABLE IF EXISTS solutions;');
  }

  await database.execAsync(`
    -- User profile (single row, stores logged-in user)
    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      role TEXT NOT NULL,
      org_id TEXT NOT NULL,
      id_number TEXT,
      last_sync_at TEXT,
      synced_at TEXT
    );
    
    -- Systems
    CREATE TABLE IF NOT EXISTS systems (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      parent_id TEXT,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_systems_org ON systems(org_id);
    
    -- Incidents
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      system_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      keywords TEXT,
      symptoms TEXT,
      priority TEXT DEFAULT 'medium',
      is_active INTEGER DEFAULT 1,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_org ON incidents(org_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_system ON incidents(system_id);
    
    -- Solutions
    CREATE TABLE IF NOT EXISTS solutions (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL,
      incident_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT,
      images TEXT,
      attachments TEXT,
      estimated_time INTEGER,
      difficulty TEXT DEFAULT 'medium',
      tools_required TEXT,
      safety_warnings TEXT,
      is_active INTEGER DEFAULT 1,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_solutions_org ON solutions(org_id);
    CREATE INDEX IF NOT EXISTS idx_solutions_incident ON solutions(incident_id);
    
    -- Cached Images
    CREATE TABLE IF NOT EXISTS cached_images (
      id TEXT PRIMARY KEY,
      remote_url TEXT NOT NULL,
      local_path TEXT NOT NULL,
      solution_id TEXT NOT NULL,
      file_size INTEGER,
      downloaded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_images_solution ON cached_images(solution_id);
    
    -- Sync Metadata
    CREATE TABLE IF NOT EXISTS sync_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Create FTS5 virtual table for incidents
  // We drop and recreate to ensure schema changes (removing content='incidents')
  await database.execAsync('DROP TABLE IF EXISTS incidents_fts;');

  await database.execAsync(`
      CREATE VIRTUAL TABLE IF NOT EXISTS incidents_fts USING fts5(
        id UNINDEXED,
        title,
        description,
        keywords,
        symptoms
      );
    `);

  // Run schema migrations for existing tables
  try {
    await database.execAsync('ALTER TABLE user_profile ADD COLUMN id_number TEXT;');
  } catch (error) {
    // Column already exists or table doesn't exist yet (handled by CREATE)
  }

  try {
    await database.execAsync('ALTER TABLE solutions ADD COLUMN attachments TEXT;');
  } catch (error) {
    // Column already exists
  }

  try {
    await database.execAsync('ALTER TABLE user_profile ADD COLUMN city TEXT;');
    await database.execAsync('ALTER TABLE user_profile ADD COLUMN team_leader_city TEXT;');
  } catch (error) {
    // Columns already exist
  }

  try {
    await database.execAsync('ALTER TABLE user_profile ADD COLUMN assigned_system_name TEXT;');
  } catch (error) {
    // Column already exists
  }

  console.log('✅ Database initialized');
}

/**
 * Close database connection
 */
export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.closeAsync();
    db = null;
  }
}

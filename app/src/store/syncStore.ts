import { create } from 'zustand';
import api, { API_BASE_URL } from '../services/api';
import * as FileSystem from 'expo-file-system/legacy';
import {
    insertSystem,
    insertIncident,
    insertSolution,
    deleteSystem,
    deleteIncident,
    deleteSolution,
    setSyncMetadata,
    getSyncMetadata,
    clearAllData,
} from '../db/queries';
import type { SyncData, FullSyncResponse, DeltaSyncResponse, Solution, ApiResponse } from '../types';

// Lazily resolve directories - documentDirectory is not available at module load time
function getImageDir(): string {
    return `${FileSystem.documentDirectory}images/`;
}
function getDocsDir(): string {
    return `${FileSystem.documentDirectory}documents/`;
}

interface SyncState {
    isSyncing: boolean;
    syncProgress: number;
    lastSyncAt: string | null;
    syncError: string | null;
    lastAutoSyncAttempt: number | null;

    // Actions
    performFullSync: () => Promise<void>;
    performDeltaSync: (isAutoSync?: boolean) => Promise<void>;
    downloadImages: (solutions: Solution[]) => Promise<void>;
    downloadAttachments: (solutions: Solution[]) => Promise<void>;
    loadLastSyncTime: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set, get) => ({
    isSyncing: false,
    syncProgress: 0,
    lastSyncAt: null,
    syncError: null,
    lastAutoSyncAttempt: null,

    loadLastSyncTime: async () => {
        const lastSync = await getSyncMetadata('last_sync_at');
        set({ lastSyncAt: lastSync });
    },

    performFullSync: async () => {
        console.log('🔄 Starting full sync...');
        set({ isSyncing: true, syncProgress: 0, syncError: null });

        try {
            // Clear existing data
            console.log('🗑️  Clearing existing data...');
            await clearAllData();
            set({ syncProgress: 10 });

            // Fetch full data from API
            console.log('📡 Fetching data from /sync/full...');
            const response = await api.get<ApiResponse<FullSyncResponse>>('/sync/full');
            console.log('✅ Sync response received:', response.status);

            if (!response.data.success || !response.data.data) {
                console.error('❌ Sync response invalid:', response.data);
                throw new Error(response.data.message || 'Sync failed');
            }

            const { data, syncedAt } = response.data.data;
            console.log('📦 Data received:', { systems: data.systems.length, incidents: data.incidents.length, solutions: data.solutions.length });
            set({ syncProgress: 30 });

            // Insert data into SQLite
            await insertSyncData(data, (progress) => {
                set({ syncProgress: 30 + progress * 0.4 });
            });

            set({ syncProgress: 70 });

            // Download images
            await get().downloadImages(data.solutions);
            // Download attachments
            await get().downloadAttachments(data.solutions);

            set({ syncProgress: 95 });

            // Save sync timestamp
            await setSyncMetadata('last_sync_at', syncedAt);

            set({
                isSyncing: false,
                syncProgress: 100,
                lastSyncAt: syncedAt,
                // Reset auto sync attempt on successful full sync
                lastAutoSyncAttempt: Date.now(),
            });
        } catch (error) {
            console.error('❌ Full sync failed:', { message: error instanceof Error ? error.message : 'Unknown', error });
            const message = error instanceof Error ? error.message : 'Sync failed';
            set({ isSyncing: false, syncError: message });
        }
    },

    performDeltaSync: async (isAutoSync = false) => {
        const { lastSyncAt, lastAutoSyncAttempt, isSyncing } = get();

        // Prevent concurrent syncs
        if (isSyncing) return;

        // Auto-sync cooldown (e.g., 5 minutes)
        if (isAutoSync && lastAutoSyncAttempt) {
            const fiveMinutes = 5 * 60 * 1000;
            if (Date.now() - lastAutoSyncAttempt < fiveMinutes) {
                console.log('⏳ Auto-sync skipped (cooldown active)');
                return;
            }
        }

        if (!lastSyncAt) {
            // No previous sync, do full sync
            return get().performFullSync();
        }

        console.log(`🔄 Starting ${isAutoSync ? 'auto-' : ''}delta sync...`);
        set({ isSyncing: true, syncProgress: 0, syncError: null });

        if (isAutoSync) {
            set({ lastAutoSyncAttempt: Date.now() });
        }

        try {
            // Fetch delta from API
            const response = await api.get<ApiResponse<DeltaSyncResponse>>(
                `/sync/delta?since=${lastSyncAt}`
            );

            if (!response.data.success || !response.data.data) {
                throw new Error(response.data.message || 'Delta sync failed');
            }

            const { data, deletions, syncedAt } = response.data.data;
            set({ syncProgress: 30 });

            // Process deletions first
            for (const id of deletions.solutions) {
                await deleteSolution(id);
            }
            for (const id of deletions.incidents) {
                await deleteIncident(id);
            }
            for (const id of deletions.systems) {
                await deleteSystem(id);
            }

            set({ syncProgress: 50 });

            // Upsert updated data
            await insertSyncData(data, (progress) => {
                set({ syncProgress: 50 + progress * 0.3 });
            });

            set({ syncProgress: 80 });

            // Download new images
            await get().downloadImages(data.solutions);
            // Download new attachments
            await get().downloadAttachments(data.solutions);

            set({ syncProgress: 95 });

            // Save sync timestamp
            await setSyncMetadata('last_sync_at', syncedAt);

            set({
                isSyncing: false,
                syncProgress: 100,
                lastSyncAt: syncedAt,
            });
            console.log('✅ Delta sync completed');
        } catch (error) {
            console.error('❌ Delta sync failed:', error);
            const message = error instanceof Error ? error.message : 'Delta sync failed';
            set({ isSyncing: false, syncError: message });
        }
    },

    downloadImages: async (solutions: Solution[]) => {
        const imageDir = getImageDir();
        console.log('📂 IMAGE_DIR:', imageDir);
        // Ensure image directory exists
        const dirInfo = await FileSystem.getInfoAsync(imageDir);
        if (!dirInfo.exists) {
            await FileSystem.makeDirectoryAsync(imageDir, { intermediates: true });
        }

        for (const solution of solutions) {
            if (!solution.images || solution.images.length === 0) continue;

            for (const image of solution.images) {
                try {
                    const downloadUrl = toDownloadUrl(image.url);
                    const filename = `${solution.id}_${image.order}_${hashUrl(image.url)}.jpg`;
                    const localPath = `${imageDir}${filename}`;

                    // Check if already downloaded
                    const fileInfo = await FileSystem.getInfoAsync(localPath);
                    if (fileInfo.exists) continue;

                    // Download using the mobile-reachable URL
                    console.log(`📥 Downloading image: ${downloadUrl}`);
                    await FileSystem.downloadAsync(downloadUrl, localPath);

                    // Update image with local path (in-memory for now)
                    image.localPath = localPath;
                    console.log(`✅ Image saved to: ${localPath}`);
                } catch (error) {
                    console.error(`❌ Failed to download image: ${image.url}`, error);
                }
            }
        }
    },

    downloadAttachments: async (solutions: Solution[]) => {
        const docsDir = getDocsDir();
        console.log('📂 DOCS_DIR:', docsDir);
        // Ensure documents directory exists
        const dirInfo = await FileSystem.getInfoAsync(docsDir);
        if (!dirInfo.exists) {
            await FileSystem.makeDirectoryAsync(docsDir, { intermediates: true });
        }

        for (const solution of solutions) {
            if (!solution.attachments || solution.attachments.length === 0) continue;

            for (const attachment of solution.attachments) {
                try {
                    const downloadUrl = toDownloadUrl(attachment.url);
                    // Use a deterministic filename: solutionId_attachmentId_filename
                    const filename = `${solution.id}_${attachment.id}_${attachment.filename}`;
                    const localPath = `${docsDir}${filename}`;

                    // Check if already downloaded
                    const fileInfo = await FileSystem.getInfoAsync(localPath);
                    if (fileInfo.exists) continue;

                    // Download using the mobile-reachable URL
                    console.log(`📥 Downloading attachment: ${downloadUrl}`);
                    await FileSystem.downloadAsync(downloadUrl, localPath);

                    // Update attachment with local path (in-memory)
                    attachment.localPath = localPath;
                    console.log(`✅ Attachment saved to: ${localPath}`);
                } catch (error) {
                    console.error(`❌ Failed to download attachment: ${attachment.url}`, error);
                }
            }
        }
    },
}));

/**
 * Insert sync data into SQLite
 */
async function insertSyncData(
    data: SyncData,
    onProgress?: (progress: number) => void
): Promise<void> {
    const totalItems =
        data.systems.length +
        data.incidents.length +
        data.solutions.length;

    let processed = 0;

    // Insert systems
    for (const system of data.systems) {
        await insertSystem(system);
        processed++;
        onProgress?.(processed / totalItems);
    }

    // Insert incidents
    for (const incident of data.incidents) {
        await insertIncident(incident);
        processed++;
        onProgress?.(processed / totalItems);
    }

    // Insert solutions
    for (const solution of data.solutions) {
        await insertSolution(solution);
        processed++;
        onProgress?.(processed / totalItems);
    }
}

/**
 * Convert any URL format to a download-ready URL using the mobile app's API base.
 */
function toDownloadUrl(url: string): string {
    if (!url) return url;

    // Relative path — prepend API_BASE_URL
    if (url.startsWith('/')) {
        return `${API_BASE_URL}${url}`;
    }

    // Localhost URL — extract path & prepend API_BASE_URL
    if (url.startsWith('http://localhost') || url.startsWith('https://localhost')) {
        try {
            const parsed = new URL(url);
            return `${API_BASE_URL}${parsed.pathname}`;
        } catch {
            return url;
        }
    }

    // Already a full URL (S3 or correct IP) — return as-is
    return url;
}

/**
 * Simple hash for URL to create unique filename
 */
function hashUrl(url: string): string {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
        const char = url.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
}

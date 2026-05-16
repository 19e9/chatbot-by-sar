import { Types } from 'mongoose';
import { Systems } from '../models/System.js';

import { Incident } from '../models/Incident.js';
import { Solution } from '../models/Solution.js';
import { config } from '../config/env.js';

export interface SyncData {
    systems: unknown[];
    incidents: unknown[];
    solutions: unknown[];
}

export interface DeltaSyncData extends SyncData {
    deletions: {
        systems: string[];
        incidents: string[];
        solutions: string[];
    };
}

export interface ImageInfo {
    id: string;
    url: string;
    solutionId: string;
    filename: string;
    size?: number;
}

export class SyncService {
    /**
     * Get full sync data for a user's organization
     */
    async getFullSyncData(orgId: string): Promise<{ data: SyncData; syncedAt: string }> {
        const orgObjectId = new Types.ObjectId(orgId);
        const syncedAt = new Date().toISOString();

        const [systems, incidents, solutions] = await Promise.all([
            Systems.find({ orgId: orgObjectId }).lean(),
            Incident.find({ orgId: orgObjectId }).lean(),
            Solution.find({ orgId: orgObjectId }).lean(),
        ]);

        // Transform MongoDB documents for client
        const data: SyncData = {
            systems: systems.map((doc) => this.transformDocument(doc)),
            incidents: incidents.map((doc) => this.transformDocument(doc)),
            solutions: solutions.map((doc) => this.transformDocument(doc)),
        };

        return { data, syncedAt };
    }

    /**
     * Get delta sync data (changes since a given timestamp)
     */
    async getDeltaSyncData(
        orgId: string,
        since: Date
    ): Promise<{ data: SyncData; deletions: DeltaSyncData['deletions']; syncedAt: string }> {
        const orgObjectId = new Types.ObjectId(orgId);
        const syncedAt = new Date().toISOString();

        // Get updated records
        const filter = { orgId: orgObjectId, updatedAt: { $gt: since } };

        const [systems, incidents, solutions] = await Promise.all([
            Systems.find(filter).lean(),
            Incident.find(filter).lean(),
            Solution.find(filter).lean(),
        ]);

        // Separate active records from deleted ones (deletedAt != null means deleted)
        const activeSystems = systems.filter((c) => !c.deletedAt);
        const activeIncidents = incidents.filter((i) => !i.deletedAt);
        const activeSolutions = solutions.filter((s) => !s.deletedAt);

        const deletedSystems = systems.filter((c) => c.deletedAt).map((c) => c._id.toString());
        const deletedIncidents = incidents.filter((i) => i.deletedAt).map((i) => i._id.toString());
        const deletedSolutions = solutions.filter((s) => s.deletedAt).map((s) => s._id.toString());

        const data: SyncData = {
            systems: activeSystems.map((doc) => this.transformDocument(doc)),
            incidents: activeIncidents.map((doc) => this.transformDocument(doc)),
            solutions: activeSolutions.map((doc) => this.transformDocument(doc)),
        };

        const deletions = {
            systems: deletedSystems,
            incidents: deletedIncidents,
            solutions: deletedSolutions,
        };

        return { data, deletions, syncedAt };
    }

    /**
     * Get all images for offline caching
     */
    async getAllImages(orgId: string): Promise<ImageInfo[]> {
        const orgObjectId = new Types.ObjectId(orgId);

        const solutions = await Solution.find({
            orgId: orgObjectId,
            deletedAt: null,
            'images.0': { $exists: true }, // Only solutions with images
        })
            .select('_id images')
            .lean();

        const images: ImageInfo[] = [];

        for (const solution of solutions) {
            for (const image of solution.images) {
                images.push({
                    id: image.id,
                    url: this.toAbsoluteUrl(image.url),
                    solutionId: solution._id.toString(),
                    filename: image.filename,
                });
            }
        }

        return images;
    }

    /**
     * Convert a relative URL to an absolute URL using API_URL.
     * Handles both relative paths (/uploads/...) and legacy absolute URLs (http://localhost:...).
     */
    private toAbsoluteUrl(url: string): string {
        if (!url) return url;

        // Already absolute but pointing to localhost — rewrite to API_URL
        if (url.startsWith('http://localhost') || url.startsWith('https://localhost')) {
            try {
                const parsed = new URL(url);
                return `${config.server.apiUrl}${parsed.pathname}`;
            } catch {
                return url;
            }
        }

        // Relative path — prepend API_URL
        if (url.startsWith('/')) {
            return `${config.server.apiUrl}${url}`;
        }

        // Already a full URL (S3, etc.) — return as-is
        return url;
    }

    /**
     * Transform MongoDB document for client consumption
     */
    private transformDocument(doc: any): Record<string, unknown> {
        const transformed: Record<string, unknown> = { ...doc };

        // Convert _id to id
        if (doc._id) {
            transformed.id = doc._id.toString();
            delete transformed._id;
        }

        // Convert ObjectId references to strings
        const objectIdFields = ['orgId', 'systemId', 'incidentId', 'parentId', 'createdBy'];
        for (const field of objectIdFields) {
            if (doc[field] && typeof doc[field] === 'object' && 'toString' in doc[field]) {
                transformed[field] = doc[field].toString();
            }
        }

        // Rewrite image URLs to absolute
        if (Array.isArray(doc.images)) {
            transformed.images = doc.images.map((img: any) => ({
                ...img,
                url: this.toAbsoluteUrl(img.url),
            }));
        }

        // Rewrite attachment URLs to absolute
        if (Array.isArray(doc.attachments)) {
            transformed.attachments = doc.attachments.map((att: any) => ({
                ...att,
                url: this.toAbsoluteUrl(att.url),
            }));
        }

        // Remove __v
        delete transformed.__v;

        return transformed;
    }
}

export const syncService = new SyncService();

// User related types
export type UserRole = 'system_owner' | 'teamleader' | 'teammember' | 'technical' | 'manager' | 'section_head' | 'audit' | 'l1_team_leader';

export interface User {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    orgId: string;
    idNumber?: string;
    city?: string;
    teamLeaderCity?: string;
    assignedSystemId?: string;
    assignedSystemName?: string;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

export interface LoginResponse {
    accessToken: string;
    refreshToken: string;
    user: User;
}

// Data models
export interface System {
    id: string;
    orgId: string;
    name: string;
    description: string;
    parentId: string | null;
    sortOrder: number;
    isActive: boolean;
    version: number;
    updatedAt: string;
    deletedAt: string | null;
}

export type IncidentPriority = 'low' | 'medium' | 'high' | 'urgent' | 'emergency';

export interface Incident {
    id: string;
    orgId: string;
    systemId: string | null;
    title: string;
    description: string;
    keywords: string[];
    symptoms: string[];
    priority: IncidentPriority;
    isActive: boolean;
    version: number;
    updatedAt: string;
    deletedAt: string | null;
}

export type SolutionDifficulty = 'easy' | 'medium' | 'hard';

export interface SolutionImage {
    id: string;
    url: string;
    filename: string;
    caption: string;
    order: number;
    localPath?: string; // Added after download
}

export interface SolutionAttachment {
    id: string;
    url: string;
    filename: string;
    type: 'image' | 'video' | 'pdf' | 'document';
    mimeType: string;
    size: number;
    order: number;
    localPath?: string;
}

export interface Solution {
    id: string;
    orgId: string;
    incidentId: string;
    title: string;
    content: string;
    images: SolutionImage[];
    attachments: SolutionAttachment[];
    estimatedTime: number | null;
    difficulty: SolutionDifficulty;
    toolsRequired: string[];

    isActive: boolean;
    version: number;
    updatedAt: string;
    deletedAt: string | null;
}

// Sync types
export interface SyncData {
    systems: System[];
    incidents: Incident[];
    solutions: Solution[];
}

export interface DeltaSyncResponse {
    data: SyncData;
    deletions: {
        systems: string[];
        incidents: string[];
        solutions: string[];
    };
    syncedAt: string;
}

export interface FullSyncResponse {
    data: SyncData;
    syncedAt: string;
}

// Search types
export interface SearchResult {
    incident: Incident;
    solutions: Solution[];
    score: number;
    matchDetails: {
        keywordMatches: string[];
        ftsRank: number;
    };
}

// API response wrapper
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

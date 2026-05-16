// User types
export type UserRole = 'system_owner' | 'teamleader' | 'teammember' | 'technical' | 'manager' | 'section_head' | 'audit' | 'l1_team_leader';
export type CityCode = 'MB1' | 'MB2' | 'MB3' | 'MB4' | 'MB5' | 'MB6' | 'MB7' | 'MB8' | 'MB9' | 'MB10' | 'SD';

export interface User {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    idNumber?: string;
    role: UserRole;
    orgId: string;
    city?: CityCode; // Required for Teamleader role
    assignedSystemId?: string | {
        _id: string;
        name: string;
    }; // For Technical role - filters incidents/solutions
    createdBy?: string | {
        _id: string;
        firstName: string;
        lastName: string;
        city?: CityCode;
    }; // ID or User object
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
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
    createdAt: string;
    updatedAt: string;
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
    createdAt: string;
    updatedAt: string;
    systemName?: string;
    viewCount?: number;
}

export type SolutionDifficulty = 'easy' | 'medium' | 'hard';

export interface SolutionImage {
    id: string;
    url: string;
    filename: string;
    caption: string;
    order: number;
}

export interface SolutionAttachment {
    id: string;
    url: string;
    filename: string;
    type: 'image' | 'video' | 'pdf' | 'document';
    mimeType: string;
    size: number;
    order: number;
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
    createdAt: string;
    updatedAt: string;
}

// API response types
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface LoginResponse {
    accessToken: string;
    refreshToken: string;
    user: User;
}

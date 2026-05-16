import { z } from 'zod';

// Common schemas
const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

// Organization schemas
export const createOrganizationSchema = z.object({
    name: z.string().min(1).max(100),
    slug: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens'),
});

export const updateOrganizationSchema = createOrganizationSchema.partial();

// User schemas
export const createUserSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6).max(100),
    role: z.enum(['system_owner', 'teamleader', 'l1_team_leader', 'teammember', 'technical', 'manager', 'section_head', 'audit']),
    orgId: objectIdSchema.optional(),
    firstName: z.string().min(1).max(50),
    lastName: z.string().min(1).max(50),
    idNumber: z.string().regex(/^\d{1,4}$/, 'ID Number must be 1-4 digits'),
    city: z.enum(['MB1', 'MB2', 'MB3', 'MB4', 'MB5', 'MB6', 'MB7', 'MB8', 'MB9', 'MB10', 'SD']).optional(),
    assignedSystemId: objectIdSchema.optional(),
    isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
    email: z.string().email().optional(),
    password: z.string().min(6).max(100).optional(),
    role: z.enum(['system_owner', 'teamleader', 'l1_team_leader', 'teammember', 'technical', 'manager', 'section_head', 'audit']).optional(),
    firstName: z.string().min(1).max(50).optional(),
    lastName: z.string().min(1).max(50).optional(),
    idNumber: z.string().regex(/^\d{1,4}$/, 'ID Number must be 1-4 digits').optional(),
    city: z.enum(['MB1', 'MB2', 'MB3', 'MB4', 'MB5', 'MB6', 'MB7', 'MB8', 'MB9', 'MB10', 'SD']).optional(),
    assignedSystemId: objectIdSchema.optional(),
    isActive: z.boolean().optional(),
});

// System schemas
export const createSystemSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional().default(''),
    parentId: objectIdSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).optional().default(0),
});

export const updateSystemSchema = createSystemSchema.partial();

// Incident schemas
export const createIncidentSchema = z.object({
    systemId: objectIdSchema.nullable().optional(),
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional().default(''),
    keywords: z.array(z.string().max(50)).max(20).optional().default([]),
    symptoms: z.array(z.string().max(200)).max(20).optional().default([]),
    priority: z.enum(['low', 'medium', 'high', 'urgent', 'emergency']).optional().default('medium'),
});

export const updateIncidentSchema = createIncidentSchema.partial();

// Solution schemas
export const createSolutionSchema = z.object({
    incidentId: objectIdSchema,
    title: z.string().min(1).max(200),
    content: z.string().max(10000).optional().default(''),
    estimatedTime: z.number().int().min(0).nullable().optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
    toolsRequired: z.array(z.string().max(100)).max(20).optional().default([]),
    isActive: z.boolean().optional().default(true),
});

export const updateSolutionSchema = createSolutionSchema.partial();

// Query params
export const paginationSchema = z.object({
    page: z.preprocess(
        (val) => (val ? parseInt(String(val), 10) : 1),
        z.number().int().min(1).default(1)
    ),
    limit: z.preprocess(
        (val) => (val ? parseInt(String(val), 10) : 20),
        z.number().int().min(1).max(1000).default(20)
    ),
    search: z.string().optional(),
    systemId: z.string().optional(),
    priority: z.string().optional(),
    isActive: z.string().transform(v => v === 'true' ? true : v === 'false' ? false : undefined).optional(),
});

export const syncDeltaQuerySchema = z.object({
    since: z.string().datetime('Invalid ISO date format'),
});

// Type exports
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CreateSystemInput = z.infer<typeof createSystemSchema>;
export type UpdateSystemInput = z.infer<typeof updateSystemSchema>;

export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;
export type UpdateIncidentInput = z.infer<typeof updateIncidentSchema>;
export type CreateSolutionInput = z.infer<typeof createSolutionSchema>;
export type UpdateSolutionInput = z.infer<typeof updateSolutionSchema>;
export type PaginationQuery = z.infer<typeof paginationSchema>;
export type SyncDeltaQuery = z.infer<typeof syncDeltaQuerySchema>;

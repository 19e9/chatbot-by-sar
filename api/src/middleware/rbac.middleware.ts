import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../models/User.js';
import { sendForbidden, sendUnauthorized } from '../utils/responses.js';

type RoleCheck = UserRole | UserRole[];

/**
 * Middleware to check if user has required role(s)
 * @param allowedRoles - Single role or array of roles that are allowed
 */
export function requireRole(allowedRoles: RoleCheck) {
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.user || !req.userRole) {
            sendUnauthorized(res, 'Authentication required');
            return;
        }

        if (!roles.includes(req.userRole as UserRole)) {
            sendForbidden(res, `Requires one of these roles: ${roles.join(', ')}`);
            return;
        }

        next();
    };
}

/**
 * Middleware to ensure user can only access their own organization's data
 * Expects orgId as a route parameter or in request body
 */
export function requireOrgAccess(req: Request, res: Response, next: NextFunction): void {
    if (!req.user || !req.orgId) {
        sendUnauthorized(res, 'Authentication required');
        return;
    }

    // System owner can bypass org restrictions
    if (req.userRole === 'system_owner') {
        next();
        return;
    }

    const targetOrgId = req.params.orgId || req.body?.orgId;

    if (targetOrgId && targetOrgId !== req.orgId) {
        sendForbidden(res, 'You can only access your own organization\'s data');
        return;
    }

    next();
}

/**
 * Middleware to check if user can manage a specific user
 * Teamleaders can only manage Teammember users they created
 * System owners can manage anyone
 */
export async function canManageUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.user || !req.userRole || !req.userId) {
        sendUnauthorized(res, 'Authentication required');
        return;
    }

    // System owner can manage anyone
    if (req.userRole === 'system_owner') {
        next();
        return;
    }

    // For other roles, we'll check in the controller
    // This middleware just ensures authentication
    next();
}

// Convenience middleware combinations
export const requireOwner = requireRole('system_owner');
export const requireTeamleader = requireRole(['teamleader', 'system_owner']);
export const requireTeamleaderOnly = requireRole('teamleader');
export const requireTeammember = requireRole(['teammember', 'teamleader', 'system_owner']);
export const requireTechnical = requireRole(['technical', 'teamleader', 'system_owner']);

// Read-only roles can view Users, Systems, Incidents, Solutions (+ Dashboard analytics for all)
export const requireViewers = requireRole(['system_owner', 'teamleader', 'manager', 'section_head', 'audit', 'l1_team_leader']);
// Activity Logs: only system_owner and audit
export const requireLogsAccess = requireRole(['system_owner', 'audit']);

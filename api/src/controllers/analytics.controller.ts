import { Request, Response } from 'express';
import { Incident } from '../models/Incident.js';
import { Solution } from '../models/Solution.js';
import { User } from '../models/User.js';
import SearchLog from '../models/SearchLog.js';
import { Systems } from '../models/System.js';
import { SupportTicket } from '../models/SupportTicket.js';
import mongoose, { Types } from 'mongoose';

async function getTechnicalSystemId(userId?: string): Promise<Types.ObjectId | null> {
    if (!userId) return null;
    const user = await User.findById(userId).select('assignedSystemId').lean();
    return user?.assignedSystemId || null;
}



export const getDashboardStats = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const userRole = req.userRole;
        const userId = req.userId;

        // orgIdObj available for specific queries
        const orgIdObj = orgId ? new Types.ObjectId(orgId) : null;
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

        // Most searched in last 24h
        const getMostSearched24h = async () => {
            const recent = await SearchLog.find({ orgId, lastSearchedAt: { $gte: yesterday } })
                .sort({ count: -1 })
                .limit(1)
                .lean();
            return recent[0]?.term || null;
        };

        // ─── SYSTEM OWNER ─────────────────────────────────────────────────
        if (userRole === 'system_owner') {
            const [totalUsers, totalIncidents, totalSystems, mostSearched] = await Promise.all([
                User.countDocuments({ orgId, deletedAt: null }),
                Incident.countDocuments({ orgId, deletedAt: null }),
                Systems.countDocuments({ orgId, deletedAt: null }),
                getMostSearched24h(),
            ]);
            return res.json({
                success: true, data: {
                    role: 'system_owner',
                    totalUsers, totalIncidents, totalSystems, mostSearchedLast24h: mostSearched,
                }
            });
        }

        // ─── MANAGER / SECTION HEAD ───────────────────────────────────────
        if (userRole === 'manager' || userRole === 'section_head') {
            const [totalUsers, totalTeamleaders, totalIncidents, totalSystems, mostSearched] = await Promise.all([
                User.countDocuments({ orgId, deletedAt: null }),
                User.countDocuments({ orgId, role: 'teamleader', deletedAt: null }),
                Incident.countDocuments({ orgId, deletedAt: null }),
                Systems.countDocuments({ orgId, deletedAt: null }),
                getMostSearched24h(),
            ]);
            return res.json({
                success: true, data: {
                    role: userRole,
                    totalUsers, totalTeamleaders, totalIncidents, totalSystems, mostSearchedLast24h: mostSearched,
                }
            });
        }

        // ─── AUDIT / L1 TEAM LEADER ───────────────────────────────────────
        if (userRole === 'audit' || userRole === 'l1_team_leader') {
            const [totalUsers, totalTeamleaders, incidentsLast24h, totalIncidents, totalSystems] = await Promise.all([
                User.countDocuments({ orgId, deletedAt: null }),
                User.countDocuments({ orgId, role: 'teamleader', deletedAt: null }),
                Incident.countDocuments({ orgId, deletedAt: null, createdAt: { $gte: yesterday } }),
                Incident.countDocuments({ orgId, deletedAt: null }),
                Systems.countDocuments({ orgId, deletedAt: null }),
            ]);
            return res.json({
                success: true, data: {
                    role: userRole,
                    totalUsers, totalTeamleaders, incidentsLast24h, totalIncidents, totalSystems,
                }
            });
        }

        // ─── TECHNICAL ────────────────────────────────────────────────────
        if (userRole === 'technical') {
            const systemId = await getTechnicalSystemId(userId);
            let totalIncidents = 0;
            let totalUsers = 0;
            let incidentQuery: any = { orgId, deletedAt: null };
            if (systemId) {
                incidentQuery.systemId = systemId;
                [totalIncidents, totalUsers] = await Promise.all([
                    Incident.countDocuments(incidentQuery),
                    User.countDocuments({ orgId: orgIdObj, deletedAt: null, assignedSystemId: systemId }),
                ]);
            }
            const mostSearched = await getMostSearched24h();
            return res.json({
                success: true, data: {
                    role: 'technical',
                    totalIncidents, totalUsers, mostSearchedLast24h: mostSearched,
                }
            });
        }

        // ─── TEAMLEADER ───────────────────────────────────────────────────
        if (userRole === 'teamleader') {
            const [totalCreatedUsers, totalTickets] = await Promise.all([
                User.countDocuments({ createdBy: new Types.ObjectId(userId!), deletedAt: null }),
                SupportTicket.countDocuments({ orgId, createdBy: new Types.ObjectId(userId!), closedAt: null }),
            ]);
            return res.json({
                success: true, data: {
                    role: 'teamleader',
                    totalCreatedUsers, totalTickets,
                }
            });
        }

        // ─── DEFAULT / TEAMMEMBER ─────────────────────────────────────────
        const totalIncidents = await Incident.countDocuments({ orgId, deletedAt: null });
        res.json({ success: true, data: { role: userRole, totalIncidents } });

    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats' });
    }
};

export const getIncidentsByPriority = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const userRole = req.userRole;

        let matchStage: any = { orgId: new mongoose.Types.ObjectId(orgId!), deletedAt: null };

        if (userRole === 'technical') {
            const systemId = await getTechnicalSystemId(req.userId);
            if (systemId) {
                matchStage.systemId = new mongoose.Types.ObjectId(systemId.toString());
            }
        }

        const stats = await Incident.aggregate([
            { $match: matchStage },
            { $group: { _id: '$priority', count: { $sum: 1 } } }
        ]);

        const priorities = ['low', 'medium', 'high', 'urgent', 'emergency'];
        const formatted = priorities.map(p => ({
            priority: p,
            count: stats.find(s => s._id === p)?.count || 0
        }));

        res.json({ success: true, data: formatted });
    } catch (error) {
        console.error('Priority stats error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch priority stats' });
    }
};

export const getIncidentsBySystem = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const userRole = req.userRole;

        let matchStage: any = { orgId: new mongoose.Types.ObjectId(orgId!), deletedAt: null };

        if (userRole === 'technical') {
            const systemId = await getTechnicalSystemId(req.userId);
            if (systemId) {
                matchStage.systemId = new mongoose.Types.ObjectId(systemId.toString());
            }
        }

        const stats = await Incident.aggregate([
            { $match: matchStage },
            {
                $lookup: {
                    from: 'systems',
                    localField: 'systemId',
                    foreignField: '_id',
                    as: 'system'
                }
            },
            {
                $group: {
                    _id: { $ifNull: [{ $arrayElemAt: ['$system.name', 0] }, 'Unassigned'] },
                    count: { $sum: 1 }
                }
            },
            { $sort: { count: -1 } },
            { $limit: 6 }
        ]);

        res.json({ success: true, data: stats.map(s => ({ name: s._id, count: s.count })) });
    } catch (error) {
        console.error('System stats error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch system stats' });
    }
};

export const getRecentActivity = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const userRole = req.userRole;

        if (userRole === 'technical') {
            res.json({ success: true, data: [] });
            return;
        }

        const recentIncidents = await Incident.find({ orgId, deletedAt: null })
            .sort({ createdAt: -1 })
            .limit(10)
            .select('title priority createdAt systemId')
            .populate('systemId', 'name')
            .lean();

        const recentSolutions = await Solution.find({ orgId, deletedAt: null })
            .sort({ createdAt: -1 })
            .limit(10)
            .select('title incidentId createdAt')
            .populate('incidentId', 'title')
            .lean();

        const activity = [
            ...recentIncidents.map(i => ({
                id: i._id,
                type: 'incident',
                title: i.title,
                subtitle: (i.systemId as any)?.name || 'No System',
                meta: i.priority,
                timestamp: i.createdAt
            })),
            ...recentSolutions.map(s => ({
                id: s._id,
                type: 'solution',
                title: s.title,
                subtitle: `For: ${(s.incidentId as any)?.title || 'Unknown Incident'}`,
                meta: 'solution',
                timestamp: s.createdAt
            }))
        ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 10);

        res.json({ success: true, data: activity });
    } catch (error) {
        console.error('Recent activity error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch recent activity' });
    }
};

export const trackSearch = async (req: Request, res: Response) => {
    try {
        const { term } = req.body;
        const orgId = req.orgId;

        if (!term || typeof term !== 'string' || term.trim().length === 0) {
            res.status(400).json({ success: false, message: 'Invalid search term' });
            return;
        }

        const normalizedTerm = term.toLowerCase().trim();

        await SearchLog.findOneAndUpdate(
            { term: normalizedTerm, orgId },
            { $inc: { count: 1 }, $set: { lastSearchedAt: new Date() } },
            { upsert: true, new: true }
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Track search error:', error);
        res.status(500).json({ success: false, message: 'Failed to track search' });
    }
};

export const trackView = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        await Incident.findByIdAndUpdate(id, { $inc: { viewCount: 1 } });
        res.json({ success: true });
    } catch (error) {
        console.error('Track view error:', error);
        res.status(500).json({ success: false, message: 'Failed to track view' });
    }
};

export const getTopIncidents = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const userRole = req.userRole;

        let query: any = { orgId, deletedAt: null };

        if (userRole === 'technical') {
            const systemId = await getTechnicalSystemId(req.userId);
            if (systemId) {
                query.systemId = systemId;
            }
        }

        const incidents = await Incident.find(query)
            .sort({ viewCount: -1 })
            .limit(5)
            .select('title viewCount');

        res.json({
            success: true,
            data: incidents.map(i => ({ name: i.title, value: i.viewCount || 0 }))
        });
    } catch (error) {
        console.error('Top issues error:', error);
        res.status(500).json({ success: false, message: 'Failed to get top issues' });
    }
};

export const getTopKeywords = async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;

        const logs = await SearchLog.find({ orgId })
            .sort({ count: -1 })
            .limit(10);

        res.json({
            success: true,
            data: logs.map(l => ({ term: l.term, count: l.count }))
        });
    } catch (error) {
        console.error('Top keywords error:', error);
        res.status(500).json({ success: false, message: 'Failed to get top keywords' });
    }
};

export const getSystemStats = async (req: Request, res: Response) => {
    try {
        if (req.userRole !== 'system_owner') {
            res.status(403).json({ success: false, message: 'Forbidden' });
            return;
        }

        const orgId = req.orgId;

        const userStats = await User.aggregate([
            { $match: { orgId: new mongoose.Types.ObjectId(orgId!) } },
            { $group: { _id: '$role', count: { $sum: 1 } } }
        ]);

        const activeUsers = await User.countDocuments({ orgId, isActive: true });
        const inactiveUsers = await User.countDocuments({ orgId, isActive: false });

        res.json({
            success: true,
            data: {
                userRoles: userStats.map(s => ({ name: s._id, value: s.count })),
                userActivity: [
                    { name: 'Active Users', value: activeUsers },
                    { name: 'Inactive Users', value: inactiveUsers }
                ]
            }
        });
    } catch (error) {
        console.error('System stats error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch system stats' });
    }
};

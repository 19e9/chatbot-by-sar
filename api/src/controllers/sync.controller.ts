import { Request, Response, NextFunction } from 'express';
import { syncService } from '../services/sync.service.js';
import { sendSuccess } from '../utils/responses.js';

export async function fullSync(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const result = await syncService.getFullSyncData(orgId);

        sendSuccess(res, result);
    } catch (error) {
        next(error);
    }
}

export async function deltaSync(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const since = new Date(req.query.since as string);

        const result = await syncService.getDeltaSyncData(orgId, since);

        sendSuccess(res, result);
    } catch (error) {
        next(error);
    }
}

export async function getImages(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const orgId = req.orgId;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const images = await syncService.getAllImages(orgId);

        sendSuccess(res, { images });
    } catch (error) {
        next(error);
    }
}

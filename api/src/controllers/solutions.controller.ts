import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { Solution } from '../models/Solution.js';
import { Incident } from '../models/Incident.js';
import { User } from '../models/User.js';
import { uploadService } from '../services/upload.service.js';
import { sendSuccess, sendCreated, sendNoContent, sendNotFound, sendError } from '../utils/responses.js';
import { CreateSolutionInput, UpdateSolutionInput } from '../validators/admin.schema.js';

export async function listSolutions(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const orgId = req.orgId;
        const incidentId = req.query.incidentId as string | undefined;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const query: Record<string, unknown> = {
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        };

        if (incidentId) {
            query.incidentId = new Types.ObjectId(incidentId);
        }

        // For Technical users, filter solutions by their assigned system
        const userId = req.userId;
        const userRole = req.userRole;
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (user?.assignedSystemId) {
                // Get all incidents in the user's assigned system
                const systemIncidents = await Incident.find({
                    orgId: new Types.ObjectId(orgId),
                    systemId: user.assignedSystemId,
                    deletedAt: null,
                }).select('_id').lean();

                const incidentIds = systemIncidents.map(incident => incident._id);
                query.incidentId = { $in: incidentIds };
            }
        }

        const solutions = await Solution.find(query)
            .populate('incidentId', 'title')
            .sort({ updatedAt: -1 })
            .lean();

        sendSuccess(res, solutions.map((s) => {
            const inc = s.incidentId as any;
            return {
                ...s,
                id: s._id.toString(),
                incidentId: inc ? (typeof inc === 'object' && '_id' in inc ? inc._id.toString() : inc.toString()) : null,
            };
        }));
    } catch (error) {
        next(error);
    }
}

export async function getSolution(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const userId = req.userId;
        const userRole = req.userRole;

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        })
            .populate('incidentId', 'title systemId')
            .lean();

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        // For Technical users, check if solution's incident belongs to their assigned system
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (user?.assignedSystemId && solution.incidentId) {
                const incident = typeof solution.incidentId === 'object' && 'systemId' in solution.incidentId ?
                    solution.incidentId :
                    await Incident.findById(solution.incidentId).select('systemId').lean();

                if (incident?.systemId?.toString() !== user.assignedSystemId.toString()) {
                    sendNotFound(res, 'Solution not found');
                    return;
                }
            }
        }

        sendSuccess(res, { ...solution, id: solution._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function createSolution(
    req: Request<unknown, unknown, CreateSolutionInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const data = req.body;
        const orgId = req.orgId!;
        const userId = req.userId!;
        const userRole = req.userRole;

        // Verify incident exists and belongs to org
        const incident = await Incident.findOne({
            _id: new Types.ObjectId(data.incidentId),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!incident) {
            sendNotFound(res, 'Incident not found');
            return;
        }

        // For Technical users, validate that the incident belongs to their assigned system
        if (userRole === 'technical') {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (!user?.assignedSystemId) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'No system assigned to user' });
                return;
            }

            if (incident.systemId?.toString() !== user.assignedSystemId.toString()) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'You can only create solutions for incidents in your assigned system' });
                return;
            }
        }

        const solution = await Solution.create({
            ...data,
            orgId: new Types.ObjectId(orgId),
            incidentId: new Types.ObjectId(data.incidentId),
            createdBy: new Types.ObjectId(userId),
        });

        sendCreated(res, { ...solution.toObject(), id: solution._id.toString() });
    } catch (error) {
        next(error);
    }
}

export async function updateSolution(
    req: Request<{ id: string }, unknown, UpdateSolutionInput>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const data = req.body;
        const orgId = req.orgId;
        const userId = req.userId;
        const userRole = req.userRole;

        if (!orgId) {
            res.status(401).json({ success: false, error: 'UNAUTHORIZED', message: 'Organization ID not found' });
            return;
        }

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        }).populate('incidentId', 'systemId');

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        // For Technical users, validate that the solution's incident belongs to their assigned system
        if (userRole === 'technical' && userId) {
            const user = await User.findById(userId).select('assignedSystemId').lean();
            if (!user?.assignedSystemId) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'No system assigned to user' });
                return;
            }

            const incident = typeof solution.incidentId === 'object' && 'systemId' in solution.incidentId ?
                solution.incidentId :
                await Incident.findById(solution.incidentId).select('systemId').lean();

            if (incident?.systemId?.toString() !== user.assignedSystemId.toString()) {
                res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'You can only update solutions for incidents in your assigned system' });
                return;
            }
        }

        // If incidentId is being changed, verify the new incident exists
        if (data.incidentId !== undefined && data.incidentId !== solution.incidentId.toString()) {
            const incident = await Incident.findOne({
                _id: new Types.ObjectId(data.incidentId),
                orgId: new Types.ObjectId(orgId),
                deletedAt: null,
            });

            if (!incident) {
                sendNotFound(res, 'Incident not found');
                return;
            }

            solution.incidentId = new Types.ObjectId(data.incidentId);
        }

        if (data.title !== undefined) solution.title = data.title;
        if (data.content !== undefined) solution.content = data.content;
        if (data.estimatedTime !== undefined) solution.estimatedTime = data.estimatedTime;
        if (data.difficulty !== undefined) solution.difficulty = data.difficulty;
        if (data.toolsRequired !== undefined) solution.toolsRequired = data.toolsRequired;
        if (data.isActive !== undefined) solution.isActive = data.isActive;

        await solution.save();

        sendSuccess(res, { ...solution.toObject(), id: solution._id.toString(), incidentId: solution.incidentId.toString() });
    } catch (error) {
        next(error);
    }
}

export async function deleteSolution(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        // Soft delete
        solution.deletedAt = new Date();
        await solution.save();

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}

export async function uploadImages(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const files = req.files as Express.Multer.File[];

        if (!files || files.length === 0) {
            sendError(res, 'NO_FILES', 400, 'No files uploaded');
            return;
        }

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        const uploadedImages = [];
        const currentOrder = solution.images.length;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const result = await uploadService.uploadImage(file, orgId, id);

            uploadedImages.push({
                id: result.id,
                url: result.url,
                filename: result.filename,
                caption: '',
                order: currentOrder + i,
            });
        }

        // Add to solution
        solution.images.push(...uploadedImages);
        await solution.save();

        sendSuccess(res, { images: uploadedImages });
    } catch (error) {
        next(error);
    }
}

export async function deleteImage(
    req: Request<{ id: string; imageId: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id, imageId } = req.params;
        const orgId = req.orgId!;

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        const imageIndex = solution.images.findIndex((img) => img.id === imageId);

        if (imageIndex === -1) {
            sendNotFound(res, 'Image not found');
            return;
        }

        const image = solution.images[imageIndex];

        // Delete from S3
        try {
            await uploadService.deleteImage(image.url);
        } catch {
            // Log but don't fail if S3 delete fails
        }

        // Remove from solution
        solution.images.splice(imageIndex, 1);

        // Reorder remaining images
        solution.images.forEach((img, idx) => {
            img.order = idx;
        });

        await solution.save();

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}

export async function uploadAttachments(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id } = req.params;
        const orgId = req.orgId!;
        const files = req.files as Express.Multer.File[];

        if (!files || files.length === 0) {
            sendError(res, 'NO_FILES', 400, 'No files uploaded');
            return;
        }

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        const uploadedAttachments = [];
        const currentOrder = solution.attachments?.length || 0;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const result = await uploadService.uploadFile(file, orgId, id);

            let type: 'image' | 'video' | 'pdf' | 'document' = 'document';
            if (file.mimetype.startsWith('image/')) type = 'image';
            else if (file.mimetype === 'application/pdf') type = 'pdf';

            uploadedAttachments.push({
                id: result.id,
                url: result.url,
                filename: result.filename,
                type,
                mimeType: file.mimetype,
                size: file.size,
                order: currentOrder + i,
            });
        }

        if (!solution.attachments) solution.attachments = [];
        solution.attachments.push(...uploadedAttachments);
        await solution.save();

        sendSuccess(res, { attachments: uploadedAttachments });
    } catch (error) {
        next(error);
    }
}

export async function deleteAttachment(
    req: Request<{ id: string; attachmentId: string }>,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const { id, attachmentId } = req.params;
        const orgId = req.orgId!;

        const solution = await Solution.findOne({
            _id: new Types.ObjectId(id),
            orgId: new Types.ObjectId(orgId),
            deletedAt: null,
        });

        if (!solution) {
            sendNotFound(res, 'Solution not found');
            return;
        }

        if (!solution.attachments) {
            sendNotFound(res, 'Attachment not found');
            return;
        }

        const index = solution.attachments.findIndex((att) => att.id === attachmentId);

        if (index === -1) {
            sendNotFound(res, 'Attachment not found');
            return;
        }

        const attachment = solution.attachments[index];

        try {
            await uploadService.deleteImage(attachment.url);
        } catch {
            // Log error but continue
        }

        solution.attachments.splice(index, 1);
        solution.attachments.forEach((att, idx) => {
            att.order = idx;
        });

        await solution.save();

        sendNoContent(res);
    } catch (error) {
        next(error);
    }
}

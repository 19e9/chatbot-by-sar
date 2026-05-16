import { Schema, model, Document, Types } from 'mongoose';

export interface IActivityLog extends Document {
    _id: Types.ObjectId;
    orgId: Types.ObjectId;
    userId: Types.ObjectId;
    userEmail: string;
    action: 'create' | 'update' | 'delete' | 'login' | 'logout' | 'failed_login';
    entityType: 'incident' | 'solution' | 'system' | 'user' | 'organization' | 'auth';
    entityId: Types.ObjectId;
    entityName: string;
    changes?: Record<string, unknown>;
    ipAddress: string;
    userAgent: string;
    timestamp: Date;
}

const activityLogSchema = new Schema<IActivityLog>(
    {
        orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        userEmail: { type: String, required: true },
        action: { type: String, enum: ['create', 'update', 'delete', 'login', 'logout', 'failed_login'], required: true, index: true },
        entityType: {
            type: String,
            enum: ['incident', 'solution', 'system', 'user', 'organization', 'auth'],
            required: true,
            index: true,
        },
        entityId: { type: Schema.Types.ObjectId, required: true },
        entityName: { type: String, required: true },
        changes: { type: Schema.Types.Mixed },
        ipAddress: { type: String, required: true },
        userAgent: { type: String, required: true },
        timestamp: { type: Date, default: Date.now, index: true },
    },
    {
        timestamps: false,
    }
);

// Compound index for efficient queries
activityLogSchema.index({ orgId: 1, timestamp: -1 });
activityLogSchema.index({ orgId: 1, entityType: 1, timestamp: -1 });

export const ActivityLog = model<IActivityLog>('ActivityLog', activityLogSchema);

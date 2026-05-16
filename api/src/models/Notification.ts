import mongoose, { Schema, Document, Types } from 'mongoose';

export type NotificationType =
    | 'new_incident'
    | 'new_user'
    | 'failed_login'
    | 'system_change'
    | 'custom'
    | 'incident_updated'
    | 'incident_deleted'
    | 'user_updated'
    | 'user_deleted';

export interface INotification extends Document {
    _id: Types.ObjectId;
    orgId: Types.ObjectId;
    type: NotificationType;
    title: string;
    body: string;
    // If set, only this specific user sees it
    recipientId?: Types.ObjectId;
    // If set, all users with this role see it
    recipientRole?: string;
    isRead: boolean;
    // Who triggered the notification (null = system)
    createdBy?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
    {
        orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
        type: {
            type: String,
            enum: ['new_incident', 'new_user', 'failed_login', 'system_change', 'custom', 'incident_updated', 'incident_deleted', 'user_updated', 'user_deleted'],
            required: true,
        },
        title: { type: String, required: true, trim: true, maxlength: 200 },
        body: { type: String, required: true, trim: true, maxlength: 1000 },
        recipientId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        recipientRole: { type: String, default: null },
        isRead: { type: Boolean, default: false },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },
    { timestamps: true }
);

notificationSchema.index({ orgId: 1, recipientId: 1, isRead: 1 });
notificationSchema.index({ orgId: 1, recipientRole: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);

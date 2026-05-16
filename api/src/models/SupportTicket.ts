import mongoose, { Schema, Document, Types } from 'mongoose';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type ProblemType = 'forgot_password' | 'update_password' | 'change_email' | 'system_error' | 'other';

export interface ISupportTicket extends Document {
    _id: Types.ObjectId;
    fullName: string;
    email: string;
    problemType: ProblemType;
    message: string;
    status: TicketStatus;
    orgId?: Types.ObjectId; // Optional, if user is logged in or identified
    createdAt: Date;
    updatedAt: Date;
    resolvedAt?: Date;
    resolvedBy?: Types.ObjectId;
}

const supportTicketSchema = new Schema<ISupportTicket>(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
        },
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },
        problemType: {
            type: String,
            enum: ['forgot_password', 'update_password', 'change_email', 'system_error', 'other'],
            required: true,
        },
        message: {
            type: String,
            required: true,
        },
        status: {
            type: String,
            enum: ['open', 'in_progress', 'resolved', 'closed'],
            default: 'open',
        },
        orgId: {
            type: Schema.Types.ObjectId,
            ref: 'Organization',
        },
        resolvedAt: {
            type: Date,
        },
        resolvedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
        },
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true },
    }
);

// Indexes
supportTicketSchema.index({ status: 1 });
supportTicketSchema.index({ createdAt: -1 });
supportTicketSchema.index({ email: 1 });

export const SupportTicket = mongoose.model<ISupportTicket>('SupportTicket', supportTicketSchema);

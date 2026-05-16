import mongoose, { Schema, Document, Types } from 'mongoose';
import crypto from 'crypto';

export interface IRefreshToken extends Document {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    tokenHash: string;
    deviceId: string;
    expiresAt: Date;
    createdAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshToken>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        tokenHash: {
            type: String,
            required: true,
        },
        deviceId: {
            type: String,
            required: true,
            maxlength: 255,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
    }
);

// Indexes
refreshTokenSchema.index({ tokenHash: 1 });
refreshTokenSchema.index({ userId: 1, deviceId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Static method to hash tokens
refreshTokenSchema.statics.hashToken = function (token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
};

export const RefreshToken = mongoose.model<IRefreshToken>('RefreshToken', refreshTokenSchema);

// Helper function to hash tokens
export function hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
}

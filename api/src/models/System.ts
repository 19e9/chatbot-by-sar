import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISystem extends Document {
    _id: Types.ObjectId;
    orgId: Types.ObjectId;
    name: string;
    description: string;
    parentId: Types.ObjectId | null;
    sortOrder: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    version: number;
}

const systemSchema = new Schema<ISystem>(
    {
        orgId: {
            type: Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        description: {
            type: String,
            default: '',
            trim: true,
            maxlength: 500,
        },
        parentId: {
            type: Schema.Types.ObjectId,
            ref: 'System',
            default: null,
        },
        sortOrder: {
            type: Number,
            default: 0,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        deletedAt: {
            type: Date,
            default: null,
        },
        version: {
            type: Number,
            default: 1,
        },
    },
    {
        timestamps: true,
        collection: 'systems',
    }
);

// Indexes
systemSchema.index({ orgId: 1 });
systemSchema.index({ orgId: 1, parentId: 1 });
systemSchema.index({ orgId: 1, name: 1 });
systemSchema.index({ updatedAt: 1 });

// Pre-save hook
systemSchema.pre('save', function () {
    if (!this.isNew) {
        this.version += 1;
    }
});

export const Systems = mongoose.model<ISystem>('System', systemSchema);

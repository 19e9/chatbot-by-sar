import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IOrganization extends Document {
    _id: Types.ObjectId;
    name: string;
    slug: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    version: number;
}

const organizationSchema = new Schema<IOrganization>(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        slug: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 50,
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
    }
);

// Indexes
organizationSchema.index({ slug: 1 }, { unique: true });
organizationSchema.index({ isActive: 1 });
organizationSchema.index({ updatedAt: 1 });

// Pre-save hook to increment version
organizationSchema.pre('save', function () {
    if (!this.isNew) {
        this.version += 1;
    }
});

export const Organization = mongoose.model<IOrganization>('Organization', organizationSchema);

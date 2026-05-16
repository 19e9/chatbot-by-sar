import mongoose, { Schema, Document, Types } from 'mongoose';

export type SolutionDifficulty = 'easy' | 'medium' | 'hard';

export interface ISolutionImage {
    id: string;
    url: string;
    filename: string;
    caption: string;
    order: number;
}

export interface ISolution extends Document {
    _id: Types.ObjectId;
    orgId: Types.ObjectId;
    incidentId: Types.ObjectId;
    title: string;
    content: string;
    images: ISolutionImage[];
    attachments: ISolutionAttachment[];
    estimatedTime: number | null;
    difficulty: SolutionDifficulty;
    toolsRequired: string[];

    isActive: boolean;
    createdBy: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    version: number;
}

const solutionImageSchema = new Schema<ISolutionImage>(
    {
        id: { type: String, required: true },
        url: { type: String, required: true },
        filename: { type: String, required: true },
        caption: { type: String, default: '' },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

export interface ISolutionAttachment {
    id: string;
    url: string;
    filename: string;
    type: 'image' | 'video' | 'pdf' | 'document';
    mimeType: string;
    size: number;
    order: number;
}

const solutionAttachmentSchema = new Schema<ISolutionAttachment>(
    {
        id: { type: String, required: true },
        url: { type: String, required: true },
        filename: { type: String, required: true },
        type: { type: String, enum: ['image', 'video', 'pdf', 'document'], required: true },
        mimeType: { type: String, required: true },
        size: { type: Number, required: true },
        order: { type: Number, default: 0 },
    },
    { _id: false }
);

const solutionSchema = new Schema<ISolution>(
    {
        orgId: {
            type: Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
        },
        incidentId: {
            type: Schema.Types.ObjectId,
            ref: 'Incident',
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        content: {
            type: String,
            default: '',
            maxlength: 10000,
        },
        images: {
            type: [solutionImageSchema],
            default: [],
        },
        attachments: {
            type: [solutionAttachmentSchema],
            default: [],
        },
        estimatedTime: {
            type: Number,
            default: null,
            min: 0,
        },
        difficulty: {
            type: String,
            enum: ['easy', 'medium', 'hard'],
            default: 'medium',
        },
        toolsRequired: {
            type: [String],
            default: [],
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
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
solutionSchema.index({ orgId: 1 });
solutionSchema.index({ incidentId: 1 });
solutionSchema.index({ orgId: 1, incidentId: 1 });
solutionSchema.index({ orgId: 1, updatedAt: 1 });
solutionSchema.index({ updatedAt: 1 });

// Pre-save hook
solutionSchema.pre('save', function () {
    if (!this.isNew) {
        this.version += 1;
    }
});

export const Solution = mongoose.model<ISolution>('Solution', solutionSchema);

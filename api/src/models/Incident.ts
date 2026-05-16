import mongoose, { Schema, Document, Types } from 'mongoose';

export type IncidentPriority = 'low' | 'medium' | 'high' | 'urgent' | 'emergency';

export interface IIncident extends Document {
    _id: Types.ObjectId;
    orgId: Types.ObjectId;
    systemId: Types.ObjectId | null;
    title: string;
    description: string;
    keywords: string[];

    symptoms: string[];
    priority: IncidentPriority;
    isActive: boolean;
    viewCount: number;
    createdBy: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    version: number;
}

const incidentSchema = new Schema<IIncident>(
    {
        orgId: {
            type: Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
        },
        systemId: {
            type: Schema.Types.ObjectId,
            ref: 'System',
            default: null,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        description: {
            type: String,
            default: '',
            trim: true,
            maxlength: 2000,
        },
        keywords: {
            type: [String],
            default: [],
        },

        symptoms: {
            type: [String],
            default: [],
        },
        priority: {
            type: String,
            enum: ['low', 'medium', 'high', 'urgent', 'emergency'],
            default: 'medium',
        },
        viewCount: {
            type: Number,
            default: 0,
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

// Indexes for search and sync
incidentSchema.index({ orgId: 1 });
incidentSchema.index({ orgId: 1, systemId: 1 });
incidentSchema.index({ orgId: 1, keywords: 1 });

incidentSchema.index({ orgId: 1, updatedAt: 1 });
incidentSchema.index({ updatedAt: 1 });

// Text index for server-side search (optional fallback)
incidentSchema.index(
    { title: 'text', description: 'text', keywords: 'text', symptoms: 'text' },
    { weights: { title: 10, keywords: 8, symptoms: 5, description: 3 } }
);

// Pre-save hook
incidentSchema.pre('save', function () {
    // Normalize keywords to lowercase
    this.keywords = this.keywords.map((k) => k.toLowerCase().trim());

    if (!this.isNew) {
        this.version += 1;
    }
});

export const Incident = mongoose.model<IIncident>('Incident', incidentSchema);

import mongoose, { Schema, Document } from 'mongoose';

export interface ISearchLog extends Document {
    term: string;
    count: number;
    orgId: string;
    lastSearchedAt: Date;
}

const SearchLogSchema: Schema = new Schema({
    term: { type: String, required: true },
    count: { type: Number, default: 1 },
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    lastSearchedAt: { type: Date, default: Date.now },
});

// Compound index for efficient lookup and updates
SearchLogSchema.index({ term: 1, orgId: 1 }, { unique: true });

export default mongoose.model<ISearchLog>('SearchLog', SearchLogSchema);

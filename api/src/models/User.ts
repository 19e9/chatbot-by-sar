import mongoose, { Schema, Document, Types } from 'mongoose';
import bcrypt from 'bcrypt';

export type UserRole = 'system_owner' | 'teamleader' | 'teammember' | 'technical' | 'manager' | 'section_head' | 'audit' | 'l1_team_leader';
export type CityCode = 'MB1' | 'MB2' | 'MB3' | 'MB4' | 'MB5' | 'MB6' | 'MB7' | 'MB8' | 'MB9' | 'MB10' | 'SD';

export interface IUser extends Document {
    _id: Types.ObjectId;
    email: string;
    passwordHash: string;
    role: UserRole;
    orgId: Types.ObjectId;
    firstName: string;
    lastName: string;
    idNumber?: string;
    city?: CityCode; // Required for Teamleader role (MB1-MB10-SD)
    assignedSystemId?: Types.ObjectId; // For Technical role - filters issues/solutions by system
    pushToken?: string; // Expo push notification token
    isActive: boolean;
    createdBy: Types.ObjectId | null;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    version: number;

    // Methods
    comparePassword(candidatePassword: string): Promise<boolean>;
    toSafeObject(): Omit<IUser, 'passwordHash'>;
}

const userSchema = new Schema<IUser>(
    {
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 255,
        },
        passwordHash: {
            type: String,
            required: true,
        },
        role: {
            type: String,
            enum: ['system_owner', 'teamleader', 'teammember', 'technical', 'manager', 'section_head', 'audit', 'l1_team_leader'],
            required: true,
            default: 'teammember',
        },
        orgId: {
            type: Schema.Types.ObjectId,
            ref: 'Organization',
            required: true,
        },
        firstName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },
        lastName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },
        idNumber: {
            type: String,
            minlength: 1,
            maxlength: 4,
            trim: true,
        },
        city: {
            type: String,
            enum: ['MB1', 'MB2', 'MB3', 'MB4', 'MB5', 'MB6', 'MB7', 'MB8', 'MB9', 'MB10', 'SD'],
            required: false,
        },
        assignedSystemId: {
            type: Schema.Types.ObjectId,
            ref: 'System',
            required: false,
        },
        pushToken: {
            type: String,
            required: false,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null,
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
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ idNumber: 1 }, { unique: true, sparse: true });
userSchema.index({ orgId: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ updatedAt: 1 });
userSchema.index({ orgId: 1, role: 1 });
userSchema.index({ createdBy: 1 });
userSchema.index({ city: 1 });
userSchema.index({ assignedSystemId: 1 });

// Pre-save hook for password hashing
userSchema.pre('save', async function () {
    if (this.isModified('passwordHash') && !this.passwordHash.startsWith('$2')) {
        this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
    }
    if (!this.isNew) {
        this.version += 1;
    }
});

// Methods
userSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
    return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeObject = function () {
    const obj = this.toObject();
    delete obj.passwordHash;
    return obj;
};

export const User = mongoose.model<IUser>('User', userSchema);

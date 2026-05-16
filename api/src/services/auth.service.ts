import { User, IUser } from '../models/User.js';
import { RefreshToken, hashToken } from '../models/RefreshToken.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken, TokenPayload } from '../utils/jwt.js';
import { config } from '../config/env.js';

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

export interface LoginResult {
    tokens: AuthTokens;
    user: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        role: string;
        orgId: string;
        assignedSystemId?: string; // Optional: Only for Technical role
        assignedSystemName?: string; // Optional: Only for Technical role
        city?: string; // Optional: Only for Teamleader role
        teamLeaderCity?: string; // Optional: For Team Member role
        idNumber?: string;
    };
}

export class AuthService {
    /**
     * Authenticate user and return tokens
     */
    async login(emailOrIdNumber: string, password: string, deviceId: string): Promise<LoginResult | null> {
        // Determine if input is email or ID number
        const isEmail = emailOrIdNumber.includes('@');
        let query: Record<string, unknown>;
        if (isEmail) {
            query = { email: emailOrIdNumber.toLowerCase(), deletedAt: null };
        } else {
            // Search both idNumber (new) and jobNumber (legacy) fields
            query = { $or: [{ idNumber: emailOrIdNumber }, { jobNumber: emailOrIdNumber }], deletedAt: null };
        }

        // Find user
        const user = await User.findOne(query).populate('createdBy', 'city').populate('assignedSystemId', 'name');

        if (!user) {
            return null;
        }

        // Verify password first
        const isValid = await user.comparePassword(password);
        if (!isValid) {
            return null;
        }

        // Check if user is active AFTER password verification
        if (!user.isActive) {
            // Throw a specific error for inactive users
            throw new Error('INACTIVE_USER');
        }

        // Generate tokens
        const tokens = await this.generateTokenPair(user, deviceId);

        let teamLeaderCity;
        if (user.role === 'teammember' && user.createdBy && (user.createdBy as any).city) {
            teamLeaderCity = (user.createdBy as any).city;
        }

        return {
            tokens,
            user: {
                id: user._id.toString(),
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
                orgId: user.orgId.toString(),
                assignedSystemId: user.assignedSystemId ? (user.assignedSystemId as any)._id?.toString() || user.assignedSystemId.toString() : undefined,
                assignedSystemName: user.assignedSystemId ? (user.assignedSystemId as any).name : undefined,
                city: user.city,
                teamLeaderCity,
                idNumber: user.idNumber || (user as any).idNumber,
            },
        };
    }

    /**
     * Refresh access token using refresh token
     */
    async refresh(refreshToken: string, deviceId: string): Promise<AuthTokens | null> {
        try {
            // Verify the refresh token JWT
            const decoded = verifyRefreshToken(refreshToken);

            // Find the stored refresh token
            const tokenHash = hashToken(refreshToken);
            const storedToken = await RefreshToken.findOne({
                tokenHash,
                userId: decoded.sub,
                deviceId,
            });

            if (!storedToken) {
                return null;
            }

            // Check if expired
            if (storedToken.expiresAt < new Date()) {
                await RefreshToken.deleteOne({ _id: storedToken._id });
                return null;
            }

            // Get user
            const user = await User.findOne({
                _id: decoded.sub,
                isActive: true,
                deletedAt: null,
            });

            if (!user) {
                return null;
            }

            // Delete old refresh token (rotation)
            await RefreshToken.deleteOne({ _id: storedToken._id });

            // Generate new token pair
            return this.generateTokenPair(user, deviceId);
        } catch {
            return null;
        }
    }

    /**
     * Logout and invalidate refresh token
     */
    async logout(refreshToken: string, deviceId: string): Promise<boolean> {
        const tokenHash = hashToken(refreshToken);

        const result = await RefreshToken.deleteOne({
            tokenHash,
            deviceId,
        });

        return result.deletedCount > 0;
    }

    /**
     * Logout from all devices
     */
    async logoutAll(userId: string): Promise<void> {
        await RefreshToken.deleteMany({ userId });
    }

    /**
     * Get user by ID
     */
    async getUserById(userId: string) {
        const user = await User.findOne({
            _id: userId,
            isActive: true,
            deletedAt: null,
        }).populate('createdBy', 'city').populate('assignedSystemId', 'name').select('-passwordHash').lean();

        if (!user) {
            return null;
        }

        let teamLeaderCity;
        if (user.role === 'teammember' && user.createdBy && (user.createdBy as any).city) {
            teamLeaderCity = (user.createdBy as any).city;
        }

        return {
            id: user._id.toString(),
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            orgId: user.orgId.toString(),
            assignedSystemId: user.assignedSystemId ? (user.assignedSystemId as any)._id?.toString() || (user as any).assignedSystemId?.toString() : undefined,
            assignedSystemName: user.assignedSystemId ? (user.assignedSystemId as any).name : undefined,
            idNumber: (user as any).idNumber || (user as any).jobNumber,
            city: user.city,
            teamLeaderCity,
        };
    }

    /**
     * Generate access and refresh token pair
     */
    private async generateTokenPair(user: IUser, deviceId: string): Promise<AuthTokens> {
        const tokenPayload: TokenPayload = {
            sub: user._id.toString(),
            email: user.email,
            role: user.role as 'system_owner' | 'teamleader' | 'teammember' | 'technical',
            orgId: user.orgId.toString(),
        };

        const accessToken = generateAccessToken(tokenPayload);
        const refreshToken = generateRefreshToken({
            sub: user._id.toString(),
            deviceId,
        });

        // Calculate expiration (parse the config string like "30d")
        const expiresAt = this.parseExpiration(config.jwt.refreshExpiresIn);

        // Store refresh token hash
        await RefreshToken.create({
            userId: user._id,
            tokenHash: hashToken(refreshToken),
            deviceId,
            expiresAt,
        });

        return { accessToken, refreshToken };
    }

    private parseExpiration(expiresIn: string): Date {
        const now = Date.now();
        const match = expiresIn.match(/^(\d+)([smhd])$/);

        if (!match) {
            // Default to 30 days
            return new Date(now + 30 * 24 * 60 * 60 * 1000);
        }

        const value = parseInt(match[1], 10);
        const unit = match[2];

        const multipliers: Record<string, number> = {
            s: 1000,
            m: 60 * 1000,
            h: 60 * 60 * 1000,
            d: 24 * 60 * 60 * 1000,
        };

        return new Date(now + value * multipliers[unit]);
    }
}

export const authService = new AuthService();

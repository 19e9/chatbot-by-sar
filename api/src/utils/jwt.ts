import jwt, { SignOptions, JwtPayload } from 'jsonwebtoken';
import { config } from '../config/env.js';

export interface TokenPayload {
    sub: string;
    email: string;
    role: 'system_owner' | 'teamleader' | 'teammember' | 'technical' | 'manager' | 'section_head' | 'audit';
    orgId: string;
}

export interface DecodedToken extends Omit<TokenPayload, 'sub'>, JwtPayload {
    sub: string;
}

export function generateAccessToken(payload: TokenPayload): string {
    const options: SignOptions = {
        expiresIn: config.jwt.expiresIn as any,
        algorithm: 'HS256',
    };

    return jwt.sign(payload, config.jwt.secret, options);
}

export function generateRefreshToken(payload: { sub: string; deviceId: string }): string {
    const options: SignOptions = {
        expiresIn: config.jwt.refreshExpiresIn as any,
        algorithm: 'HS256',
    };

    return jwt.sign(payload, config.jwt.refreshSecret, options);
}

export function verifyAccessToken(token: string): DecodedToken {
    return jwt.verify(token, config.jwt.secret) as DecodedToken;
}

export function verifyRefreshToken(token: string): { sub: string; deviceId: string } & JwtPayload {
    return jwt.verify(token, config.jwt.refreshSecret) as { sub: string; deviceId: string } & JwtPayload;
}

export function decodeToken(token: string): DecodedToken | null {
    const decoded = jwt.decode(token);
    return decoded as DecodedToken | null;
}

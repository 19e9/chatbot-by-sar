import { PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getS3Client } from '../config/s3.js';
import { config } from '../config/env.js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicPath = path.join(__dirname, '../../public'); // Adjust path as needed based on src structure

export interface UploadResult {
    id: string;
    url: string;
    filename: string;
}

export class UploadService {
    /**
     * Upload an image to S3/R2 or Local Storage
     */
    async uploadImage(
        file: Express.Multer.File,
        orgId: string,
        solutionId: string
    ): Promise<UploadResult> {
        const id = crypto.randomUUID();
        const ext = this.getExtension(file.originalname);

        if (config.s3.provider === 'local') {
            // Local Upload Logic
            const relativeDir = `uploads/solutions/${orgId}/${solutionId}`;
            const absoluteDir = path.join(publicPath, relativeDir);

            // Ensure directory exists
            await fs.promises.mkdir(absoluteDir, { recursive: true });

            const filename = `${id}${ext}`;
            const filePath = path.join(absoluteDir, filename);

            await fs.promises.writeFile(filePath, file.buffer);

            // Store as relative path - will be converted to absolute URL at sync time
            const url = `/uploads/solutions/${orgId}/${solutionId}/${filename}`;

            return {
                id,
                url,
                filename: file.originalname,
            };
        } else {
            // S3 Upload Logic
            const s3 = getS3Client();
            const bucket = config.s3.bucket;

            if (!bucket) {
                throw new Error('S3 bucket not configured');
            }

            const key = `solutions/${orgId}/${solutionId}/${id}${ext}`;

            await s3.send(
                new PutObjectCommand({
                    Bucket: bucket,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                    CacheControl: 'public, max-age=31536000', // 1 year
                })
            );

            // Construct URL
            const url = config.s3.endpoint
                ? `${config.s3.endpoint}/${bucket}/${key}`
                : `https://${bucket}.s3.${config.s3.region}.amazonaws.com/${key}`;

            return {
                id,
                url,
                filename: file.originalname,
            };
        }
    }

    /**
     * Upload a generic file to S3/R2 or Local Storage
     */
    async uploadFile(
        file: Express.Multer.File,
        orgId: string,
        solutionId: string
    ): Promise<UploadResult> {
        return this.uploadImage(file, orgId, solutionId);
    }

    /**
     * Delete an image from S3/R2 or Local Storage
     */
    async deleteImage(imageUrl: string): Promise<void> {
        if (config.s3.provider === 'local') {
            // Handle both relative paths (/uploads/...) and absolute URLs (http://localhost:3001/uploads/...)
            try {
                let pathname: string;

                if (imageUrl.startsWith('/')) {
                    // Relative path
                    pathname = imageUrl;
                } else {
                    // Absolute URL - extract pathname
                    const urlObj = new URL(imageUrl);
                    pathname = urlObj.pathname;
                }

                if (pathname.startsWith('/uploads/')) {
                    const relativePath = pathname.substring(1); // uploads/solutions/...
                    const absolutePath = path.join(publicPath, relativePath);
                    await fs.promises.unlink(absolutePath);
                }
            } catch (e) {
                console.error('Error deleting local file:', e);
                // Don't throw, just log
            }
        } else {
            const s3 = getS3Client();
            const bucket = config.s3.bucket;

            if (!bucket) {
                throw new Error('S3 bucket not configured');
            }

            // Extract key from URL
            const key = this.extractKeyFromUrl(imageUrl);

            if (!key) {
                throw new Error('Invalid image URL');
            }

            await s3.send(
                new DeleteObjectCommand({
                    Bucket: bucket,
                    Key: key,
                })
            );
        }
    }

    /**
     * Generate a presigned URL for direct upload (optional)
     * Note: Not supported for Local Storage
     */
    async getPresignedUploadUrl(
        orgId: string,
        solutionId: string,
        filename: string
    ): Promise<{ uploadUrl: string; key: string }> {
        if (config.s3.provider === 'local') {
            throw new Error('Presigned URLs are not supported with local storage');
        }

        const s3 = getS3Client();
        const bucket = config.s3.bucket;

        if (!bucket) {
            throw new Error('S3 bucket not configured');
        }

        const id = crypto.randomUUID();
        const ext = this.getExtension(filename);
        const key = `solutions/${orgId}/${solutionId}/${id}${ext}`;

        const command = new PutObjectCommand({
            Bucket: bucket,
            Key: key,
        });

        const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });

        return { uploadUrl, key };
    }

    /**
     * Get file extension from filename
     */
    private getExtension(filename: string): string {
        const lastDot = filename.lastIndexOf('.');
        return lastDot === -1 ? '' : filename.substring(lastDot).toLowerCase();
    }

    /**
     * Extract S3 key from URL
     */
    private extractKeyFromUrl(url: string): string | null {
        try {
            const urlObj = new URL(url);
            // Handle different URL formats
            // Format 1: https://bucket.s3.region.amazonaws.com/key
            // Format 2: https://endpoint/bucket/key

            const pathname = urlObj.pathname;

            if (pathname.startsWith('/')) {
                // Remove leading slash and bucket name if present
                const parts = pathname.substring(1).split('/');
                if (parts[0] === config.s3.bucket) {
                    return parts.slice(1).join('/');
                }
                return parts.join('/');
            }

            return null;
        } catch {
            return null;
        }
    }
}

export const uploadService = new UploadService();

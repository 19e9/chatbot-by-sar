import { S3Client } from '@aws-sdk/client-s3';
import { config } from './env.js';

let s3Client: S3Client | null = null;

export function getS3Client(): S3Client {
    if (s3Client) return s3Client;

    if (!config.s3.accessKey || !config.s3.secretKey) {
        throw new Error('S3 credentials not configured');
    }

    s3Client = new S3Client({
        region: config.s3.region,
        credentials: {
            accessKeyId: config.s3.accessKey,
            secretAccessKey: config.s3.secretKey,
        },
        ...(config.s3.endpoint && { endpoint: config.s3.endpoint }),
    });

    return s3Client;
}

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import * as path from 'path';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dll', '.js', '.vbs', '.php', '.jsp', '.html', '.svg',
]);

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly maxBytes: number;

  constructor() {
    this.bucket = process.env.S3_BUCKET ?? 'edumanager-private';
    this.maxBytes = Number(process.env.MAX_UPLOAD_SIZE_MB ?? 10) * 1024 * 1024;
    this.s3 = new S3Client({
      region: process.env.S3_REGION ?? 'eu-west-1',
      endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin',
        secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin123',
      },
    });
  }

  validateFile(file: { originalname: string; mimetype: string; size: number; buffer: Buffer }): void {
    if (!file || !file.buffer) {
      throw new BadRequestException('File is required');
    }
    if (file.size > this.maxBytes) {
      throw new BadRequestException(`File exceeds maximum size of ${this.maxBytes / (1024 * 1024)} MB`);
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      throw new BadRequestException('Executable or unsafe file type is blocked');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported MIME type: ${file.mimetype}`);
    }
    // Check magic bytes for common executable headers (MZ / ELF / shebang)
    if (file.buffer.length >= 2) {
      const hex2 = file.buffer.subarray(0, 2).toString('hex');
      if (hex2 === '4d5a' || hex2 === '2321') {
        throw new BadRequestException('Executable payload detected');
      }
    }
  }

  async uploadPrivate(
    folder: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<{ key: string; mimeType: string; sizeBytes: number; originalName: string }> {
    this.validateFile(file);
    const ext = path.extname(file.originalname).toLowerCase();
    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const key = `${safeFolder}/${randomUUID()}${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'private',
      }),
    );

    this.logger.log(`Stored private object ${key}`);
    return {
      key,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      originalName: path.basename(file.originalname),
    };
  }

  async getSignedDownloadUrl(key: string, expiresInSeconds = 300): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return getSignedUrl(this.s3, command, { expiresIn: expiresInSeconds });
  }
}

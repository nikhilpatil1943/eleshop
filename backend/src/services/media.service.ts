import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { MediaAssetRecord, UserRole } from '../../../shared/types/index.js';
import { env, isCloudinaryConfigured } from '../config/env.js';
import { storeRepo } from '../repositories/store.repository.js';
import { generateId } from '../utils/crypto.js';
import { AppError } from './errors.js';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict ceiling

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

/**
 * Resolves the local uploads directory safely inside the project root (or /tmp on Vercel
 * serverless read-only filesystems). Local uploads are kept out of Git via .gitignore.
 */
export function getLocalUploadsDir(): string {
  const baseRoot = env.isVercel
    ? path.resolve('/tmp', 'sarwadnya-uploads', env.businessConfigId)
    : path.resolve(process.cwd(), '.uploads', env.businessConfigId);
  if (!fs.existsSync(baseRoot)) {
    fs.mkdirSync(baseRoot, { recursive: true });
  }
  return baseRoot;
}

/**
 * Validates binary magic headers so attackers cannot upload HTML/JS disguised as images.
 * For SVG, rejects <script>, foreignObject, and inline event handlers (onload=, onerror=).
 */
function validateImageBinary(buffer: Buffer, mimeType: string): void {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, 'INVALID_FILE_SIZE', 'Image must be between 1 byte and 5 MB.');
  }

  if (mimeType === 'image/jpeg') {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      throw new AppError(400, 'INVALID_IMAGE_HEADER', 'File content does not match JPEG signature.');
    }
    return;
  }

  if (mimeType === 'image/png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngSig)) {
      throw new AppError(400, 'INVALID_IMAGE_HEADER', 'File content does not match PNG signature.');
    }
    return;
  }

  if (mimeType === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (buffer.length < 12 || riff !== 'RIFF' || webp !== 'WEBP') {
      throw new AppError(400, 'INVALID_IMAGE_HEADER', 'File content does not match WebP signature.');
    }
    return;
  }

  if (mimeType === 'image/svg+xml') {
    const text = buffer.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) {
      throw new AppError(400, 'INVALID_SVG', 'Uploaded SVG is missing root <svg> element.');
    }
    if (/<script\b|javascript:|on[a-z]+\s*=|<foreignObject\b/i.test(text)) {
      throw new AppError(
        400,
        'UNSAFE_SVG_CONTENT',
        'SVG files containing scripts, event handlers, or foreignObject elements are blocked.'
      );
    }
    return;
  }

  throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG, WebP, and safe SVG files are permitted.');
}

/**
 * Storage Adapter interface so Local Filesystem and Cloudinary can be swapped cleanly.
 */
interface MediaStorageAdapter {
  provider: 'local' | 'cloudinary';
  store(
    buffer: Buffer,
    params: { id: string; safeFilename: string; mimeType: string }
  ): Promise<{ url: string; filename: string }>;
  remove(filename: string): Promise<void>;
}

const localFilesystemAdapter: MediaStorageAdapter = {
  provider: 'local',
  async store(buffer, { safeFilename }) {
    const uploadsDir = getLocalUploadsDir();
    const targetPath = path.resolve(uploadsDir, safeFilename);
    // Strict directory confinement check
    if (!targetPath.startsWith(uploadsDir + path.sep)) {
      throw new AppError(400, 'INVALID_PATH', 'Blocked invalid upload path.');
    }
    fs.writeFileSync(targetPath, buffer);
    return {
      url: `/api/v1/media/file/${encodeURIComponent(safeFilename)}`,
      filename: safeFilename,
    };
  },
  async remove(filename) {
    const uploadsDir = getLocalUploadsDir();
    const targetPath = path.resolve(uploadsDir, path.basename(filename));
    if (targetPath.startsWith(uploadsDir + path.sep) && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  },
};

const cloudinaryAdapter: MediaStorageAdapter = {
  provider: 'cloudinary',
  async store(buffer, { id, mimeType }) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `sarwadnya/${env.businessConfigId}`;
    const publicId = id;
    const toSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${env.cloudinaryApiSecret}`;
    const signature = crypto.createHash('sha1').update(toSign).digest('hex');

    const form = new FormData();
    form.append('file', `data:${mimeType};base64,${buffer.toString('base64')}`);
    form.append('api_key', env.cloudinaryApiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/image/upload`;
    const res = await fetch(endpoint, { method: 'POST', body: form });
    const data = (await res.json()) as { secure_url?: string; public_id?: string; error?: { message: string } };
    if (!res.ok || !data.secure_url) {
      throw new AppError(
        502,
        'CLOUDINARY_UPLOAD_FAILED',
        data.error?.message || 'Cloudinary upload failed.'
      );
    }
    return { url: data.secure_url, filename: data.public_id || id };
  },
  async remove() {
    // Metadata deletion handled in repository; remote asset cleanup can be triggered via Cloudinary Admin API
  },
};

function getActiveStorageAdapter(): MediaStorageAdapter {
  return isCloudinaryConfigured() ? cloudinaryAdapter : localFilesystemAdapter;
}

export const mediaService = {
  async uploadImage(
    input: {
      filename: string;
      mimeType: string;
      dataBase64: string;
      alt?: string;
      caption?: string;
    },
    actor: { id: string; name: string; role: UserRole }
  ): Promise<MediaAssetRecord> {
    const ext = ALLOWED_MIME_TO_EXT[input.mimeType];
    if (!ext) {
      throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Supported image formats: JPG, PNG, WebP, SVG.');
    }

    // Strip optional data URL prefix if client sent one
    const cleanBase64 = input.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    validateImageBinary(buffer, input.mimeType);

    const id = generateId('med');
    const safeStem = path
      .basename(input.filename, path.extname(input.filename))
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .slice(0, 40) || 'image';
    const safeFilename = `${id}-${safeStem}${ext}`;

    const adapter = getActiveStorageAdapter();
    const stored = await adapter.store(buffer, { id, safeFilename, mimeType: input.mimeType });
    const now = new Date().toISOString();

    const record: MediaAssetRecord = {
      id,
      provider: adapter.provider,
      filename: stored.filename,
      originalName: input.filename,
      mimeType: input.mimeType,
      sizeBytes: buffer.length,
      url: stored.url,
      alt: (input.alt || safeStem).trim(),
      caption: input.caption?.trim(),
      uploadedBy: actor.name,
      createdAt: now,
    };

    await storeRepo.mutate((state) => {
      state.mediaAssets.unshift(record);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'MEDIA_UPLOADED',
        entityType: 'MediaAsset',
        entityId: record.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { provider: record.provider, filename: record.filename, sizeBytes: record.sizeBytes },
        createdAt: now,
      });
    });

    return record;
  },

  async listAssets(): Promise<MediaAssetRecord[]> {
    return storeRepo.read((s) => s.mediaAssets);
  },

  async deleteAsset(assetId: string, actor: { id: string; name: string; role: UserRole }) {
    const removed = await storeRepo.mutate((state) => {
      const idx = state.mediaAssets.findIndex((m) => m.id === assetId);
      if (idx === -1) throw new AppError(404, 'MEDIA_NOT_FOUND', 'Media asset not found.');
      const [item] = state.mediaAssets.splice(idx, 1);
      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'MEDIA_DELETED',
        entityType: 'MediaAsset',
        entityId: item.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { filename: item.filename, provider: item.provider },
        createdAt: new Date().toISOString(),
      });
      return item;
    });

    if (removed.provider === 'local') {
      await localFilesystemAdapter.remove(removed.filename);
    }
    return { deleted: true, id: assetId };
  },

  /**
   * Resolves a local uploaded image safely for streaming via Express.
   * Rejects any filename containing path separators or traversal characters.
   */
  resolveLocalFileForServing(filename: string): { filePath: string; mimeType: string } {
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      throw new AppError(400, 'INVALID_FILENAME', 'Invalid media filename.');
    }
    const uploadsDir = getLocalUploadsDir();
    const targetPath = path.resolve(uploadsDir, filename);
    if (!targetPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(targetPath)) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Uploaded media file not found.');
    }
    const ext = path.extname(filename).toLowerCase();
    const mimeType =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.png'
        ? 'image/png'
        : ext === '.webp'
        ? 'image/webp'
        : ext === '.svg'
        ? 'image/svg+xml'
        : 'application/octet-stream';
    return { filePath: targetPath, mimeType };
  },
};

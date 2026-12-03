import { createHash } from 'node:crypto';
import { ApiError } from '../shared/errors/ApiError.js';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function detectImageMime(buffer) {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return 'image/png';
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
}

// Strip APP1 (EXIF/XMP) and COM segments from JPEG buffers so GPS/device metadata is never stored.
export function stripExifMetadata(buffer, mime) {
  if (mime !== 'image/jpeg') return buffer;
  const chunks = [buffer.subarray(0, 2)];
  let offset = 2;
  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(buffer.subarray(offset));
      return Buffer.concat(chunks);
    }
    if (marker >= 0xd0 && marker <= 0xd8) {
      chunks.push(buffer.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    const segLen = buffer.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buffer.length) break;
    // Drop APP1 (0xE1 EXIF/XMP) and APP2..APP15/COM (0xFE) except APP0 (0xE0 JFIF)
    const isUnsafeMetadata = marker === 0xe1 || marker === 0xfe || (marker >= 0xe2 && marker <= 0xef);
    if (!isUnsafeMetadata) {
      chunks.push(buffer.subarray(offset, offset + 2 + segLen));
    }
    offset += 2 + segLen;
  }
  return chunks.length > 1 ? Buffer.concat(chunks) : buffer;
}

export function validateAndSanitizeImage(base64OrDataUrl) {
  if (typeof base64OrDataUrl !== 'string' || !base64OrDataUrl.trim()) {
    throw new ApiError(400, 'INVALID_IMAGE', 'Image payload is required');
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(base64OrDataUrl.trim());
  const rawBase64 = match ? match[2] : base64OrDataUrl.trim();
  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    throw new ApiError(400, 'IMAGE_TOO_LARGE', 'Image must be a valid JPEG, PNG, or WebP under 2MB');
  }
  const detectedMime = detectImageMime(buffer);
  if (!detectedMime) {
    throw new ApiError(400, 'UNSUPPORTED_IMAGE', 'Only JPEG, PNG, and WebP images are supported');
  }
  const cleanBuffer = stripExifMetadata(buffer, detectedMime);
  return { buffer: cleanBuffer, mime: detectedMime };
}

export function parseCloudinaryUrl(cloudinaryUrl = process.env.CLOUDINARY_URL) {
  if (!cloudinaryUrl) return null;
  try {
    const parsed = new URL(cloudinaryUrl);
    if (parsed.protocol !== 'cloudinary:' || !parsed.username || !parsed.password || !parsed.hostname) return null;
    return {
      cloudName: parsed.hostname,
      apiKey: decodeURIComponent(parsed.username),
      apiSecret: decodeURIComponent(parsed.password),
    };
  } catch {
    return null;
  }
}

export async function uploadProfilePhoto(base64OrDataUrl, { cloudinaryUrl = process.env.CLOUDINARY_URL, folder = 'teamup/avatars' } = {}) {
  const { buffer, mime } = validateAndSanitizeImage(base64OrDataUrl);
  const dataUri = `data:${mime};base64,${buffer.toString('base64')}`;
  const config = parseCloudinaryUrl(cloudinaryUrl);
  if (!config) {
    return { url: dataUri, provider: 'inline' };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signatureBase = `folder=${folder}&timestamp=${timestamp}${config.apiSecret}`;
  const signature = createHash('sha1').update(signatureBase).digest('hex');

  const form = new FormData();
  form.append('file', dataUri);
  form.append('folder', folder);
  form.append('timestamp', String(timestamp));
  form.append('api_key', config.apiKey);
  form.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.secure_url) {
    throw new ApiError(502, 'UPLOAD_FAILED', 'Could not upload profile photo');
  }
  return { url: payload.secure_url, provider: 'cloudinary' };
}

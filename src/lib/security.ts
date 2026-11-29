import crypto from 'node:crypto';

const ARGON2_MEMORY_KIB = 65536; // 64 MiB
const ARGON2_PASSES = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LEN = 32;

/**
 * Hashes a password with Argon2id (Node.js native OpenSSL/libcrypto).
 * Stored in standard PHC string format: $argon2id$v=19$m=65536,t=3,p=1$<salt_b64>$<hash_b64>
 */
export function hashPasswordArgon2id(password: string): string {
  const nonce = crypto.randomBytes(16);
  const tag = crypto.argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism: ARGON2_PARALLELISM,
    memory: ARGON2_MEMORY_KIB,
    passes: ARGON2_PASSES,
    tagLength: ARGON2_TAG_LEN,
  });
  return `$argon2id$v=19$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${nonce.toString(
    'base64'
  )}$${tag.toString('base64')}`;
}

/**
 * Verifies a plaintext password against a stored Argon2id PHC hash in constant time.
 */
export function verifyPasswordHash(
  password: string,
  storedHash: string
): boolean {
  if (!storedHash.startsWith('$argon2id$')) {
    return false;
  }
  const parts = storedHash.split('$');
  // ['', 'argon2id', 'v=19', 'm=...,t=...,p=...', saltB64, hashB64]
  if (parts.length !== 6) return false;

  const paramsPart = parts[3];
  const saltB64 = parts[4];
  const hashB64 = parts[5];

  const paramMap = new Map<string, number>();
  for (const pair of paramsPart.split(',')) {
    const [k, v] = pair.split('=');
    const num = Number.parseInt(v ?? '', 10);
    if (k && !Number.isNaN(num)) paramMap.set(k, num);
  }

  const memory = paramMap.get('m') ?? ARGON2_MEMORY_KIB;
  const passes = paramMap.get('t') ?? ARGON2_PASSES;
  const parallelism = paramMap.get('p') ?? ARGON2_PARALLELISM;

  try {
    const nonce = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    if (nonce.length < 8 || expected.length < 16) return false;

    const derived = crypto.argon2Sync('argon2id', {
      message: password,
      nonce,
      parallelism,
      memory,
      passes,
      tagLength: expected.length,
    });

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function validateStrongPassword(password: string): string | null {
  if (password.length < 12) {
    return 'كلمة المرور لازم تكون 12 حرفاً على الأقل';
  }
  if (!/[a-z]/.test(password)) {
    return 'كلمة المرور لازم تحتوي على حرف صغير (a-z)';
  }
  if (!/[A-Z]/.test(password)) {
    return 'كلمة المرور لازم تحتوي على حرف كبير (A-Z)';
  }
  if (!/[0-9]/.test(password)) {
    return 'كلمة المرور لازم تحتوي على رقم واحد على الأقل';
  }
  if (!/[^a-zA-Z0-9]/.test(password)) {
    return 'كلمة المرور لازم تحتوي على رمز خاص (مثل ! @ # $)';
  }
  return null;
}

export function normalizeAlgerianPhone(raw: string): string {
  return raw.trim().replace(/[\s\-().]/g, '');
}

export function isValidAlgerianPhone(raw: string): boolean {
  const normalized = normalizeAlgerianPhone(raw);
  return /^0[567]\d{8}$/.test(normalized);
}

/**
 * Extracts client IP safely, preferring Cloudflare / reverse-proxy headers.
 */
export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

/**
 * Verifies image file magic bytes so spoofed Content-Type headers cannot upload non-images.
 */
export function detectImageExtensionFromMagicBytes(
  buffer: Buffer
): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

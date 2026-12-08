// Professional Cloudinary Upload Utility
// Architecture: Browser → sign(backend) → upload(Cloudinary directly) → save URL(Supabase)
// NO localStorage for files. NO base64. NO unsigned preset issues.
import { tokenStore } from '../lib/tokenStore';

const SIGN_API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const IS_DEV   = process.env.REACT_APP_DEV_MODE === 'true';

const CLOUD = 'dcantqizj';

// Every failure carries a `code`, so the screen can say what really happened ("too many uploads, wait", "session expired",
// "file too large", "connection dropped") instead of one vague "check your connection" for everything.
const fail = (code, message) => Object.assign(new Error(message), { code });

/** The translation key that explains an upload failure to the person who caused it. */
export function uploadErrorKey(err) {
  switch (err && err.code) {
    case 'rate_limited': return 'cdp.upload_err_rate';
    case 'auth': return 'cdp.upload_err_auth';
    case 'too_large': return 'cdp.upload_err_size';
    case 'network': case 'timeout': return 'cdp.upload_err_network';
    default: return 'cdp.upload_failed_desc';
  }
}

// ─── Signature pre-fetch cache ────────────────────────────────────────────────
// Fetched before user selects a file so upload starts with ZERO waiting
const _sigCache = {};

export async function preloadVideoSignature(folder = 'famamennou/videos') {
  try {
    const res = await fetch(`${SIGN_API}/uploads/sign-direct`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ resource_type: 'video', folder }),
    });
    if (res.ok) _sigCache[folder] = { data: await res.json(), at: Date.now() };
  } catch {}
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────────────────────

/** Pre-warm: call this when user is about to upload (e.g. modal opens) */
export function warmVideoUpload(folder = 'famamennou/videos') {
  preloadVideoSignature(folder);
}

/** Upload an MP4 video file */
export function uploadVideo(file, folder = 'famamennou/videos', onProgress = null) {
  if (IS_DEV) return localUpload(file, 'videos', onProgress);
  return signedUpload(file, 'video', folder, onProgress);
}

/** Upload an image file */
export function uploadImage(file, folder = 'famamennou/images', onProgress = null) {
  if (IS_DEV) return localUpload(file, 'images', onProgress);
  return signedUpload(file, 'image', folder, onProgress);
}

/** Upload a PDF or document */
export function uploadDocument(file, folder = 'famamennou/docs', onProgress = null) {
  if (IS_DEV) return localUpload(file, 'docs', onProgress);
  return signedUpload(file, 'raw', folder, onProgress);
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL — Local upload (dev only)
// ─────────────────────────────────────────────────────────────────────────────

async function localUpload(file, folder, onProgress) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (onProgress) {
      xhr.upload.addEventListener('progress', e => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      });
    }
    xhr.addEventListener('load', () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (data.error) return reject(new Error(data.error));
        resolve({ secure_url: data.secure_url, public_id: data.public_id });
      } catch { reject(new Error('Invalid response')); }
    });
    xhr.addEventListener('error', () => reject(new Error('Upload failed')));
    xhr.open('POST', `${SIGN_API}/uploads/local`);
    // /uploads/local is requireAuth-protected — unlike fetch(), XHR isn't
    // covered by the global fetch interceptor (lib/fetchInterceptor.js), so
    // this needs the token attached by hand or every dev-mode upload 401s.
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL — Signed upload flow
// ─────────────────────────────────────────────────────────────────────────────

async function signedUpload(file, resourceType, folder, onProgress) {
  // Step 1: Use pre-fetched signature if available (zero wait), else fetch now
  const SIG_TTL = 4 * 60 * 1000; // Cloudinary signatures valid for 5 min, use at 4
  let sign;
  const cached = _sigCache[folder];
  if (cached && Date.now() - cached.at < SIG_TTL) {
    sign = cached.data;
    delete _sigCache[folder]; // consume it. (A replacement used to be fetched here "for next time": every upload then cost
                              // two signature requests from a budget of 30 per 15 minutes, and most were never used.)
  } else {
    const signRes = await fetch(`${SIGN_API}/uploads/sign-direct`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ resource_type: resourceType, folder }),
    });
    if (!signRes.ok) {
      const err = await signRes.json().catch(() => ({}));
      const code = signRes.status === 429 ? 'rate_limited' : (signRes.status === 401 || signRes.status === 403) ? 'auth' : 'sign';
      throw fail(code, err.error || 'Impossible d\'obtenir la signature Cloudinary');
    }
    sign = await signRes.json();
  }

  // Step 2: Upload directly to Cloudinary — skip analysis to return faster
  const formData = new FormData();
  formData.append('file',      file);
  formData.append('api_key',   sign.api_key);
  formData.append('timestamp', sign.timestamp);
  formData.append('signature', sign.signature);
  formData.append('folder',    sign.folder);
  // Skip analysis that adds latency — image-only params skipped for video
  if (resourceType !== 'video') {
    formData.append('quality_analysis', 'false');
    formData.append('colors',           'false');
    formData.append('phash',            'false');
    formData.append('faces',            'false');
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUD}/${resourceType}/upload`;
  const result    = await xhrWithProgress(uploadUrl, formData, onProgress);

  if (result.error) {
    const message = result.error.message || 'Upload Cloudinary échoué';
    throw fail(/too large|file size|maximum|exceeds/i.test(message) ? 'too_large' : 'cloudinary', message);
  }

  return {
    secure_url: result.secure_url,
    public_id:  result.public_id,
    duration:   result.duration   || null,
    width:      result.width      || null,
    height:     result.height     || null,
    format:     result.format     || null,
    bytes:      result.bytes      || null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// XHR with progress tracking
// ─────────────────────────────────────────────────────────────────────────────

function xhrWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    // Progress tracking (0 → 100)
    if (onProgress) {
      xhr.upload.addEventListener('progress', e => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      });
    }

    xhr.addEventListener('load', () => {
      try {
        const data = JSON.parse(xhr.responseText);
        resolve(data);
      } catch {
        reject(fail(xhr.status === 413 ? 'too_large' : 'cloudinary', 'Réponse invalide de Cloudinary'));
      }
    });

    xhr.addEventListener('error',   () => reject(fail('network', 'Erreur réseau pendant l\'upload')));
    xhr.addEventListener('abort',   () => reject(fail('abort', 'Upload annulé')));
    xhr.addEventListener('timeout', () => reject(fail('timeout', 'Upload expiré')));

    xhr.timeout = 30 * 60 * 1000; // 30 minutes (for large videos)
    xhr.open('POST', url);
    xhr.send(formData);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation helpers
// ─────────────────────────────────────────────────────────────────────────────

export function validateVideoFile(file) {
  const ALLOWED = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
  const MAX_MB  = 500;

  if (!ALLOWED.includes(file.type)) {
    throw new Error(`Format non supporté. Utilisez MP4, WebM ou MOV.`);
  }
  if (file.size > MAX_MB * 1024 * 1024) {
    throw new Error(`Vidéo trop grande. Maximum ${MAX_MB}MB.`);
  }
  return true;
}

export function validateImageFile(file) {
  const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const MAX_MB  = 10;

  if (!ALLOWED.includes(file.type)) {
    throw new Error(`Format non supporté. Utilisez JPG, PNG ou WebP.`);
  }
  if (file.size > MAX_MB * 1024 * 1024) {
    throw new Error(`Image trop grande. Maximum ${MAX_MB}MB.`);
  }
  return true;
}

export function formatFileSize(bytes) {
  if (bytes < 1024)             return `${bytes} B`;
  if (bytes < 1024 * 1024)      return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

// Legacy compat — used by older components
export async function uploadFile({ file, upload_type, onProgress }) {
  if (upload_type === 'course_video') return uploadVideo(file, 'famamennou/videos', onProgress);
  if (upload_type === 'course_thumb') return uploadImage(file, 'famamennou/thumbnails', onProgress);
  if (upload_type === 'profile')      return uploadImage(file, 'famamennou/profiles', onProgress);
  return uploadImage(file, `famamennou/${upload_type}`, onProgress);
}

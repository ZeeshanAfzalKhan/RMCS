// Unambiguous alphabet: no 0, O, 1, I
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * ALPHABET.length);
    code += ALPHABET[idx];
  }
  return code;
}

/**
 * Escape HTML special characters to prevent XSS.
 */
export function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate and sanitize a player name.
 * Returns { ok: true, name } or { ok: false, message }
 */
export function validateName(raw) {
  if (typeof raw !== 'string') return { ok: false, message: 'Name must be a string.' };
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 16) {
    return { ok: false, message: 'Name must be 1-16 characters.' };
  }
  return { ok: true, name: escapeHtml(trimmed) };
}

/**
 * Validate a room code: exactly 4 uppercase letters/digits (from our alphabet).
 */
export function validateRoomCode(raw) {
  if (typeof raw !== 'string') return false;
  return /^[A-HJ-NP-Z2-9]{4}$/.test(raw.toUpperCase());
}

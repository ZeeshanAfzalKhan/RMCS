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
 * Validate and normalize a player name.
 * Names are stored as plain text — the React client escapes on render, so
 * HTML-escaping here would double-escape (e.g. "A&B" shown as "A&amp;B").
 * Control characters are stripped so names can't break layout or logs.
 * Returns { ok: true, name } or { ok: false, message }
 */
export function validateName(raw) {
  if (typeof raw !== 'string') return { ok: false, message: 'Name must be a string.' };
  // eslint-disable-next-line no-control-regex
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (trimmed.length < 1 || trimmed.length > 16) {
    return { ok: false, message: 'Name must be 1-16 characters.' };
  }
  return { ok: true, name: trimmed };
}

/**
 * Validate a room code: exactly 4 uppercase letters/digits (from our alphabet).
 */
export function validateRoomCode(raw) {
  if (typeof raw !== 'string') return false;
  return /^[A-HJ-NP-Z2-9]{4}$/.test(raw.toUpperCase());
}

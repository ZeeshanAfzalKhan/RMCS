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

/** Longest chat message (the client's input has the same limit). */
export const CHAT_MAX_LENGTH = 200;

/**
 * Clean a chat message: one line of plain text (React escapes on render).
 * Control characters and text-direction overrides go, so a message can't
 * scramble the ones around it. Returns { ok: true, text } or { ok: false, message }.
 */
export function validateChatText(raw) {
  if (typeof raw !== 'string') return { ok: false, message: 'Message must be text.' };
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/\s+/g, ' ').replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '').trim();
  // Something must be visible: letters, digits, punctuation or symbols (emoji).
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text)) return { ok: false, message: 'Write a message first.' };
  if (text.length > CHAT_MAX_LENGTH) {
    return { ok: false, message: `Messages can be up to ${CHAT_MAX_LENGTH} characters.` };
  }
  return { ok: true, text };
}

/**
 * Validate a room code: exactly 4 uppercase letters/digits (from our alphabet).
 */
export function validateRoomCode(raw) {
  if (typeof raw !== 'string') return false;
  return /^[A-HJ-NP-Z2-9]{4}$/.test(raw.toUpperCase());
}

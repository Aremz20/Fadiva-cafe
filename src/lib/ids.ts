import { randomBytes, randomInt } from 'node:crypto';

/** Crockford-style alphabet: no 0/O, 1/I/L or U, so codes survive being read aloud. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export function randomCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** 256-bit URL-safe token: the only thing that opens a guest order page. */
export function newAccessToken(): string {
  return randomBytes(32).toString('base64url');
}

export const ACCESS_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

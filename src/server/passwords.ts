import 'server-only';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const ROUNDS = 12;
/** A real hash of a random string: compared when the account doesn't exist, so timing gives nothing away. */
const DECOY_HASH = '$2a$12$Cf2jsGiMKAW3jb54eylau.aqi3WsiixAZSurTiXqPuHgnlFHIMVky';

const TOO_COMMON = /^(password|fadiva|changeme|qwerty|letmein|admin|welcome|12345678)/i;

export const newPasswordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(72, 'Use at most 72 characters') // bcrypt ignores anything past 72 bytes
  .refine((v) => !TOO_COMMON.test(v), 'That password is too easy to guess');

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, ROUNDS);
}

export async function checkPassword(password: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(password, hash ?? DECOY_HASH);
  return hash != null && ok;
}

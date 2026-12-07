import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const scryptN = 2 ** 17;
const scryptR = 8;
const scryptP = 1;
const keyLength = 32;
const saltBytes = 16;
const maxMemory = 256 * 1024 * 1024;

export async function hashPassword(password: string) {
  const salt = randomBytes(saltBytes);
  const derived = await deriveKey(password, salt);
  return {
    passwordHash: derived.toString("base64url"),
    passwordSalt: salt.toString("base64url"),
  };
}

export async function verifyPassword(password: string, passwordSalt: string, passwordHash: string) {
  const salt = Buffer.from(passwordSalt, "base64url");
  const expected = Buffer.from(passwordHash, "base64url");
  const derived = await deriveKey(password, salt);
  if (derived.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(derived, expected);
}

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N: scryptN, r: scryptR, p: scryptP, maxmem: maxMemory },
      (error, derived) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derived);
      },
    );
  });
}

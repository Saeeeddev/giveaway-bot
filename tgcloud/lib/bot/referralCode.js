// 6-char base64url referral codes (schema users.referralCode).

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function newReferralCode(randomBytes = defaultBytes) {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += ALPHABET[bytes[i] % 64];
  }
  return out;
}

function defaultBytes(n) {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('crypto.getRandomValues is required');
  }
  return cryptoObj.getRandomValues(new Uint8Array(n));
}

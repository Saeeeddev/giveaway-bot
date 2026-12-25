const CODE_KEYS = Object.freeze({
  NOT_ELIGIBLE: 'errors.notEligible',
  ALREADY_JOINED: 'errors.alreadyJoined',
  GIVEAWAY_ENDED: 'errors.finished',
  CAPTCHA_LOCKED: 'errors.captchaLocked',
  DUPLICATE_ENTRY: 'errors.duplicateEntry',
  UNAUTHORIZED: 'errors.unauthorized',
  NOT_FOUND: 'errors.notFound',
});

export function errorCode(err) {
  if (!err || typeof err !== 'object') return null;
  const params = err.parameters;
  if (params && typeof params.code === 'string') return params.code;
  if (typeof err.code === 'string') return err.code;
  return null;
}

export function isUnauthorized(err) {
  if (!err || typeof err !== 'object') return false;
  if (err.type && err.type !== 'ENDPOINT_ERROR') return true;
  const code = errorCode(err);
  return code === 'UNAUTHORIZED' || err.status === 401;
}

export function toastKey(err) {
  if (isUnauthorized(err)) return 'errors.unauthorized';
  const code = errorCode(err);
  return CODE_KEYS[code] || 'errors.generic';
}

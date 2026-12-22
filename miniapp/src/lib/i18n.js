import messages from '../messages.json' with { type: 'json' };

const RTL = new Set(['fa']);

export function resolveLang(lang) {
  if (lang === 'fa' || lang === 'ru' || lang === 'en') return lang;
  return 'en';
}

export function dir(lang) {
  return RTL.has(resolveLang(lang)) ? 'rtl' : 'ltr';
}

export function t(lang, key, params = {}) {
  const resolved = resolveLang(lang);
  const catalog = messages[resolved] || messages.en;
  let template = catalog[key];
  if (typeof template !== 'string') template = (messages.en && messages.en[key]) || key;
  return template.replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : `{${name}}`,
  );
}

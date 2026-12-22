export function serverlessCall(name, input = {}) {
  const webApp = typeof window !== 'undefined' && window.Telegram && window.Telegram.WebApp;
  if (!webApp || !webApp.Serverless || typeof webApp.Serverless.call !== 'function') {
    return Promise.reject({ type: 'UNAUTHORIZED', code: 'UNAUTHORIZED' });
  }
  return new Promise((resolve, reject) => {
    webApp.Serverless.call(name, input, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

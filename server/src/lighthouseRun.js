import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { mapLighthouse } from './mapLighthouse.js';

const TIMEOUT_MS = 70000;

export async function runLighthouse(url) {
  const inContainer = process.env.CHROME_NO_SANDBOX === '1'
    || process.env.RAILWAY_ENVIRONMENT
    || process.env.PLAYWRIGHT_BROWSERS_PATH;
  const chromeFlags = ['--headless=new', '--disable-dev-shm-usage'];
  if (inContainer) {
    chromeFlags.push('--no-sandbox', '--disable-setuid-sandbox');
  }

  const chrome = await launch({
    chromePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    chromeFlags,
  });

  const pending = lighthouse(url, {
    port: chrome.port,
    logLevel: 'error',
    output: 'json',
  }, {
    extends: 'lighthouse:default',
    settings: { onlyCategories: ['accessibility'] },
  });
  pending.catch(() => {});
  const timeout = rejectAfter(TIMEOUT_MS, 'Lighthouse took too long.');

  try {
    const result = await Promise.race([pending, timeout.promise]);
    if (!result?.lhr) throw new Error('Lighthouse did not return a report.');
    return mapLighthouse(result.lhr, result.lhr.finalUrl || url);
  } finally {
    timeout.cancel();
    await chrome.kill();
  }
}

function rejectAfter(ms, message) {
  let timer;
  const promise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  promise.catch(() => {});
  return { promise, cancel: () => clearTimeout(timer) };
}

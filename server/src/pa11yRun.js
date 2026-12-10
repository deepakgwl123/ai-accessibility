import fs from 'node:fs';
import pa11y from 'pa11y';
import { mapPa11yIssues } from './mapPa11y.js';

const TIMEOUT_MS = 60000;

export async function runPa11y(url) {
  const pending = pa11y(url, {
    standard: 'WCAG2AA',
    runners: ['htmlcs'],
    includeWarnings: true,
    // Notices are manual review prompts, not detected failures.
    includeNotices: false,
    timeout: 50000,
    wait: 500,
    viewport: { width: 1280, height: 720 },
    chromeLaunchConfig: chromeLaunchConfig(),
  });
  pending.catch(() => {});
  const timeout = rejectAfter(TIMEOUT_MS, 'Pa11y took too long.');

  try {
    const result = await Promise.race([pending, timeout.promise]);
    return {
      issues: mapPa11yIssues(result?.issues, result?.pageUrl || url),
    };
  } finally {
    timeout.cancel();
  }
}

function chromeLaunchConfig() {
  const inContainer = process.env.CHROME_NO_SANDBOX === '1'
    || process.env.RAILWAY_ENVIRONMENT
    || fs.existsSync('/.dockerenv');
  const args = ['--disable-dev-shm-usage'];
  if (inContainer) {
    args.push('--no-sandbox', '--disable-setuid-sandbox');
  }

  const config = {
    headless: true,
    args,
  };

  // Railway/Docker: use Playwright Chromium path from entrypoint (not Google Chrome channel).
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    config.executablePath = process.env.CHROME_PATH;
    return config;
  }

  // Local desktop: prefer installed Google Chrome when available.
  if (!inContainer) {
    config.channel = 'chrome';
  }

  return config;
}

function rejectAfter(ms, message) {
  let timer;
  const promise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  promise.catch(() => {});
  return { promise, cancel: () => clearTimeout(timer) };
}

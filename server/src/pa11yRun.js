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
    chromeLaunchConfig: {
      channel: 'chrome',
      headless: true,
      args: ['--disable-dev-shm-usage'],
    },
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

function rejectAfter(ms, message) {
  let timer;
  const promise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  promise.catch(() => {});
  return { promise, cancel: () => clearTimeout(timer) };
}

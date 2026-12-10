import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { runKeyboardChecks } from './keyboardChecks.js';
import { runLighthouse } from './lighthouseRun.js';
import { mapAxeViolations } from './mapAxe.js';
import { mergeIssues } from './merge.js';
import { inspectPage, mapPageFindings } from './pageChecks.js';
import { runPa11y } from './pa11yRun.js';
import { axePassRate } from './passRate.js';
import { collectThirdPartyInventory, tagThirdPartyIssues } from './tagThirdParty.js';
import { assertPublicHttpUrl } from './validateUrl.js';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const SCAN_TIMEOUT_MS = 150000;

export async function auditPage(targetUrl) {
  const browser = await launchBrowser();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    browser.close().catch(() => {});
  }, SCAN_TIMEOUT_MS);

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });

    // Only guard main-frame navigations. Aborting Shopify/app iframes (shop.app, web-pixels)
    // mid-load can cancel the whole page with a misleading "cannot be scanned" error.
    await context.route('**/*', async (route) => {
      try {
        const request = route.request();
        if (request.resourceType() === 'document' && isMainFrameRequest(request)) {
          const requestUrl = request.url();
          if (requestUrl.startsWith('http://') || requestUrl.startsWith('https://')) {
            await assertPublicHttpUrl(requestUrl);
          }
        }
        await route.continue();
      } catch {
        await route.abort('blockedbyclient').catch(() => {});
      }
    });

    const page = await context.newPage();
    await gotoWithRetry(page, targetUrl);
    // Analytics often keep the network from ever going fully idle. Wait briefly, then audit the loaded page.
    await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});

    const finalUrl = page.url();
    await assertPublicHttpUrl(finalUrl);
    const title = (await page.title()).replace(/\s+/g, ' ').trim().slice(0, 300);
    const sideEngines = Promise.allSettled([
      runLighthouse(finalUrl),
      runPa11y(finalUrl),
    ]);
    const thirdPartyInventory = await collectThirdPartyInventory(page);
    const axeRaw = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const pageCheck = await runPageChecks(page, finalUrl);
    const keyboardCheck = await runKeyboardProbe(page, finalUrl);
    const checked = await sideEngines;
    if (timedOut) throw new Error('The scan took too long and was stopped.');

    const [lightResult, pa11yResult] = checked;
    if (lightResult.status === 'rejected') console.error(`[lighthouse] ${engineStatus(lightResult).error}`);
    if (pa11yResult.status === 'rejected') console.error(`[pa11y] ${engineStatus(pa11yResult).error}`);

    const axeIssues = mapAxeViolations(axeRaw.violations, finalUrl);
    const light = lightResult.status === 'fulfilled' ? lightResult.value : { score: null, issues: [] };
    const pa11yIssues = pa11yResult.status === 'fulfilled' ? pa11yResult.value.issues : [];
    const merged = mergeIssues([axeIssues, pageCheck.issues, keyboardCheck.issues, light.issues, pa11yIssues]);
    const issues = tagThirdPartyIssues(merged, thirdPartyInventory, finalUrl);

    return {
      title,
      finalUrl,
      score: light.score ?? null,
      checks: axePassRate(axeRaw),
      issues,
      engines: {
        axe: { status: 'ok' },
        lighthouse: engineStatus(lightResult),
        pa11y: engineStatus(pa11yResult),
        page: pageCheck.engine,
        keyboard: keyboardCheck.engine,
      },
    };
  } catch (error) {
    if (timedOut) throw new Error('The scan took too long and was stopped.');
    throw error;
  } finally {
    clearTimeout(timer);
    await browser.close().catch(() => {});
  }
}

async function runPageChecks(page, pageUrl) {
  try {
    const snapshot = await page.evaluate(inspectPage);
    return { issues: mapPageFindings(snapshot, pageUrl), engine: { status: 'ok' } };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The page checks failed.';
    console.error(`[page] ${message}`);
    return { issues: [], engine: { status: 'failed', error: message.split('\n')[0].trim().slice(0, 300) } };
  }
}

async function runKeyboardProbe(page, pageUrl) {
  try {
    const result = await runKeyboardChecks(page, pageUrl);
    return {
      issues: result.issues,
      engine: { status: 'ok', focused: result.focused },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The keyboard checks failed.';
    console.error(`[keyboard] ${message}`);
    return { issues: [], engine: { status: 'failed', error: message.split('\n')[0].trim().slice(0, 300) } };
  }
}

function engineStatus(result) {
  if (result.status === 'fulfilled') return { status: 'ok' };
  const message = result.reason instanceof Error ? result.reason.message : 'The check failed.';
  return { status: 'failed', error: message.split('\n')[0].trim().slice(0, 300) };
}

function isMainFrameRequest(request) {
  try {
    const frame = request.frame();
    if (!frame) return true;
    return frame.parentFrame() === null;
  } catch {
    return true;
  }
}

async function gotoWithRetry(page, targetUrl) {
  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Shopify and other app-heavy sites sometimes abort the first navigation while iframes boot.
    if (!/ERR_ABORTED|NS_BINDING_ABORTED/i.test(message)) throw error;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
  }
}

async function launchBrowser() {
  const inContainer = process.env.CHROME_NO_SANDBOX === '1'
    || process.env.RAILWAY_ENVIRONMENT
    || fs.existsSync('/.dockerenv');
  const baseArgs = ['--disable-dev-shm-usage'];
  if (inContainer) {
    baseArgs.push('--no-sandbox', '--disable-setuid-sandbox');
  }

  const attempts = [];
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    attempts.push({
      headless: true,
      executablePath: process.env.CHROME_PATH,
      args: baseArgs,
    });
  }
  // Prefer Playwright-bundled Chromium in containers (channel "chrome" needs Google Chrome).
  attempts.push({ headless: true, args: baseArgs });
  if (!inContainer) {
    attempts.push({ headless: true, channel: 'chrome', args: baseArgs });
  }

  const failures = [];
  for (const options of attempts) {
    try {
      return await chromium.launch(options);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  console.error(failures.join('\n'));
  throw new Error('Could not start a browser. Install Google Chrome and try again.');
}

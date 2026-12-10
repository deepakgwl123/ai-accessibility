/**
 * Heuristic tagging for issues that likely come from third-party widgets,
 * Shopify apps, WordPress plugins, chat/cookie tools, etc.
 */

const VENDOR_PATTERNS = [
  // Chat / support
  { vendor: 'Intercom', pattern: /intercom|intercom-frame|#intercom/i },
  { vendor: 'Zendesk', pattern: /zE\(|zendesk|zopim|ze-snippet/i },
  { vendor: 'Tawk.to', pattern: /tawk\.to|tawk_|#tawk/i },
  { vendor: 'Crisp', pattern: /crisp\.chat|crisp-client|#crisp/i },
  { vendor: 'Drift', pattern: /drift\.com|driftt|drift-widget/i },
  { vendor: 'LiveChat', pattern: /livechatinc|livechat|lc_chat/i },
  { vendor: 'HubSpot Chat', pattern: /hubspot|hs-script|hs-messages|#hubspot/i },
  { vendor: 'Facebook Messenger', pattern: /facebook\.com\/plugins|fb-customer-chat|fb-messenger/i },
  { vendor: 'WhatsApp Widget', pattern: /wa\.me|whatsapp-widget|joinchat/i },
  { vendor: 'Gorgias', pattern: /gorgias/i },
  { vendor: 'Shopify Inbox', pattern: /shopify-chat|shop-chat|shopify-inbox/i },

  // Cookie / consent
  { vendor: 'Cookiebot', pattern: /cookiebot|CybotCookiebot/i },
  { vendor: 'OneTrust', pattern: /onetrust|optanon/i },
  { vendor: 'CookieYes', pattern: /cookieyes|cky-/i },
  { vendor: 'Complianz', pattern: /cmplz-|complianz/i },
  { vendor: 'Moove GDPR', pattern: /moove_gdpr|gdpr_cookie/i },
  { vendor: 'WP Cookie Consent', pattern: /cookie-law-info|cli-modal|cli-bar/i },
  { vendor: 'Osano', pattern: /osano\.com|osano-/i },

  // Shopify apps / reviews / upsells
  { vendor: 'Klaviyo', pattern: /klaviyo/i },
  { vendor: 'Yotpo', pattern: /yotpo/i },
  { vendor: 'Judge.me', pattern: /judge\.me|jdgm-/i },
  { vendor: 'Loox', pattern: /loox\.io|loox-/i },
  { vendor: 'Stamped.io', pattern: /stamped\.io|stamped-/i },
  { vendor: 'Okendo', pattern: /okendo/i },
  { vendor: 'ReCharge', pattern: /rechargepayments|recharge-/i },
  { vendor: 'Privy', pattern: /privy\.com|privy-/i },
  { vendor: 'Smile.io', pattern: /smile\.io|smile-ui/i },
  { vendor: 'Afterpay', pattern: /afterpay|clearpay/i },
  { vendor: 'Shop Pay', pattern: /shop-pay|shopify-payment|shopify-installments/i },
  { vendor: 'Shopify App', pattern: /cdn\.shopify\.com\/extensions|shopify-app|shopify-section-apps|apps\.shopify/i },

  // WordPress plugins (path / class markers)
  { vendor: 'WordPress plugin', pattern: /\/wp-content\/plugins\//i },
  { vendor: 'WPForms', pattern: /wpforms/i },
  { vendor: 'Gravity Forms', pattern: /gform_|gravityforms/i },
  { vendor: 'Contact Form 7', pattern: /wpcf7|contact-form-7/i },
  { vendor: 'Slider Revolution', pattern: /revslider|rs-module|rev-slider/i },
  { vendor: 'LayerSlider', pattern: /layerslider|ls-wp/i },
  { vendor: 'Mailchimp plugin', pattern: /mailchimp-for-wp|mc4wp|mailchimp-for-woocommerce/i },

  // Ads / analytics embeds that inject UI
  { vendor: 'Google Tag / Ads', pattern: /googletagmanager|googleads|doubleclick|gtag\/js/i },
  { vendor: 'Hotjar', pattern: /hotjar|hj-script|_hj/i },
  { vendor: 'AddThis', pattern: /addthis/i },
  { vendor: 'ShareThis', pattern: /sharethis/i },
  { vendor: 'Disqus', pattern: /disqus/i },
  { vendor: 'YouTube embed', pattern: /youtube\.com\/embed|youtube-nocookie/i },
  { vendor: 'Vimeo embed', pattern: /player\.vimeo\.com/i },
  { vendor: 'Twitter / X embed', pattern: /platform\.twitter\.com|twitter-tweet/i },
  { vendor: 'Instagram embed', pattern: /instagram\.com\/embed|instagram-media/i },
];

/** CSS roots commonly injected by third-party apps (queried on the live page). */
export const WIDGET_ROOT_SELECTORS = [
  '#intercom-container',
  '#intercom-frame',
  '#hubspot-messages-iframe-container',
  '#hubspot-messages-iframe-container iframe',
  '#tidio-chat',
  '#tawk_5',
  '.tawk-min-container',
  '#crisp-chatbox',
  '#drift-widget',
  '#fb-root',
  '.fb-customerchat',
  '#onetrust-consent-sdk',
  '#CybotCookiebotDialog',
  '.cky-consent-container',
  '.cmplz-cookiebanner',
  '#moove_gdpr_cookie_info_bar',
  '#cookie-law-info-bar',
  '#shopify-chat',
  'shopify-chat',
  '#ShopifyChat',
  '.klaviyo-form',
  '.needsclick',
  '#gorgias-chat-container',
  '.yotpo-widget-instance',
  '.jdgm-widget',
  '#looxReviews',
  '.stamped-main-widget',
  '#privy-container',
  '.smile-ui-container',
  'iframe[src*="intercom"]',
  'iframe[src*="zendesk"]',
  'iframe[src*="tawk.to"]',
  'iframe[src*="crisp.chat"]',
  'iframe[src*="hubspot"]',
  'iframe[src*="youtube.com"]',
  'iframe[src*="youtube-nocookie"]',
  'iframe[src*="player.vimeo"]',
  'iframe[src*="facebook.com"]',
  'iframe[src*="shopify"]',
];

/**
 * Collect third-party clues from the live DOM (scripts, iframes, known roots).
 */
export async function collectThirdPartyInventory(page) {
  try {
    return await page.evaluate((rootSelectors) => {
      const hosts = new Set();
      const roots = [];

      const addHost = (raw) => {
        try {
          const value = String(raw || '').trim();
          if (!value || value.startsWith('blob:') || value.startsWith('data:')) return;
          const absolute = new URL(value, location.href);
          if (absolute.protocol === 'http:' || absolute.protocol === 'https:') {
            hosts.add(absolute.hostname.toLowerCase());
          }
        } catch {
          /* ignore bad URLs */
        }
      };

      document.querySelectorAll('script[src]').forEach((node) => addHost(node.getAttribute('src')));
      document.querySelectorAll('iframe[src]').forEach((node) => addHost(node.getAttribute('src')));
      document.querySelectorAll('link[href]').forEach((node) => {
        const rel = (node.getAttribute('rel') || '').toLowerCase();
        if (rel.includes('stylesheet') || rel.includes('preload')) addHost(node.getAttribute('href'));
      });

      for (const selector of rootSelectors) {
        try {
          document.querySelectorAll(selector).forEach((node, index) => {
            if (index > 4) return;
            const id = node.id ? `#${node.id}` : '';
            const cls = node.classList?.length
              ? `.${[...node.classList].slice(0, 3).join('.')}`
              : '';
            const tag = node.tagName.toLowerCase();
            roots.push({
              selector,
              hint: id || cls || tag,
              src: node.getAttribute?.('src') || '',
            });
            addHost(node.getAttribute?.('src'));
          });
        } catch {
          /* invalid selector */
        }
      }

      // WordPress plugin assets referenced on the page
      const pluginPaths = [];
      document.querySelectorAll('[src*="/wp-content/plugins/"], [href*="/wp-content/plugins/"]').forEach((node, index) => {
        if (index > 40) return;
        const ref = node.getAttribute('src') || node.getAttribute('href') || '';
        const match = ref.match(/\/wp-content\/plugins\/([^/]+)/i);
        if (match) pluginPaths.push(match[1].toLowerCase());
      });

      return {
        pageHost: location.hostname.toLowerCase(),
        hosts: [...hosts],
        roots,
        pluginPaths: [...new Set(pluginPaths)],
      };
    }, WIDGET_ROOT_SELECTORS);
  } catch {
    return { pageHost: '', hosts: [], roots: [], pluginPaths: [] };
  }
}

/**
 * Annotate merged issues with thirdParty / thirdPartyVendor / thirdPartyReason.
 */
export function tagThirdPartyIssues(issues, inventory, pageUrl = '') {
  const pageHost = normalizeHost(
    inventory?.pageHost || safeHost(pageUrl),
  );
  const externalHosts = new Set(
    (inventory?.hosts || [])
      .map(normalizeHost)
      .filter((host) => host && !isSameSite(host, pageHost)),
  );
  const rootHints = (inventory?.roots || []).map((root) => ({
    selector: String(root.selector || '').toLowerCase(),
    hint: String(root.hint || '').toLowerCase(),
    src: String(root.src || ''),
  }));
  const pluginPaths = new Set((inventory?.pluginPaths || []).map((p) => String(p).toLowerCase()));

  return (issues || []).map((issue) => {
    const hit = detectThirdParty(issue, {
      pageHost,
      externalHosts,
      rootHints,
      pluginPaths,
    });
    if (!hit) {
      return {
        ...issue,
        thirdParty: false,
        thirdPartyVendor: null,
        thirdPartyReason: null,
      };
    }
    return {
      ...issue,
      thirdParty: true,
      thirdPartyVendor: hit.vendor,
      thirdPartyReason: hit.reason,
    };
  });
}

function detectThirdParty(issue, ctx) {
  const selector = String(issue?.selector || '');
  const html = String(issue?.html || '');
  const haystack = `${selector}\n${html}`;

  for (const root of ctx.rootHints) {
    if (!root.selector) continue;
    const token = root.hint || root.selector;
    if (token && selector.toLowerCase().includes(stripSelectorNoise(token))) {
      const vendor = matchVendor(haystack) || matchVendor(root.src) || matchVendor(root.selector) || 'Third-party widget';
      return { vendor, reason: 'widget-root' };
    }
    // Selector starts with / contains the queried root selector id/class piece
    const rootKey = stripSelectorNoise(root.selector);
    if (rootKey && selector.toLowerCase().includes(rootKey)) {
      const vendor = matchVendor(root.selector) || matchVendor(haystack) || 'Third-party widget';
      return { vendor, reason: 'widget-root' };
    }
  }

  const vendorHit = matchVendor(haystack);
  if (vendorHit) {
    return { vendor: vendorHit, reason: 'known-pattern' };
  }

  const urls = extractUrls(haystack);
  for (const url of urls) {
    const host = normalizeHost(safeHost(url));
    if (!host || isSameSite(host, ctx.pageHost)) continue;
    if (ctx.externalHosts.has(host) || looksLikeCdnOrAppHost(host, ctx.pageHost)) {
      const vendor = matchVendor(host) || matchVendor(url) || host;
      return { vendor, reason: 'external-resource' };
    }
  }

  // Same-origin WordPress plugin path referenced in the failing snippet
  if (/\/wp-content\/plugins\//i.test(haystack)) {
    const slug = (haystack.match(/\/wp-content\/plugins\/([^/"'?]+)/i) || [])[1];
    if (slug) {
      return {
        vendor: matchVendor(slug) || `WordPress plugin (${slug})`,
        reason: 'wp-plugin-path',
      };
    }
    return { vendor: 'WordPress plugin', reason: 'wp-plugin-path' };
  }

  // If selector mentions a known plugin class and that plugin's assets are on the page
  for (const slug of ctx.pluginPaths) {
    if (slug.length > 2 && selector.toLowerCase().includes(slug.replace(/_/g, '-'))) {
      return {
        vendor: matchVendor(slug) || `WordPress plugin (${slug})`,
        reason: 'wp-plugin-asset',
      };
    }
  }

  return null;
}

function matchVendor(text) {
  const value = String(text || '');
  if (!value) return null;
  for (const entry of VENDOR_PATTERNS) {
    if (entry.pattern.test(value)) return entry.vendor;
  }
  return null;
}

function extractUrls(text) {
  const matches = String(text || '').match(/https?:\/\/[^\s"'<>]+/gi) || [];
  const attrs = String(text || '').match(/(?:src|href)=["']([^"']+)["']/gi) || [];
  const fromAttrs = attrs.map((part) => {
    const m = part.match(/=["']([^"']+)["']/);
    return m ? m[1] : '';
  });
  return [...matches, ...fromAttrs].filter(Boolean);
}

function looksLikeCdnOrAppHost(host, pageHost) {
  if (!host || isSameSite(host, pageHost)) return false;
  return /\b(cdn|static|assets|widgets?|embed|apps?|extensions?|plugin)\b/i.test(host)
    || /\.(shopify|klaviyo|yotpo|intercom|zendesk|hotjar|hubspot|google|facebook|youtube)\./i.test(host)
    || host.endsWith('shopifycloud.com')
    || (host.endsWith('myshopify.com') && pageHost && !isSameSite(host, pageHost));
}

function stripSelectorNoise(selector) {
  return String(selector || '')
    .toLowerCase()
    .replace(/^[.#]/g, '')
    .replace(/\[.*$/, '')
    .replace(/:.*$/, '')
    .trim();
}

function safeHost(url) {
  try {
    return new URL(String(url || '')).hostname;
  } catch {
    return '';
  }
}

function normalizeHost(host) {
  return String(host || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .trim();
}

function isSameSite(a, b) {
  const left = normalizeHost(a);
  const right = normalizeHost(b);
  if (!left || !right) return false;
  if (left === right) return true;
  return left.endsWith(`.${right}`) || right.endsWith(`.${left}`);
}

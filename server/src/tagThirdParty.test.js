import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { tagThirdPartyIssues } from './tagThirdParty.js';

describe('tagThirdPartyIssues', () => {
  it('flags known chat widget selectors as third-party', () => {
    const [issue] = tagThirdPartyIssues(
      [
        {
          id: 'button-name',
          selector: '#intercom-container > button',
          html: '<button></button>',
          pageUrl: 'https://store.example.com/',
        },
      ],
      {
        pageHost: 'store.example.com',
        hosts: ['widget.intercom.io'],
        roots: [{ selector: '#intercom-container', hint: '#intercom-container', src: '' }],
        pluginPaths: [],
      },
      'https://store.example.com/',
    );

    assert.equal(issue.thirdParty, true);
    assert.match(issue.thirdPartyVendor, /Intercom/i);
  });

  it('flags WordPress plugin asset paths', () => {
    const [issue] = tagThirdPartyIssues(
      [
        {
          id: 'color-contrast',
          selector: '.cli-bar-btn',
          html: '<a href="/wp-content/plugins/cookie-law-info/css/style.css">Accept</a>',
          pageUrl: 'https://blog.example.com/',
        },
      ],
      { pageHost: 'blog.example.com', hosts: [], roots: [], pluginPaths: ['cookie-law-info'] },
      'https://blog.example.com/',
    );

    assert.equal(issue.thirdParty, true);
    assert.match(String(issue.thirdPartyVendor), /Cookie|WordPress|plugin/i);
  });

  it('flags Shopify app CDN resources in the snippet', () => {
    const [issue] = tagThirdPartyIssues(
      [
        {
          id: 'link-name',
          selector: 'a.jdgm-write-rev-link',
          html: '<a class="jdgm-write-rev-link" href="https://cdn.judge.me/assets/widget.js">Write review</a>',
          pageUrl: 'https://myshop.example.com/',
        },
      ],
      {
        pageHost: 'myshop.example.com',
        hosts: ['cdn.judge.me'],
        roots: [],
        pluginPaths: [],
      },
      'https://myshop.example.com/',
    );

    assert.equal(issue.thirdParty, true);
    assert.match(issue.thirdPartyVendor, /Judge/i);
  });

  it('leaves first-party page content untagged', () => {
    const [issue] = tagThirdPartyIssues(
      [
        {
          id: 'image-alt',
          selector: 'main img.hero',
          html: '<img class="hero" src="/images/hero.jpg" alt="">',
          pageUrl: 'https://mysite.example.com/',
        },
      ],
      {
        pageHost: 'mysite.example.com',
        hosts: ['mysite.example.com', 'cdn.mysite.example.com'],
        roots: [],
        pluginPaths: [],
      },
      'https://mysite.example.com/',
    );

    assert.equal(issue.thirdParty, false);
    assert.equal(issue.thirdPartyVendor, null);
  });
});

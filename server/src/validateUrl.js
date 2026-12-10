import { lookup } from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

export async function assertPublicHttpUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter an http or https URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs can be scanned.');
  }

  if (url.username || url.password) {
    throw new Error('URLs with a username or password cannot be scanned.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  const allowPrivate = process.env.SCAN_ALLOW_PRIVATE === '1';

  if (!host || BLOCKED_HOSTS.has(host) || BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    if (allowPrivate && (BLOCKED_HOSTS.has(host) || host.endsWith('.localhost'))) return url;
    throw new Error('Local and private addresses cannot be scanned.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      if (allowPrivate) return url;
      throw new Error('Local and private addresses cannot be scanned.');
    }
    return url;
  }

  let records;
  try {
    records = await lookupWithTimeout(host);
  } catch (error) {
    if (error instanceof Error && error.message === 'That address could not be resolved.') {
      throw error;
    }
    throw new Error('That address could not be resolved.');
  }

  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    if (allowPrivate && records.length) return url;
    throw new Error('Local and private addresses cannot be scanned.');
  }

  return url;
}

function lookupWithTimeout(host) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('That address could not be resolved.'));
    }, 8000);
    lookup(host, { all: true, verbatim: true }).then(
      (records) => {
        clearTimeout(timer);
        resolve(records);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) return isPrivateIpv4(ip);
  if (!net.isIPv6(ip)) return true;

  const hex = ipv6Hex(ip);
  if (!hex) return true;
  if (hex === '0'.repeat(32) || hex === `${'0'.repeat(31)}1`) return true;
  if (hex.startsWith('00000000000000000000ffff')) {
    const v4 = hex.slice(-8);
    const parts = [0, 2, 4, 6].map((index) => parseInt(v4.slice(index, index + 2), 16));
    return isPrivateIpv4(parts.join('.'));
  }

  const first = parseInt(hex.slice(0, 4), 16);
  if (first >= 0xfe80 && first <= 0xfebf) return true;
  if (first >= 0xfc00 && first <= 0xfdff) return true;
  if (first >= 0xff00) return true;
  return false;
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function ipv6Hex(ip) {
  let value = ip.toLowerCase();
  const zone = value.indexOf('%');
  if (zone !== -1) value = value.slice(0, zone);

  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':');
    const octets = value.slice(lastColon + 1).split('.').map(Number);
    if (octets.length !== 4 || octets.some((part) => Number.isNaN(part))) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    value = `${value.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => group.padStart(4, '0')).join('');
}

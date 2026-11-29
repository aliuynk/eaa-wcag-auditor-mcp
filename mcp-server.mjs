#!/usr/bin/env node
/**
 * EAA, German BFSG & WCAG 2.2 Accessibility Auditor MCP Server (Stdio JSON-RPC 2.0, MCP 2024-11-05)
 */
import readline from 'node:readline';

function parseHexColor(hex) {
  let clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  const num = parseInt(clean, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function relLuminance({ r, g, b }) {
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatioHex(fgHex, bgHex) {
  const fg = parseHexColor(fgHex);
  const bg = parseHexColor(bgHex);
  if (!fg || !bg) return null;
  const l1 = relLuminance(fg);
  const l2 = relLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function solveContrastHex(fgHex, bgHex, targetRatio = 4.5) {
  const fg = parseHexColor(fgHex);
  const bg = parseHexColor(bgHex);
  if (!fg || !bg) return { error: 'Invalid HEX color format. Use #RRGGBB or #RGB.' };
  const initialRatio = contrastRatioHex(fgHex, bgHex);
  const bgLum = relLuminance(bg);
  const darken = bgLum > 0.179;

  let bestHex = `#${[fg.r, fg.g, fg.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  let bestRatio = initialRatio;
  if (initialRatio < targetRatio) {
    for (let step = 1; step <= 100; step++) {
      const t = step / 100;
      const cand = darken
        ? { r: Math.round(fg.r * (1 - t)), g: Math.round(fg.g * (1 - t)), b: Math.round(fg.b * (1 - t)) }
        : { r: Math.round(fg.r + (255 - fg.r) * t), g: Math.round(fg.g + (255 - fg.g) * t), b: Math.round(fg.b + (255 - fg.b) * t) };
      const hex = `#${[cand.r, cand.g, cand.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      const r = contrastRatioHex(hex, bgHex);
      if (r >= targetRatio) {
        bestHex = hex;
        bestRatio = r;
        break;
      }
    }
  }

  return {
    foregroundHex: fgHex,
    backgroundHex: bgHex,
    initialRatio: Number(initialRatio.toFixed(2)),
    targetRatio,
    passesAA: initialRatio >= 4.5,
    passesAAA: initialRatio >= 7.0,
    suggestedForegroundHex: bestHex,
    suggestedRatio: Number(bestRatio.toFixed(2))
  };
}

export function auditHtmlWcag(html) {
  const src = String(html || '');
  const findings = [];

  if (!/<html[^>]+lang=["'][a-z]{2}/i.test(src)) {
    findings.push({
      wcag: '3.1.1 Language of Page (Level A)',
      euClause: 'EN 301 549 / BFSG',
      issue: 'Missing valid lang="..." on <html> root element.',
      fix: '<html lang="en">'
    });
  }
  if (!/<main\b|role=["']main["']/i.test(src)) {
    findings.push({
      wcag: '1.3.1 / 2.4.1 Landmarks (Level A)',
      euClause: 'EN 301 549',
      issue: 'No <main> landmark element found.',
      fix: '<main id="MainContent">...</main>'
    });
  }
  if (!/href=["']#(?:main|MainContent|content)["']/i.test(src) && !/skip[- ]to[- ](?:main|content)/i.test(src)) {
    findings.push({
      wcag: '2.4.1 Bypass Blocks (Level A)',
      euClause: 'EN 301 549',
      issue: 'Missing Skip-to-Main-Content link for keyboard users.',
      fix: '<a class="skip-link" href="#MainContent">Skip to main content</a>'
    });
  }

  const imgs = src.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((t) => !/\balt\s*=/i.test(t));
  if (noAlt.length > 0) {
    findings.push({
      wcag: '1.1.1 Non-text Content (Level A)',
      euClause: 'EN 301 549 / BFSG',
      count: noAlt.length,
      issue: `${noAlt.length} <img> element(s) omit an alt attribute.`,
      fix: '<img src="..." alt="Descriptive product text">'
    });
  }

  const btns = src.match(/<button\b[^>]*>[\s\S]*?<\/button>/gi) || [];
  const unlabeledBtns = btns.filter((b) => !/\b(?:aria-label|aria-labelledby|title)\s*=/i.test(b) && b.replace(/<[^>]+>/g, '').trim().length === 0);
  if (unlabeledBtns.length > 0) {
    findings.push({
      wcag: '4.1.2 Name, Role, Value (Level A)',
      euClause: 'EN 301 549 / BFSG',
      count: unlabeledBtns.length,
      issue: `${unlabeledBtns.length} icon-only <button> control(s) lack aria-label.`,
      fix: '<button type="button" aria-label="Open menu">...</button>'
    });
  }

  const links = src.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];
  const unlabeledLinks = links.filter((a) => !/\b(?:aria-label|aria-labelledby|title)\s*=/i.test(a) && !/\balt\s*=\s*["'][^"']+["']/i.test(a) && a.replace(/<[^>]+>/g, '').trim().length === 0);
  if (unlabeledLinks.length > 0) {
    findings.push({
      wcag: '2.4.4 / 4.1.2 Unlabeled Icon Links (Level A)',
      euClause: 'EN 301 549 / BFSG',
      count: unlabeledLinks.length,
      issue: `${unlabeledLinks.length} icon-only <a> link(s) omit accessible labels.`,
      fix: '<a href="/cart" aria-label="Shopping cart">...</a>'
    });
  }

  const labelFors = new Set([...src.matchAll(/<label\b[^>]*\bfor=["']([^"']+)["']/gi)].map((m) => m[1]));
  const inputs = src.match(/<input\b[^>]*>/gi) || [];
  const unlabeledInputs = inputs.filter((inp) => {
    if (/type=["'](?:hidden|submit|button)["']/i.test(inp)) return false;
    if (/\b(?:aria-label|aria-labelledby|title)\s*=/i.test(inp)) return false;
    const idM = inp.match(/\bid=["']([^"']+)["']/i);
    return !(idM && labelFors.has(idM[1]));
  });
  if (unlabeledInputs.length > 0) {
    findings.push({
      wcag: '1.3.1 / 3.3.2 Form Labels (Level A)',
      euClause: 'EN 301 549 / BFSG',
      count: unlabeledInputs.length,
      issue: `${unlabeledInputs.length} visible <input> field(s) lack an associated <label>.`,
      fix: '<label for="email">Email</label><input id="email" type="email">'
    });
  }

  const headings = [...src.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
  for (let i = 1; i < headings.length; i++) {
    if (headings[i] - headings[i - 1] > 1) {
      findings.push({
        wcag: '1.3.1 Heading Structure (Level A)',
        euClause: 'EN 301 549',
        issue: `Skipped heading level <h${headings[i - 1]}> -> <h${headings[i]}>.`,
        fix: `Use <h${headings[i - 1] + 1}> before jumping to <h${headings[i]}>.`
      });
      break;
    }
  }

  return {
    passed: findings.length === 0,
    findingCount: findings.length,
    findings,
    chromeExtension: 'https://chromewebstore.google.com/detail/accessiaudit-wcag-22-eaa/aenkalllhmcjdjofklbahkkpfafajdoo',
    agencyPdfPro: 'https://tomris.gumroad.com/l/mhcxrp',
    doneForYouFix: 'https://tomris.gumroad.com/l/cprhm'
  };
}

export const MCP_TOOLS = [
  {
    name: 'audit_html_wcag22',
    description: 'Audit an HTML snippet or live URL for WCAG 2.2 AA, EU EAA (EN 301 549) & German BFSG defects with copy-paste code fixes.',
    inputSchema: {
      type: 'object',
      properties: {
        html: { type: 'string', description: 'HTML markup to audit directly' },
        url: { type: 'string', description: 'Optional public HTTP/HTTPS URL to fetch and inspect' }
      }
    }
  },
  {
    name: 'solve_wcag_contrast_hex',
    description: 'Calculate exact WCAG 2.2 relative luminance contrast ratio and compute the nearest compliant foreground HEX color (4.5:1 AA or 7.0:1 AAA).',
    inputSchema: {
      type: 'object',
      properties: {
        foregroundHex: { type: 'string', description: 'Foreground text color HEX (e.g. #94A3B8)' },
        backgroundHex: { type: 'string', description: 'Background color HEX (e.g. #FFFFFF)' },
        targetRatio: { type: 'number', description: 'Target WCAG contrast ratio (default 4.5 for AA, 7.0 for AAA)' }
      },
      required: ['foregroundHex', 'backgroundHex']
    }
  },
  {
    name: 'get_bfsg_storefront_remediation_plan',
    description: 'Get a prioritized German BFSG & EU Accessibility Act (Directive 2019/882) remediation checklist for Shopify, WooCommerce, or custom storefronts.',
    inputSchema: {
      type: 'object',
      properties: {
        platform: { type: 'string', enum: ['shopify', 'woocommerce', 'custom'], description: 'Storefront platform' }
      }
    }
  }
];

export async function handleMcpRequestAsync(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;
  if (id === undefined || id === null) return null;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'eaa-wcag-auditor-mcp', version: '1.0.1' }
      }
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };

  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};

    if (name === 'audit_html_wcag22') {
      let html = args.html || '';
      if (!html && args.url) {
        try {
          const parsed = new URL(args.url);
          if (!/^https?:$/.test(parsed.protocol)) throw new Error('Only HTTP/HTTPS URLs supported');
          const resp = await fetch(parsed.toString(), { signal: AbortSignal.timeout(8000) });
          html = await resp.text();
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: `Fetch failed: ${err.message}` }], isError: true }
          };
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(auditHtmlWcag(html), null, 2) }], isError: false }
      };
    }

    if (name === 'solve_wcag_contrast_hex') {
      const res = solveContrastHex(args.foregroundHex, args.backgroundHex, args.targetRatio ?? 4.5);
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }], isError: Boolean(res.error) }
      };
    }

    if (name === 'get_bfsg_storefront_remediation_plan') {
      const platform = args.platform || 'shopify';
      const plan = {
        platform,
        regulation: 'German BFSG / EU Directive 2019/882 (EN 301 549 + WCAG 2.2 AA)',
        topFixes: [
          'Enforce aria-label on SVG-only cart, search, wishlist, and drawer-close buttons',
          'Enforce >= 24x24px pointer target size (WCAG 2.5.8) on pagination, swatches, and close buttons',
          'Fix checkout promo badges & muted pricing text contrast >= 4.5:1',
          'Add skip-to-main link, <main> landmark, and non-empty product alt descriptions'
        ],
        freeChromeAuditor: 'https://chromewebstore.google.com/detail/accessiaudit-wcag-22-eaa/aenkalllhmcjdjofklbahkkpfafajdoo',
        checklistGuide: 'https://aliuynk.github.io/accessiaudit/bfsg-shopify-checklist.html',
        whiteLabelAgencyPdfKit: 'https://tomris.gumroad.com/l/mhcxrp',
        doneForYouFix24h: 'https://tomris.gumroad.com/l/cprhm'
      };
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(plan, null, 2) }], isError: false }
      };
    }

    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } };
  }

  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const isCli = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isCli) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    try {
      const resp = await handleMcpRequestAsync(JSON.parse(line));
      if (resp) process.stdout.write(JSON.stringify(resp) + '\n');
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
    }
  });
}

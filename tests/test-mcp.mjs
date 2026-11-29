#!/usr/bin/env node
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { auditHtmlWcag, handleMcpRequestAsync, solveContrastHex } from '../mcp-server.mjs';

const init = await handleMcpRequestAsync({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
assert.equal(init.result.protocolVersion, '2024-11-05');

const list = await handleMcpRequestAsync({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
assert.equal(list.result.tools.length, 3);

const htmlRes = auditHtmlWcag('<html><body><h1>Hi</h1><h3>Jump</h3><img src="x.png"><button><svg></svg></button><input type="text"></body></html>');
assert.equal(htmlRes.passed, false);
assert.ok(htmlRes.findingCount >= 6);

const hexRes = solveContrastHex('#94A3B8', '#FFFFFF', 4.5);
assert.equal(hexRes.passesAA, false);
assert.ok(hexRes.suggestedRatio >= 4.5);

const callHex = await handleMcpRequestAsync({
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/call',
  params: { name: 'solve_wcag_contrast_hex', arguments: { foregroundHex: '#94A3B8', backgroundHex: '#FFFFFF' } }
});
assert.ok(JSON.parse(callHex.result.content[0].text).suggestedRatio >= 4.5);

const stdioOut = execFileSync(
  'node',
  [path.resolve('/Users/mac/Desktop/Projects/business/eaa-wcag-mcp/mcp-server.mjs')],
  { input: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/list' }) + '\n', encoding: 'utf8', timeout: 5000 }
);
assert.equal(JSON.parse(stdioOut.trim()).result.tools.length, 3);

console.log('ALL EAA-WCAG-AUDITOR-MCP TESTS PASSED');

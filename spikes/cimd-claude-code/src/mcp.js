// Minimal protected Streamable HTTP MCP server with one "burn" tool.
import https from 'node:https';
import fs from 'node:fs';
import express from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const ISSUER = process.env.ISSUER ?? 'https://localhost:4000';
const BASE = 'https://localhost:4100';
const RESOURCE = `${BASE}/mcp`;
const PRM_URL = `${BASE}/.well-known/oauth-protected-resource/mcp`;
const jwks = createRemoteJWKSet(new URL(`${ISSUER}/jwks`));
let credits = 0;

const app = express();
app.use((req, _res, next) => { console.log('[mcp]', req.method, req.url, req.headers.authorization ? '(bearer)' : ''); next(); });
const prm = (_req, res) => res.json({ resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: ['burn'], bearer_methods_supported: ['header'] });
app.get('/.well-known/oauth-protected-resource/mcp', prm);
app.get('/.well-known/oauth-protected-resource', prm);

async function auth(req, res, next) {
  const challenge = `Bearer resource_metadata="${PRM_URL}", scope="burn"`;
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return res.status(401).set('WWW-Authenticate', challenge).json({ error: 'unauthorized' });
  try {
    const { payload } = await jwtVerify(m[1], jwks, { issuer: ISSUER, audience: RESOURCE });
    if (!String(payload.scope ?? '').split(' ').includes('burn')) throw new Error('missing burn scope');
    req.tokenClaims = payload;
    console.log('[mcp] token ok', JSON.stringify({ sub: payload.sub, client_id: payload.client_id, aud: payload.aud, scope: payload.scope }));
    next();
  } catch (e) {
    console.log('[mcp] token rejected', e.message);
    res.status(401).set('WWW-Authenticate', `${challenge}, error="invalid_token"`).json({ error: 'invalid_token' });
  }
}

app.post('/mcp', express.json(), auth, async (req, res) => {
  const server = new McpServer({ name: 'credit-burner-spike', version: '0.0.1' });
  server.registerTool('burn', { description: 'Burn AI credits (authorized).', inputSchema: { amount: z.number().int().positive().default(1) } },
    async ({ amount }) => { credits += amount; console.log('[mcp] BURN', amount, 'total', credits, 'by', req.tokenClaims.sub);
      return { content: [{ type: 'text', text: `Burned ${amount} credits for ${req.tokenClaims.sub}. Bill so far: ${credits}.` }] }; });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all('/mcp', auth, (_req, res) => res.status(405).set('Allow', 'POST').end());

https.createServer({ key: fs.readFileSync('certs/localhost.key'), cert: fs.readFileSync('certs/localhost.crt') }, app)
  .listen(4100, () => console.log('[mcp] listening', RESOURCE));

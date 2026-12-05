// Minimal "Billing Authority": oidc-provider with CIMD only (no DCR).
import https from 'node:https';
import fs from 'node:fs';
import Provider from 'oidc-provider';

const ISSUER = process.env.ISSUER ?? 'https://localhost:4000';
const MCP_RESOURCE = process.env.MCP_RESOURCE ?? 'https://localhost:4100/mcp';
const NATIVE_DEFAULT = process.env.NATIVE_DEFAULT !== '0';

const provider = new Provider(ISSUER, {
  // Claude Code's CIMD has no application_type, so oidc-provider would treat it as
  // "web" and match redirect URIs exactly, including the port. Defaulting to
  // "native" turns on RFC 8252 loopback port-agnostic matching.
  clientDefaults: NATIVE_DEFAULT ? { application_type: 'native' } : {},
  scopes: ['openid', 'offline_access', 'burn'],
  features: {
    registration: { enabled: false },
    devInteractions: { enabled: true },
    clientIdMetadataDocument: {
      enabled: true,
      ack: 'draft-03',
      allowFetch: async (_ctx, clientId) => { console.log('[as] CIMD fetch allowed for', clientId); return true; },
    },
    resourceIndicators: {
      enabled: true,
      defaultResource: () => MCP_RESOURCE,
      useGrantedResource: () => true,
      getResourceServerInfo: (_ctx, resource) => {
        console.log('[as] resource indicator', resource);
        if (resource.replace(/\/$/, '') !== MCP_RESOURCE) throw new Error(`unknown resource ${resource}`);
        return { scope: 'burn', audience: MCP_RESOURCE, accessTokenFormat: 'jwt', accessTokenTTL: 3600 };
      },
    },
  },
  async findAccount(_ctx, sub) { return { accountId: sub, claims: async () => ({ sub }) }; },
});
provider.proxy = false;
for (const ev of ['grant.success', 'grant.error', 'authorization.error', 'server_error', 'authorization.success']) {
  provider.on(ev, (...a) => console.log(`[as] ${ev}`, ...a.filter((x) => x instanceof Error).map((e) => `${e.name}: ${e.message} ${e.error_description ?? ''}`)));
}
const app = provider.callback();
https.createServer({ key: fs.readFileSync('certs/localhost.key'), cert: fs.readFileSync('certs/localhost.crt') }, (req, res) => {
  console.log('[as]', req.method, req.url.slice(0, 200));
  app(req, res);
}).listen(4000, () => console.log('[as] listening', ISSUER));

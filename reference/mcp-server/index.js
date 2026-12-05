// Run the reference server: `npm run reference` from the game repo.
import { startServer } from '../../starter/mcp-server/server.js';
import { buildMcpServer } from './mcp.js';

startServer(() => buildMcpServer());

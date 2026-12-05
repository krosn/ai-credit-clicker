// Run the reference server: `npm run reference` from the game repo.
import { startServer } from '../../starter/phase2-server/server.js';
import { buildMcpServer } from './mcp.js';

startServer(() => buildMcpServer());

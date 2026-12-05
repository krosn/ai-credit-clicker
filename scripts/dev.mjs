// Runs the game (vite) and the MCP server together: `npm start`.
import { spawn } from 'node:child_process';

const run = (name, args) => {
  const p = spawn(process.execPath, args, { stdio: 'inherit' });
  p.on('exit', (code) => { console.log(`[${name}] exited (${code})`); process.exit(code ?? 0); });
  return p;
};
run('server', ['server/index.js']);
run('game', ['node_modules/vite/bin/vite.js']);

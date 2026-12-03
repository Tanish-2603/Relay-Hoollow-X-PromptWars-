/**
 * Runs the API and the Vite dev server together with prefixed, colourised logs.
 * Ctrl+C stops both.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';

const children = [];

function run(name, color, command, args) {
  const child = spawn(command, args, {
    cwd: root,
    shell: isWin,
    env: { ...process.env, FORCE_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const tag = `\x1b[${color}m${name.padEnd(6)}\x1b[0m`;
  const pipe = (stream, out) => {
    let buffered = '';
    stream.on('data', (chunk) => {
      buffered += chunk.toString();
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';
      for (const line of lines) out.write(`${tag} ${line}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (code && code !== 0) console.error(`${tag} exited with code ${code}`);
    shutdown();
  });
  children.push(child);
  return child;
}

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      if (isWin) spawn('taskkill', ['/pid', String(child.pid), '/f', '/t']);
      else child.kill('SIGTERM');
    } catch {
      /* already gone */
    }
  }
  setTimeout(() => process.exit(0), 300);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

run('api', '36', process.execPath, ['server/index.js']);
setTimeout(() => {
  run('web', '35', isWin ? 'npx.cmd' : 'npx', ['vite', '--config', 'web/vite.config.js']);
}, 700);

console.log('\n  Relay dev — UI http://127.0.0.1:5173  ·  API http://127.0.0.1:8787\n');

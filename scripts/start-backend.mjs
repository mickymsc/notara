import { existsSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const engineDir = resolve(root, 'backend/.venv/Lib/site-packages/sqlalchemy/engine');

// Bypass Windows Application Control blocking SQLAlchemy's compiled DLL
if (existsSync(engineDir)) {
  for (const file of readdirSync(engineDir)) {
    if (file.startsWith('_processors_cy') && file.endsWith('.pyd')) {
      renameSync(join(engineDir, file), join(engineDir, `${file}.disabled`));
      console.log(`[backend] Disabled blocked DLL: ${file}`);
    }
  }
}

const python = resolve(root, 'backend/.venv/Scripts/python.exe');
const backendDir = resolve(root, 'backend');

const child = spawn(
  python,
  ['-m', 'uvicorn', 'app.main:app', '--reload', '--host', '127.0.0.1', '--port', '8000'],
  { cwd: backendDir, stdio: 'inherit' }
);

child.on('exit', (code) => process.exit(code ?? 0));
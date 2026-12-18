#!/usr/bin/env node
// Hook Stop de CasitApp: cuando Claude termina una respuesta.
//
//  1. Si hay cambios sin commitear en código TypeScript/JavaScript, corre typecheck y lint.
//     Si fallan, Claude no puede terminar hasta arreglarlos (o explicar por qué no puede).
//  2. Si hay cambios en código, base de datos o configuración pero HANDOFF.md no se actualizó,
//     le recuerda a Claude que lo haga (regla de CLAUDE.md para poder cerrar la ventana).
//
// Para no entrar en un bucle, si Claude ya fue frenado una vez por este hook (stop_hook_active),
// deja terminar.

import { execFileSync, spawnSync } from 'node:child_process';

const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR || process.cwd();

function changedFiles() {
  try {
    const out = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], {
      cwd: PROJECT_DIR,
      encoding: 'utf8',
    });
    return out
      .split('\n')
      .filter(Boolean)
      .map((line) => line.slice(3).replace(/^"|"$/g, '').split(' -> ').pop());
  } catch {
    return [];
  }
}

function run(script) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['run', '-s', script], {
    cwd: PROJECT_DIR,
    encoding: 'utf8',
    timeout: 110000,
    shell: process.platform === 'win32',
  });
  return { ok: r.status === 0, output: `${r.stdout || ''}${r.stderr || ''}`.trim().slice(-3000) };
}

function block(reason) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: `[hook CasitApp] ${reason}` }));
  process.exit(0);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input = {};
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    /* sin datos */
  }
  if (input.stop_hook_active) process.exit(0);

  try {
    const files = changedFiles();
    const code = files.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(f) && !f.startsWith('.claude/'));

    if (code.length) {
      const problems = [];
      for (const script of ['typecheck', 'lint']) {
        const r = run(script);
        if (!r.ok) problems.push(`npm run ${script} falló:\n${r.output}`);
      }
      if (problems.length) {
        block(`Hay errores en el código modificado. Arreglalos antes de terminar (o explicale al usuario por qué no se puede):\n\n${problems.join('\n\n')}`);
      }
    }

    const relevant = files.filter((f) => /^(src|supabase|app\.json|package\.json|eas\.json|\.github)\b/.test(f));
    const handoffUpdated = files.some((f) => f === 'HANDOFF.md');
    if (relevant.length && !handoffUpdated) {
      block(`Cambiaste ${relevant.length} archivo(s) del proyecto (por ejemplo ${relevant.slice(0, 3).join(', ')}) y HANDOFF.md no está actualizado. Actualizá HANDOFF.md (y BITACORA.md si terminaste algo) antes de cerrar.`);
    }
  } catch {
    // nunca romper la sesión por un error del hook
  }
  process.exit(0);
});

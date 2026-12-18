#!/usr/bin/env node
// Hook PostToolUse de CasitApp: después de que Claude escribe o edita un archivo.
//
//  1. Formatea el archivo con Prettier (salvo los archivos protegidos, que no se tocan).
//  2. Si es una migración de Supabase: avisa a Claude si crea tablas sin activar Row Level Security
//     o funciones `security definer` sin `search_path` fijo.
//
// Nunca bloquea: si algo falla, sale con código 0.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const PRETTIER = path.join(PROJECT_DIR, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const FORMATTABLE = /\.(ts|tsx|js|jsx|mjs|cjs|json|css|md|yml|yaml)$/i;
const SKIP = [/^CLAUDE\.md$/i, /^AGENTS\.md$/i, /^\.claude\//i, /^node_modules\//, /^supabase\/migrations\//];

function addContext(text) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `[hook CasitApp] ${text}` },
    }),
  );
}

function checkMigration(abs, rel) {
  const sql = readFileSync(abs, 'utf8');
  const warnings = [];

  const created = [...sql.matchAll(/create\s+table\s+(if\s+not\s+exists\s+)?([\w."]+)/gi)].map((m) =>
    m[2].replace(/"/g, '').replace(/^public\./i, ''),
  );
  for (const table of created) {
    const rls = new RegExp(`alter\\s+table\\s+(only\\s+)?(public\\.)?"?${table}"?\\s+enable\\s+row\\s+level\\s+security`, 'i');
    if (!rls.test(sql)) warnings.push(`la tabla \`${table}\` no tiene \`enable row level security\``);
  }

  const definers = sql.split(/create\s+(?:or\s+replace\s+)?function/i).slice(1);
  for (const fn of definers) {
    const name = (fn.match(/^\s*([\w."]+)/) || [])[1] || '(sin nombre)';
    if (/security\s+definer/i.test(fn) && !/set\s+search_path/i.test(fn)) {
      warnings.push(`la función \`${name}\` es \`security definer\` sin \`set search_path\``);
    }
  }

  if (warnings.length) {
    addContext(`Revisá ${rel}: ${warnings.join('; ')}. Reglas del proyecto: toda tabla nace con RLS y toda función security definer fija search_path.`);
  }
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(raw || '{}');
    const ti = input.tool_input || {};
    const file = ti.file_path || input.tool_response?.filePath;
    if (!file) process.exit(0);
    const abs = path.resolve(PROJECT_DIR, file);
    const rel = path.relative(PROJECT_DIR, abs).split(path.sep).join('/');
    if (rel.startsWith('..') || !existsSync(abs)) process.exit(0);

    if (/^supabase\/migrations\/.+\.sql$/i.test(rel)) {
      checkMigration(abs, rel);
      process.exit(0);
    }

    if (FORMATTABLE.test(rel) && !SKIP.some((re) => re.test(rel)) && existsSync(PRETTIER)) {
      spawnSync(process.execPath, [PRETTIER, '--write', '--ignore-unknown', '--log-level', 'warn', abs], {
        cwd: PROJECT_DIR,
        stdio: 'ignore',
        timeout: 20000,
      });
    }
  } catch {
    // nunca bloquear
  }
  process.exit(0);
});

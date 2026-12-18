#!/usr/bin/env node
// Hook PreToolUse de CasitApp: controles de seguridad ANTES de que Claude use una herramienta.
//
//  deny → se bloquea siempre (Claude recibe el motivo y tiene que buscar otra forma).
//  ask  → Claude Code le pide aprobación al usuario antes de seguir.
//
// Qué controla:
//  1. Archivos protegidos (CLAUDE.md, AGENTS.md, .claude/settings*, .claude/hooks, .claude/agents):
//     cualquier modificación pide aprobación.
//  2. Secretos: claves privadas (.pem, .p8, .p12, .jks, .key) bloqueadas; .env pide aprobación.
//  3. Contenido con secretos (claves de API, service_role, claves privadas) en archivos escritos.
//  4. Migraciones de Supabase ya commiteadas: no se editan (hay que crear una nueva).
//  5. Comandos destructivos o que publican algo afuera.
//
// Si el script falla por un error propio, no bloquea (sale con código 0 y sin decisión).

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR || process.cwd();

function decide(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: decision,
        permissionDecisionReason: `[hook de seguridad CasitApp] ${reason}`,
      },
    }),
  );
  process.exit(0);
}

function toRelative(filePath) {
  if (!filePath) return '';
  const abs = path.resolve(PROJECT_DIR, filePath);
  return path.relative(PROJECT_DIR, abs).split(path.sep).join('/');
}

// ---------- reglas de archivos ----------

const PROTECTED = [
  /^CLAUDE\.md$/i,
  /^AGENTS\.md$/i,
  /^\.claude\/settings(\.local)?\.json$/i,
  /^\.claude\/hooks\//i,
  /^\.claude\/agents\//i,
];

const PRIVATE_KEY_FILE = /\.(pem|p8|p12|jks|key|keystore|mobileprovision)$/i;
const ENV_FILE = /(^|\/)\.env(\.[^/]*)?$/i;
const ENV_EXAMPLE = /(^|\/)\.env\.example$/i;
const MIGRATION = /^supabase\/migrations\/.+\.sql$/i;

const isProtected = (rel) => PROTECTED.some((re) => re.test(rel));
const isEnv = (rel) => ENV_FILE.test(rel) && !ENV_EXAMPLE.test(rel);

function isTrackedInGit(rel) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', rel], {
      cwd: PROJECT_DIR,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

// ---------- reglas de contenido ----------

const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'una clave privada'],
  [/sk-ant-[A-Za-z0-9_-]{10,}/, 'una clave de API de Anthropic'],
  [/\bsk_(live|test)_[A-Za-z0-9]{10,}/, 'una clave secreta de pagos'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'una clave de AWS'],
  [/\bghp_[A-Za-z0-9]{30,}/, 'un token de GitHub'],
  [/EXPO_PUBLIC_[A-Z0-9_]*(SECRET|SERVICE_ROLE|PRIVATE)[A-Z0-9_]*/, 'un secreto con prefijo EXPO_PUBLIC_ (quedaría dentro de la app)'],
];
const JWT = /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/;

function checkContent(rel, content) {
  if (!content) return;
  for (const [re, what] of SECRET_PATTERNS) {
    if (re.test(content)) {
      decide('deny', `El contenido para ${rel} parece incluir ${what}. Los secretos van en .env (ignorado por git) o en los secrets de EAS/Supabase, nunca en el código.`);
    }
  }
  if (rel.startsWith('src/') && /service_role/i.test(content)) {
    decide('deny', `${rel} menciona service_role. La clave service_role nunca va en la app; solo en Edge Functions.`);
  }
  if (JWT.test(content) && !isEnv(rel)) {
    decide('ask', `El contenido para ${rel} incluye algo con forma de token JWT. ¿Es seguro guardarlo ahí?`);
  }
}

function checkFile(toolName, rel, content) {
  if (!rel || rel.startsWith('..')) return; // fuera del proyecto: lo maneja el sistema de permisos normal
  const isRead = toolName === 'Read';

  if (PRIVATE_KEY_FILE.test(rel)) {
    decide('deny', `${rel} es un archivo de clave privada/firma. Claude no lo lee ni lo modifica.`);
  }
  if (isEnv(rel)) {
    decide('ask', isRead
      ? `Leer ${rel} puede exponer secretos en la conversación. ¿Lo autorizás?`
      : `Modificar ${rel} (variables de entorno). ¿Lo autorizás?`);
  }
  if (isRead) return;

  if (isProtected(rel)) {
    decide('ask', `${rel} es un archivo protegido (instrucciones/configuración de Claude). Solo se cambia con tu aprobación.`);
  }
  if (MIGRATION.test(rel) && isTrackedInGit(rel)) {
    decide('deny', `${rel} es una migración ya commiteada. No se editan: creá una migración nueva con \`npx supabase migration new <nombre>\`.`);
  }
  checkContent(rel, content);
}

// ---------- reglas de comandos ----------

const PROTECTED_IN_CMD = /(CLAUDE\.md|AGENTS\.md|\.claude[\\/](settings|hooks|agents))/i;
const WRITE_IN_CMD = /(>|\btee\b|\bsed\s+-i|\bmv\b|\bcp\b|\brm\b|\bdel\b|\bSet-Content\b|\bAdd-Content\b|\bOut-File\b|\bRemove-Item\b|\bMove-Item\b|\bCopy-Item\b|\bNew-Item\b|\bwriteFile|\bunlink)/i;

const COMMAND_RULES = [
  // [regex, decisión, motivo]
  [/\bcurl\b[^|]*\|\s*(ba|z)?sh\b|\bwget\b[^|]*\|\s*(ba|z)?sh\b|\biwr\b.*\|\s*iex\b/i, 'deny', 'Ejecutar un script bajado de internet sin revisarlo.'],
  [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*\s+(\/|~|\*|\.|\$HOME|[A-Za-z]:[\\/]?)(\s|$)/i, 'deny', 'Borrado recursivo de la raíz, el home o la carpeta actual.'],
  [/\bgit\s+push\b.*(--force\b|--force-with-lease|\s-f\b|\s\+\S)/i, 'deny', 'git push forzado reescribe la historia del repo remoto. Si hace falta, hacelo vos.'],
  [/(^|\s)(--no-verify\b|-c\s+core\.hooksPath)/i, 'deny', 'Saltear los hooks de git no está permitido.'],
  [/\bdisableAllHooks\b/i, 'deny', 'Desactivar los hooks de seguridad no está permitido.'],
  [/\bgh\s+repo\s+(delete|archive)\b|\bgh\s+repo\s+edit\b.*--visibility/i, 'deny', 'Borrar, archivar o cambiar la visibilidad del repo de GitHub lo hace el usuario.'],
  [/\bsupabase\s+(projects\s+delete|orgs\s+delete)/i, 'deny', 'Borrar proyectos de Supabase lo hace el usuario.'],
  [/\brm\s+-[a-z]*r|\bRemove-Item\b.*-Recurse|\brmdir\s+\/s/i, 'ask', 'Borrado recursivo de archivos.'],
  [/\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f|checkout\s+--\s|checkout\s+\.\s*$|restore\s+(--staged\s+)?\.|stash\s+(drop|clear)|branch\s+-D|rebase|filter-branch|filter-repo)/i, 'ask', 'Comando de git que puede perder cambios o reescribir la historia.'],
  [/\bgit\s+push\b/i, 'ask', 'Subir commits a GitHub.'],
  [/\bsupabase\s+(db\s+push|link|db\s+reset\s+.*(--linked|--db-url)|migration\s+repair|secrets\s+(set|unset)|functions\s+deploy)/i, 'ask', 'Operación sobre un proyecto de Supabase remoto.'],
  [/\b(eas|eas-cli(@\S+)?)\s+(submit|update|build\b.*--profile\s+production|secret|env:)/i, 'ask', 'Publicar o cambiar secretos/builds en EAS.'],
  [/\bnpm\s+publish\b/i, 'ask', 'Publicar un paquete en npm.'],
  [/\b(cat|type|less|more|head|tail|Get-Content|gc|grep|rg|findstr|Select-String|source|\.)\s+[^|;&]*\.env(?!\.example)\b/i, 'ask', 'Leer .env puede exponer secretos en la conversación.'],
  [/\b(printenv|env)\s*$|\bGet-ChildItem\s+env:|\bdir\s+env:|\bset\s*$/i, 'ask', 'Listar todas las variables de entorno puede exponer secretos.'],
];

// Texto que se EJECUTA aunque esté entre comillas o en un heredoc: ahí se revisa todo.
const INTERPRETER =
  /\b(bash|sh|zsh|dash|pwsh|powershell|cmd)(\.exe)?\b[^|;&]*\s(-c|-Command|\/c)\b|\b(eval|iex|Invoke-Expression|source)\b|\b(node|python3?|deno|bun|ruby|perl)\b[^|;&]*\s(-e|-c|-p|--eval)\b/i;
const HEREDOC_TO_INTERPRETER =
  /\b(bash|sh|zsh|pwsh|powershell|node|python3?|deno|bun|ruby|perl|psql|eval|source)\b[^\n]*<<|<<[^\n]*\|\s*(bash|sh|zsh|node|python3?)\b/i;

// Saca el cuerpo de los heredocs (texto que se escribe en un archivo, no que se ejecuta).
function stripHeredocs(cmd) {
  return cmd.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, (m) => {
    const header = m.split('\n')[0];
    return `${header}\n`;
  });
}

// Comillas: si el contenido no tiene espacios (un path o un argumento suelto, ej. ".env") se conserva;
// si tiene espacios (un mensaje de commit, texto) se descarta.
function stripQuoted(cmd) {
  return cmd
    .replace(/@'[\s\S]*?'@|@"[\s\S]*?"@/g, '""') // here-strings de PowerShell
    .replace(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g, (_m, dq, sq) => {
      const inner = dq ?? sq ?? '';
      return /\s/.test(inner) ? '""' : inner;
    });
}

function sanitize(command) {
  if (INTERPRETER.test(command) || HEREDOC_TO_INTERPRETER.test(command)) return command;
  return stripQuoted(stripHeredocs(command));
}

function checkCommand(command) {
  if (!command) return;
  const visible = sanitize(command);
  for (const [re, decision, reason] of COMMAND_RULES) {
    if (re.test(visible)) decide(decision, `${reason}\nComando: ${command}`);
  }
  if (PROTECTED_IN_CMD.test(visible) && WRITE_IN_CMD.test(visible)) {
    decide('ask', `El comando parece modificar un archivo protegido (CLAUDE.md, AGENTS.md o .claude/). Solo con tu aprobación.\nComando: ${command}`);
  }
}

// ---------- main ----------

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let input;
  try {
    input = JSON.parse(raw || '{}');
  } catch {
    process.exit(0);
  }
  const tool = input.tool_name || '';
  const ti = input.tool_input || {};
  try {
    if (tool === 'Bash' || tool === 'PowerShell') {
      checkCommand(ti.command);
    } else if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Read'].includes(tool)) {
      const rel = toRelative(ti.file_path || ti.notebook_path);
      const content =
        ti.content ?? ti.new_string ?? ti.new_source ?? (ti.edits || []).map((e) => e.new_string).join('\n');
      checkFile(tool, rel, content);
    }
  } catch {
    // un error del hook no debe bloquear el trabajo
  }
  process.exit(0);
});

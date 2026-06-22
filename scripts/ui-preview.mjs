// Visuelle Selbst-Verifikation (Slice 2+4): erzeugt ON-DEMAND einen Screenshot, WIE die App auf einem
// bestimmten (Self-Steering-)Branch aussieht — ohne den Arbeitsbaum des Nutzers anzufassen und ohne den
// autonomen Loop zu verlangsamen. Ablauf: frischer Worktree auf dem Branch (INNERHALB des Repos, damit
// node_modules per Auflösung-nach-oben gefunden wird → keine OS-spezifische Junction) → bauen → schießen
// (über `ui-shot.mjs --app`) → PNG-Pfade als JSON auf stdout → Worktree wieder entfernen.
//
// Lauf:  node scripts/ui-preview.mjs --branch <branch> [--repo <dir>] [--out <dir>]
// Ausgabe (stdout, letzte Zeile): {"shots":[{"name":"dashboard","path":"…png"}, …]}  bzw. {"error":"…"}
// Exit 0 = mindestens ein PNG, 1 = Fehler. Best-effort-Aufräumen im finally.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function arg(name) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null
}
function fail(msg) {
  process.stdout.write(JSON.stringify({ error: msg }) + '\n')
  process.exit(1)
}

const branch = arg('--branch')
if (!branch) fail('--branch <branch> fehlt')
const repo = arg('--repo') || root
const outDir = arg('--out') || mkdtempSync(join(tmpdir(), 'cgp-preview-out-'))

// git-Helfer (Args-Array → keine Shell-Injektion).
function git(args, cwd = repo) {
  return spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' })
}

// Worktree INNERHALB des Repos (gitignored: .preview-wt/) → Build findet node_modules über die
// Verzeichnis-Auflösung nach oben (kein Junction/Symlink, keine OS-Weiche im Skript nötig).
const wt = join(repo, '.preview-wt')

function cleanup() {
  git(['worktree', 'remove', '--force', wt])
  git(['worktree', 'prune'])
  try {
    rmSync(wt, { recursive: true, force: true })
  } catch {
    /* Rest unkritisch (gitignored) */
  }
}

// Stale-Rest abräumen, dann frischen Worktree auf dem existierenden Branch (kein -b) auschecken.
git(['worktree', 'prune'])
cleanup()
const verify = git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])
if (verify.status !== 0) fail(`Branch nicht vorhanden: ${branch}`)
const add = git(['worktree', 'add', wt, branch])
if (add.status !== 0) fail('git worktree add fehlgeschlagen: ' + (add.stderr || add.stdout).trim())

try {
  // 1) Branch-Stand bauen (electron-vite → .preview-wt/out). npm via Shell (npm.cmd-Auflösung auf Windows).
  const build = spawnSync('npm', ['run', 'build'], { cwd: wt, encoding: 'utf8', shell: true })
  if (build.status !== 0) {
    fail('Build des Branch-Stands fehlgeschlagen: ' + (build.stderr || build.stdout || '').slice(-800).trim())
  }
  // 2) Schießen über ui-shot.mjs --app <worktree>. process.execPath + ELECTRON_RUN_AS_NODE → läuft sowohl
  //    unter echtem node (manueller Lauf) als auch unter electron-as-node (vom Main-Prozess gespawnt).
  const shot = spawnSync(
    process.execPath,
    [join(root, 'scripts', 'ui-shot.mjs'), '--app', wt, '--out', outDir],
    { cwd: root, encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }
  )
  if (shot.status !== 0) {
    fail('Screenshot fehlgeschlagen: ' + (shot.stderr || shot.stdout || '').slice(-800).trim())
  }
  const shots = readdirSync(outDir)
    .filter((f) => f.endsWith('.png'))
    .map((f) => ({ name: f.replace(/\.png$/, ''), path: join(outDir, f) }))
  if (shots.length === 0) fail('Kein Screenshot erzeugt.')
  process.stdout.write(JSON.stringify({ shots }) + '\n')
} finally {
  cleanup()
}
process.exit(existsSync(outDir) && readdirSync(outDir).some((f) => f.endsWith('.png')) ? 0 : 1)

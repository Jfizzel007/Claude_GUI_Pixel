// 7.25b/2: Baut das Headless-Self-Steering-CLI (src/main/selfsteer-cli.ts) zu einem eigenständigen
// Node-Bundle out/cli/selfsteer-cli.cjs. Eigener vite-SSR-Build (NICHT electron-vite) — kein Electron
// im Graph (geprüft). Node-Builtins + das ESM-only Agent-SDK bleiben extern (agent.ts lädt es per
// dynamischem import()); alle internen Module werden gebündelt → ein einziger lauffähiger CJS-Einstieg.
import { build } from 'vite'
import { builtinModules } from 'node:module'

const externals = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => 'node:' + m),
  '@anthropic-ai/claude-agent-sdk'
])

await build({
  configFile: false,
  logLevel: 'info',
  build: {
    outDir: 'out/cli',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    ssr: 'src/main/selfsteer-cli.ts',
    rollupOptions: {
      output: { format: 'cjs', entryFileNames: 'selfsteer-cli.cjs' },
      external: (id) => externals.has(id) || id.startsWith('node:')
    }
  },
  ssr: { noExternal: true }
})

process.stdout.write('✓ CLI gebaut: out/cli/selfsteer-cli.cjs\n')

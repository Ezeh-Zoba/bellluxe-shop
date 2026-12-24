// Runs every tests/*.test.ts with node:test through tsx. Node 20 has no glob support in `--test`,
// and the Windows shell does not expand one either, so the files are listed here.
import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const files = readdirSync('tests').filter(f => f.endsWith('.test.ts')).map(f => `tests/${f}`)
if (!files.length) { console.error('No tests found in tests/'); process.exit(1) }
const r = spawnSync('pnpm', ['dlx', 'tsx', '--test', ...files], { stdio: 'inherit', shell: true })
process.exit(r.status ?? 1)

import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const directory = new URL('../public/gaze-assets/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', directory)))
const sdk = JSON.parse(readFileSync(new URL('../node_modules/@mediapipe/tasks-vision/package.json', import.meta.url)))
if (sdk.version !== manifest.sdkVersion) throw Error('SDK and local assets must use the same pinned version')
for (const file of manifest.files) {
  const path = new URL(file.path, directory)
  const bytes = readFileSync(path)
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (hash !== file.sha256 || bytes.length !== file.bytes) throw Error(`Asset integrity mismatch: ${fileURLToPath(path)}`)
  if (file.path.startsWith('wasm/')) {
    const packaged = readFileSync(new URL(`../node_modules/@mediapipe/tasks-vision/${file.path}`, import.meta.url))
    if (!bytes.equals(packaged)) throw Error(`Asset does not match installed SDK: ${file.path}`)
  }
}
console.log(`Verified ${manifest.files.length} local asset hashes and SDK ${sdk.version}.`)

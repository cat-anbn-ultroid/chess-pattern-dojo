import fs from 'node:fs';
import path from 'node:path';

const binDir = path.resolve('node_modules/stockfish/bin');
const outDir = path.resolve('public/stockfish');

try {
  if (!fs.existsSync(binDir)) {
    console.log('[stockfish] bin directory not found, skipping copy.');
    process.exit(0);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs.readdirSync(binDir);
  const jsFile = files.find((f) => /lite-single\.js$/i.test(f)) || files.find((f) => /single\.js$/i.test(f));
  if (!jsFile) {
    console.log('[stockfish] No lite-single JS build found in', binDir);
    process.exit(0);
  }
  const baseName = jsFile.replace(/\.js$/i, '');
  const wasmFile = files.find((f) => f === `${baseName}.wasm`);

  fs.copyFileSync(path.join(binDir, jsFile), path.join(outDir, jsFile));
  if (wasmFile) {
    fs.copyFileSync(path.join(binDir, wasmFile), path.join(outDir, wasmFile));
  }
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify({ workerFile: `/stockfish/${jsFile}` }, null, 2)
  );
  console.log(`[stockfish] Copied ${jsFile}${wasmFile ? ' + ' + wasmFile : ''} to public/stockfish/`);
} catch (err) {
  console.warn('[stockfish] Copy warning (non-fatal):', err.message);
}

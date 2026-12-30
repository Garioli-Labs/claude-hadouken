#!/usr/bin/env node
// Compila zed/extensao e grava zed/extensao.wasm.gz, o que vai no plugin.
// Precisa do Rust com o alvo wasm32-wasip2. Os caminhos deste computador saem do
// arquivo: o repositório é público.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const zed = fileURLToPath(new URL('../zed/', import.meta.url));
const pasta = path.join(zed, 'extensao');
const cargo = process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo');
const rustc = execFileSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).trim();
const trocas = [[os.homedir(), '/home'], [cargo, '/cargo'], [rustc, '/rust'], [pasta, '/hadouken']];
execFileSync('cargo', ['build', '--release', '--locked', '--target', 'wasm32-wasip2'], {
  cwd: pasta,
  stdio: 'inherit',
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: trocas.map(([de, para]) => `--remap-path-prefix=${de}=${para}`).join('\x1f') },
});
const wasm = fs.readFileSync(path.join(pasta, 'target', 'wasm32-wasip2', 'release', 'claude_hadouken.wasm'));
const gz = zlib.gzipSync(wasm, { level: 9 });
gz[9] = 255; // o byte do sistema: o mesmo arquivo em qualquer um
fs.writeFileSync(path.join(zed, 'extensao.wasm.gz'), gz);
console.log(`zed/extensao.wasm.gz: ${gz.length} bytes`);

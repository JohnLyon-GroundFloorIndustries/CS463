#!/usr/bin/env node
// encrypt.mjs: lock a private HTML page behind a passphrase so the result is safe to host publicly.
//
//   node encrypt.mjs <input.html> [output.html]
//
// The passphrase comes from the QBANK_PASSPHRASE environment variable, or from a prompt if that
// is not set. It is never written to disk and never placed in the output file.
//
// The output is the unlock page (unlock-template.html) with four values filled in: the salt, the
// IV and the iteration count (all public, not secret) and the ciphertext (unreadable without the key).

import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { subtle } = webcrypto; // the same Web Crypto API the browser uses to unlock

// How many times PBKDF2 repeats its hash. Every passphrase guess costs this much work: for you
// once (about a second), for an attacker once per guess.
const ITERATIONS = 600_000;
const SALT_BYTES = 16; // random and public: makes this file's key differ from any other file's
const IV_BYTES = 12;   // random and public: the starting value AES-GCM needs, new on every build

const here = dirname(fileURLToPath(import.meta.url));
const [inputPath, outputPath = join(here, 'index.html')] = process.argv.slice(2);
if (!inputPath) {
  console.error('usage: node encrypt.mjs <input.html> [output.html]');
  process.exit(1);
}

async function readPassphrase() {
  if (process.env.QBANK_PASSPHRASE) return process.env.QBANK_PASSPHRASE;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const answer = await rl.question('Passphrase (shown as you type): ');
  rl.close();
  return answer;
}

// passphrase + salt -> 256-bit AES key. The unlock page runs this same derivation.
async function deriveKey(passphrase, salt, usage) {
  const material = await subtle.importKey(
    'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

const toBase64 = (bytes) => Buffer.from(bytes).toString('base64');

const passphrase = await readPassphrase();
if (!passphrase) {
  console.error('No passphrase given.');
  process.exit(1);
}

const plaintext = readFileSync(inputPath); // the private page, as raw bytes
const salt = webcrypto.getRandomValues(new Uint8Array(SALT_BYTES));
const iv = webcrypto.getRandomValues(new Uint8Array(IV_BYTES));

// AES-GCM scrambles the bytes and appends a 16-byte tag. A wrong key or a single changed byte
// makes the tag check fail, so decryption refuses instead of returning garbage.
const key = await deriveKey(passphrase, salt, 'encrypt');
const ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));

// Round-trip check: decrypt what was just made and confirm it is byte-for-byte the input.
const checkKey = await deriveKey(passphrase, salt, 'decrypt');
const check = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv }, checkKey, ciphertext));
if (Buffer.compare(check, plaintext) !== 0) {
  console.error('Round-trip check FAILED; nothing written.');
  process.exit(1);
}

const template = readFileSync(join(here, 'unlock-template.html'), 'utf8');
const values = {
  ITERATIONS: String(ITERATIONS),
  SALT: toBase64(salt),
  IV: toBase64(iv),
  CIPHERTEXT: toBase64(ciphertext),
};
const page = template.replace(/\{\{(ITERATIONS|SALT|IV|CIPHERTEXT)\}\}/g, (_, name) => values[name]);
writeFileSync(outputPath, page);

console.log(`Encrypted ${plaintext.length} bytes -> ${outputPath} (${Buffer.byteLength(page)} bytes). Round-trip check passed.`);

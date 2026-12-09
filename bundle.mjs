#!/usr/bin/env node
// bundle.mjs: put the question bank page and its questions into one readable HTML file.
//
//   node bundle.mjs <page.html> <questions.json> <output.html>
//
// The page normally loads questions.json as a separate file. A hosted copy that is locked with a
// passphrase has to be a single file, so this script places the questions inside the page, in a
// <script id="qdata"> block that the page looks for first. The output is still readable: run
// encrypt.mjs on it next, and never commit it to this repo.

import { readFileSync, writeFileSync } from 'node:fs';

const [pagePath, questionsPath, outputPath] = process.argv.slice(2);
if (!pagePath || !questionsPath || !outputPath) {
  console.error('usage: node bundle.mjs <page.html> <questions.json> <output.html>');
  process.exit(1);
}

const page = readFileSync(pagePath, 'utf8');
const questions = JSON.parse(readFileSync(questionsPath, 'utf8')); // fails here if the file is not valid JSON

// The page's own code starts at its first <script> tag. The questions go just before it.
const marker = '\n<script>\n';
const at = page.indexOf(marker);
if (at < 0 || page.includes('id="qdata"')) {
  console.error('This page has no place for the questions, or already contains them.');
  process.exit(1);
}

// Inside a <script> block the browser stops at the first "</script", so every "<" in the data is
// written as its JSON escape <. JSON.parse turns it back into "<" when the page loads.
const data = JSON.stringify(questions).replace(/</g, '\\u003c');
const bundled =
  page.slice(0, at) + `\n<script id="qdata" type="application/json">${data}</script>` + page.slice(at);

writeFileSync(outputPath, bundled);
console.log(`Bundled ${questions.length} questions into ${outputPath} (${Buffer.byteLength(bundled)} bytes).`);

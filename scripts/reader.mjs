import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Mozilla's PDF reader, shipped as two unbundled files. LatchFill hands it the
// bytes of a file the user picked, so its loaders for remote addresses are
// turned off here. The content security policy blocks connections as well.
const source = 'node_modules/pdfjs-dist/legacy/build/';
const removals = [
  [/\b(await|return) fetch\(/g, '$1 Promise.reject('],
  [/\bnew XMLHttpRequest\b/g, 'null'],
];

function offline(text) {
  let count = 0;
  for (const [call, instead] of removals) {
    text = text.replace(call, (...match) => { count++; return instead.replace('$1', match[1]); });
  }
  return { text, count };
}

/** Every reader file by its path in the package. A changed library fails here first. */
export function readerFiles(root = '.') {
  const files = {};
  for (const [path, name, expected] of [['pdf/reader.mjs', 'pdf.min.mjs', 4], ['pdf/worker.mjs', 'pdf.worker.min.mjs', 2]]) {
    const { text, count } = offline(readFileSync(`${root}/${source}${name}`, 'utf8'));
    assert.equal(count, expected, 'Review the network calls in ' + name);
    // What remains are method names, such as the reader's own object lookup.
    assert.doesNotMatch(text, /(?:^|[^.\w$}])fetch\((?!e(?:,t=!1)?\)\{|\{kind:)|\b(?:window|self|globalThis)\.fetch\b/, 'Unexpected network call in ' + name);
    assert.doesNotMatch(text, /\b(?:sendBeacon|WebSocket|EventSource|importScripts|eval)\s*\(|\bnew (?:Function|WebSocket|EventSource|XMLHttpRequest)\b/, 'Unexpected call in ' + name);
    files[path] = text;
  }
  return files;
}

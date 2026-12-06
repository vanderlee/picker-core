'use strict';

const {execFileSync} = require('node:child_process');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

const [picker, checkout] = process.argv.slice(2);
if (picker !== 'fontpicker' || !checkout) {
    throw new Error('Usage: node scripts/sync.js fontpicker <picker checkout>');
}

const core = resolve(__dirname, '..');
const revision = execFileSync('git', ['-C', core, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const file = 'fontpicker.js';
const indent = '    ';
const runtime = execFileSync('git', ['-C', core, 'show', revision + ':index.js'], {encoding: 'utf8'});
const from = runtime.indexOf(indent + '// popup\n');
const to = runtime.indexOf(indent + '// interaction\n', from);
if (from < 0 || to < 0) throw new Error('Missing Picker Core popup sections');
const source = runtime.slice(from, to).trimEnd();

const output = resolve(checkout, file);
const current = readFileSync(output, 'utf8');
const newline = current.includes('\r\n') ? '\r\n' : '\n';
const start = indent + '// BEGIN GENERATED PICKER CORE';
const end = indent + '// END GENERATED PICKER CORE';
const startIndex = current.indexOf(start);
const endIndex = current.indexOf(end);
if (startIndex < 0 || endIndex <= startIndex) throw new Error('Missing Picker Core markers in ' + file);

const code = source.split('\n');
const bundle = [start, indent + '// Source: vanderlee/picker-core @ ' + revision, ...code, ''].join(newline);
writeFileSync(output, current.slice(0, startIndex) + bundle + current.slice(endIndex));

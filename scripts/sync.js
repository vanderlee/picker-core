'use strict';

const {execFileSync} = require('node:child_process');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

const targets = {
    colorpicker: {file: 'colorpicker.js', indent: '    ', modules: ['layout.js', 'popup.js', 'observe-position.js', 'interaction.js', 'parts.js', 'dialog.js']},
    fontpicker: {file: 'fontpicker.js', indent: '    ', modules: ['popup.js', 'observe-position.js']}
};
const [picker, checkout] = process.argv.slice(2);
if (!Object.hasOwn(targets, picker) || !checkout) {
    throw new Error('Usage: node scripts/sync.js <colorpicker|fontpicker> <picker checkout>');
}

const core = resolve(__dirname, '..');
const git = (...args) => execFileSync('git', ['-C', core, ...args], {encoding: 'utf8'});
const revision = git('rev-parse', 'HEAD').trim();
const {file, indent, modules} = targets[picker];
const source = modules.map(name => {
    const code = git('show', revision + ':' + name);
    const match = /^([^\n]+\n)'use strict';\n\n([\s\S]+)\n\nmodule\.exports = \{[^\n]+\};\n$/.exec(code);
    if (!match) throw new Error('Unexpected Picker Core module format: ' + name);
    return match[1] + match[2].replace(/^(?:const \{[^\n]+\} = require\('\.\/[^']+'\);\n)+\n/m, '');
}).join('\n\n');

const output = resolve(checkout, file);
const current = readFileSync(output, 'utf8');
const newline = current.includes('\r\n') ? '\r\n' : '\n';
const start = indent + '// BEGIN GENERATED PICKER CORE';
const end = indent + '// END GENERATED PICKER CORE';
const startIndex = current.indexOf(start);
const endIndex = current.indexOf(end);
if (startIndex < 0 || endIndex <= startIndex) throw new Error('Missing Picker Core markers in ' + file);

const code = source.split('\n').map(line => line && indent + line);
const bundle = [start, indent + '// Source: vanderlee/picker-core @ ' + revision, ...code, ''].join(newline);
writeFileSync(output, current.slice(0, startIndex) + bundle + current.slice(endIndex));

import * as fs from 'node:fs';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { mj } from './mj.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPMATH_SVGB_RE = /src="https:\/\/i\.upmath\.me\/svgb\/([A-Za-z0-9_-]+)"/g;

const decodeBase64Url = (text) => Buffer.from(
  text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - text.length % 4) % 4),
  'base64'
);

const decodeUpmathPayload = (compressed) => inflateRawSync(
  decodeBase64Url(compressed)
).toString();

const renderMath = (math) => mj(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>mathjax-img test</title></head>
<body>
\\[
${math}
\\]
</body>
</html>`);

const getUpmathPayloads = (html) => Array.from(
  html.matchAll(UPMATH_SVGB_RE),
  (match) => decodeUpmathPayload(match[1])
);

const assertTikzRendersToPayload = (tikz, message) => {
  const output = renderMath(tikz);
  assert.doesNotMatch(output, /data-mjx-error=/, `${message}: should not error`);
  assert.deepEqual(getUpmathPayloads(output), [tikz], message);
};

const theBigString = fs.readFileSync(__dirname +'/mathjax-img.html').toString();
const output = mj(theBigString);
const tikzLatex = '\\begin{tikzpicture}[domain=0:2]\n' +
  '  \\draw[->] (0,0) -- (1,1);\n' +
  '\\end{tikzpicture}';

assert.match(output, /src="test\.svg"/, 'the \\img macro should render an image');
assert.deepEqual(
  getUpmathPayloads(output),
  [tikzLatex],
  'tikzpicture environments should render through deflate-compressed Upmath SVGb URLs'
);

assert.match(
  renderMath('\\begin{tikzpicture}\n  \\draw (0,0) -- (1,1);'),
  /data-mjx-error="Missing \\end\{tikzpicture\} for \\begin\{tikzpicture\}"/,
  'a missing \\end{tikzpicture} should report a TeX parse error'
);

assertTikzRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  \\draw (0,0) -- (1,1);\n' +
  '  \\begin{tikzpicture}\n' +
  '    \\draw (0,0) circle (1);\n' +
  '  \\end{tikzpicture}\n' +
  '\\end{tikzpicture}',
  'nested tikzpicture environments should be included in the same payload'
);

assertTikzRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  % \\end{tikzpicture}\n' +
  '  \\draw (0,0) -- (1,1);\n' +
  '\\end{tikzpicture}',
  'commented fake \\end{tikzpicture} tokens should be ignored'
);

assertTikzRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  \\node {escaped \\% percent}; \\end{tikzpicture}',
  'escaped percent signs should not start comments'
);

const largeTikz = '\\begin{tikzpicture}\n' +
  Array.from(
    { length: 1000 },
    (_, i) => `  \\draw (${i},0) -- (${i},1);`
  ).join('\n') +
  '\n\\end{tikzpicture}';
assertTikzRendersToPayload(
  largeTikz,
  'very large tikzpicture payloads should round-trip through the compressed URL'
);

assertTikzRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  \\node {函数 αβγ 😀};\n' +
  '\\end{tikzpicture}',
  'Unicode TikZ content should round-trip through UTF-8 compression'
);

fs.writeFileSync(__dirname+'/mathjax-img-output.html', output);

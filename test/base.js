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

const assertRendersToPayload = (latex, message) => {
  const output = renderMath(latex);
  assert.doesNotMatch(output, /data-mjx-error=/, `${message}: should not error`);
  assert.deepEqual(getUpmathPayloads(output), [latex], message);
};

// The TeX tokenizer eats the space after a control word (e.g. \tikz\fill);
// compare against the payload as it will actually be sent.
const assertRendersToPayloadApprox = (input, payload, message) => {
  const output = renderMath(input);
  assert.doesNotMatch(output, /data-mjx-error=/, `${message}: should not error`);
  assert.deepEqual(getUpmathPayloads(output), [payload], message);
};

const theBigString = fs.readFileSync(__dirname +'/mathjax-img.html').toString();
const output = mj(theBigString);
const tikzLatex = '\\begin{tikzpicture}[domain=0:2]\n' +
  '  \\draw[->] (0,0) -- (1,1);\n' +
  '\\end{tikzpicture}';
const xymatrixLatex = '\\xymatrix{\n' +
  '  A \\ar[r]^f \\ar[d]_g & B \\ar[d]^{g\'} \\\\\n' +
  '  D \\ar[r]_{f\'} & C\n' +
  '}';
const xyLatex = '\\begin{xy}\n' +
  '  (0,0)*+{A}; (20,0)*+{B} **\\dir{-} ?>*\\dir{>}\n' +
  '\\end{xy}';
const tikzcdLatex = '\\begin{tikzcd}[ampersand replacement=\\&] A \\oplus B \\ar[r, "{\\begin{pmatrix} e & f \\\\ g & h \\end{pmatrix}}"] \\& C \\oplus D \\end{tikzcd}';
const tikzInlineLatex = '\\tikz\\fill[orange] (1ex,1ex) circle [radius=1ex];';

assert.match(output, /src="test\.svg"/, 'the \\img macro should render an image');
assert.deepEqual(
  getUpmathPayloads(output),
  [tikzLatex, xymatrixLatex, xyLatex, tikzcdLatex, tikzInlineLatex],
  'tikzpicture, tikzcd, and xy-pic diagrams should render through deflate-compressed Upmath SVGb URLs'
);

assert.match(
  renderMath('\\begin{tikzpicture}\n  \\draw (0,0) -- (1,1);'),
  /data-mjx-error="Missing \\end\{tikzpicture\} for \\begin\{tikzpicture\}"/,
  'a missing \\end{tikzpicture} should report a TeX parse error'
);

assertRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  \\draw (0,0) -- (1,1);\n' +
  '  \\begin{tikzpicture}\n' +
  '    \\draw (0,0) circle (1);\n' +
  '  \\end{tikzpicture}\n' +
  '\\end{tikzpicture}',
  'nested tikzpicture environments should be included in the same payload'
);

assertRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  % \\end{tikzpicture}\n' +
  '  \\draw (0,0) -- (1,1);\n' +
  '\\end{tikzpicture}',
  'commented fake \\end{tikzpicture} tokens should be ignored'
);

assertRendersToPayload(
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
assertRendersToPayload(
  largeTikz,
  'very large tikzpicture payloads should round-trip through the compressed URL'
);

assertRendersToPayload(
  '\\begin{tikzpicture}\n' +
  '  \\node {函数 αβγ 😀};\n' +
  '\\end{tikzpicture}',
  'Unicode TikZ content should round-trip through UTF-8 compression'
);

assertRendersToPayload(
  xymatrixLatex,
  '\\xymatrix should render through Upmath SVGb URLs'
);

assertRendersToPayload(
  '\\xymatrix@C=1pc{ A \\ar[r] & B }',
  '\\xymatrix modifiers before the braces should be preserved in the payload'
);

assertRendersToPayload(
  '\\xymatrix{\n' +
  '  % } fake closing brace in a comment\n' +
  '  A \\ar[r] & B\n' +
  '}',
  'commented fake closing braces in \\xymatrix should be ignored'
);

assertRendersToPayload(
  '\\xymatrix{ A \\ar[r]^{\\text{\\{x\\}}} & B }',
  'escaped braces in \\xymatrix arguments should be ignored'
);

assertRendersToPayload(
  '\\xymatrix{ A \\ar[r]^{\\%} & B }',
  'escaped percent signs in \\xymatrix should not start comments'
);

assertRendersToPayload(
  '\\xymatrix{ \\xymatrix{ A & B } \\ar[r] & C }',
  'nested \\xymatrix calls should be included in the same payload'
);

assert.match(
  renderMath('\\xymatrix'),
  /data-mjx-error="Missing \{ for \\xymatrix"/,
  'a \\xymatrix without braces should report a TeX parse error'
);

assert.match(
  renderMath('\\xymatrix{ A % } \\ar[r] & B'),
  /data-mjx-error="Missing \} for \\xymatrix"/,
  'a \\xymatrix argument closed only in a comment should report a TeX parse error'
);

assert.match(
  renderMath('\\xymatrix A } B'),
  /data-mjx-error="Missing \{ for \\xymatrix"/,
  'a stray closing brace in \\xymatrix should report a TeX parse error'
);

assertRendersToPayload(
  tikzcdLatex,
  'tikzcd environments with ampersand replacement should render through Upmath SVGb URLs'
);

assertRendersToPayload(
  '\\begin{tikzcd}\n' +
  '  % \\end{tikzcd}\n' +
  '  A \\ar[r] & B\n' +
  '\\end{tikzcd}',
  'commented fake \\end{tikzcd} tokens should be ignored'
);

assert.match(
  renderMath('\\begin{tikzcd}\n  A \\ar[r] & B'),
  /data-mjx-error="Missing \\end\{tikzcd\} for \\begin\{tikzcd\}"/,
  'a missing \\end{tikzcd} should report a TeX parse error'
);

assertRendersToPayload(
  '\\begin{tikzcd}\n' +
  '  \\begin{tikzcd} A \\ar[r] & B \\end{tikzcd} \ar[d] & C\n' +
  '\\end{tikzcd}',
  'nested tikzcd environments should be included in the same payload'
);

assertRendersToPayloadApprox(
  '\\tikz \\fill[orange] (1ex,1ex) circle [radius=1ex];',
  '\\tikz\\fill[orange] (1ex,1ex) circle [radius=1ex];',
  'inline \\tikz short form should render through Upmath SVGb URLs'
);

assertRendersToPayload(
  '\\tikz{\\fill[orange] (1ex,1ex) circle [radius=1ex];}',
  'inline \\tikz with braced argument should render through Upmath SVGb URLs'
);

assertRendersToPayload(
  '\\tikz[scale=2]{\\draw (0,0) -- (1,1);}',
  'inline \\tikz with options and braces should render through Upmath SVGb URLs'
);

assertRendersToPayload(
  '\\tikz[>=stealth] \\draw[->] (0,0) -- (1,1);',
  'inline \\tikz with options and unbraced path should render through Upmath SVGb URLs'
);

assertRendersToPayloadApprox(
  '\\tikz \\node {a;b};',
  '\\tikz\\node {a;b};',
  'semicolons inside braces should not end inline \\tikz arguments'
);

assertRendersToPayloadApprox(
  '\\tikz \\draw (0,0) \\; -- (1,1);',
  '\\tikz\\draw (0,0) \\; -- (1,1);',
  'escaped semicolons should not end inline \\tikz arguments'
);

assert.match(
  renderMath('\\tikz \\draw (0,0) -- (1,1)'),
  /data-mjx-error="Missing ; for \\tikz"/,
  'an inline \\tikz without terminating semicolon should report a TeX parse error'
);

assert.match(
  renderMath('\\tikz[scale=2'),
  /data-mjx-error="Missing closing bracket for \\tikz"/,
  'an inline \\tikz with unclosed options should report a TeX parse error'
);

assert.match(
  renderMath('\\tikz'),
  /data-mjx-error="Missing argument for \\tikz"/,
  'a \\tikz without argument should report a TeX parse error'
);

assertRendersToPayload(
  xyLatex,
  'xy environments should render through Upmath SVGb URLs'
);

assert.match(
  renderMath('\\begin{xy}\n  (0,0)*+{A};'),
  /data-mjx-error="Missing \\end\{xy\} for \\begin\{xy\}"/,
  'a missing \\end{xy} should report a TeX parse error'
);

assertRendersToPayload(
  '\\begin{xy}\n' +
  '  % \\end{xy}\n' +
  '  (0,0)*+{A}; (20,0)*+{B}\n' +
  '\\end{xy}',
  'commented fake \\end{xy} tokens should be ignored'
);

fs.writeFileSync(__dirname+'/mathjax-img-output.html', output);

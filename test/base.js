import * as fs from 'node:fs';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { mj } from './mj.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const theBigString = fs.readFileSync(__dirname +'/mathjax-img.html').toString();
const output = mj(theBigString);
const tikzLatex = '\\begin{tikzpicture}[domain=0:2]\n' +
  '  \\draw[->] (0,0) -- (1,1);\n' +
  '\\end{tikzpicture}';

const decodeBase64Url = (text) => Buffer.from(
  text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - text.length % 4) % 4),
  'base64'
);

assert.match(output, /src="test\.svg"/, 'the \\img macro should render an image');
const [, compressedTikz] = output.match(
  /src="https:\/\/i\.upmath\.me\/svgb\/([A-Za-z0-9_-]+)"/
) || [];
assert.ok(compressedTikz, 'tikzpicture environments should render through Upmath SVGb URLs');
assert.equal(
  inflateRawSync(decodeBase64Url(compressedTikz)).toString(),
  tikzLatex,
  'the TikZ options and body should be deflate-compressed into the Upmath URL'
);

fs.writeFileSync(__dirname+'/mathjax-img-output.html', output);

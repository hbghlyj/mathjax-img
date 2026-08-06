import * as fs from 'node:fs';
import assert from 'node:assert/strict';
import { mj } from './mj.js';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const theBigString = fs.readFileSync(__dirname +'/mathjax-img.html').toString();
const output = mj(theBigString);

assert.match(output, /src="test\.svg"/, 'the \\img macro should render an image');
assert.match(
  output,
  /https:\/\/i\.upmath\.me\/svg\/%5Cbegin%7Btikzpicture%7D/,
  'tikzpicture environments should render through Upmath SVG URLs'
);
assert.match(
  output,
  /%5Bdomain%3D0%3A2%5D%0A%20%20%5Cdraw%5B-%3E%5D%20\(0%2C0\)%20--%20\(1%2C1\)%3B/,
  'the TikZ options and body should be included in the encoded Upmath URL'
);

fs.writeFileSync(__dirname+'/mathjax-img-output.html', output);

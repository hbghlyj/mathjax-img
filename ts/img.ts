/*************************************************************
 *
 *  Copyright (c) 2023 The MathJax Consortium, krautzource UG
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

/**
 * @fileoverview    Macro to include images and TikZ/xy-pic pictures rendered by Upmath
 *
 * @author dpvc@mathjax.org (Davide P. Cervone)
 * @author peter@krautzource.com (Peter Krautzberger)
 */

import { deflateSync, strToU8 } from "fflate";
import { Configuration } from "@mathjax/src/js/input/tex/Configuration.js";
import ParseMethods from "@mathjax/src/js/input/tex/ParseMethods.js";
import { CommandMap, EnvironmentMap } from "@mathjax/src/js/input/tex/TokenMap.js";
import TexError from "@mathjax/src/js/input/tex/TexError.js";
import type { StackItem } from "@mathjax/src/js/input/tex/StackItem.js";
import TexParser from "@mathjax/src/js/input/tex/TexParser.js";
import { ParseMethod } from "@mathjax/src/js/input/tex/Types.js";

let imgMethods: Record<string, ParseMethod> = {};

const UPMATH_SVGB_URL = "https://i.upmath.me/svgb/";
const BASE64_URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const CheckDimen = function (dimen: string) {
  if (dimen === "") return "";
  if (
    dimen.match(
      /^\s*([-+]?(\.\d+|\d+(\.\d*)?))\s*(pt|em|ex|mu|px|mm|cm|in|pc)\s*$/
    )
  ) {
    return dimen.replace(/ /g, "");
  }
  throw new TexError("BadImageDimen", "Bad dimension for image: %1", dimen);
};

const EscapeRegExp = function (text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const IsEscaped = function (text: string, index: number) {
  let count = 0;
  while (index - count - 1 >= 0 && text.charAt(index - count - 1) === "\\") {
    count++;
  }
  return count % 2 === 1;
};

const IsInComment = function (text: string, index: number) {
  const lineStart = Math.max(
    text.lastIndexOf("\n", index - 1),
    text.lastIndexOf("\r", index - 1)
  ) + 1;
  for (let i = lineStart; i < index; i++) {
    if (text.charAt(i) === "%" && !IsEscaped(text, i)) {
      return true;
    }
  }
  return false;
};

const FindEndEnvironment = function (
  parser: TexParser,
  env: string,
  name: string
) {
  const start = parser.i;
  const environment = EscapeRegExp(env);
  const pattern = new RegExp(
    "\\\\(begin|end)\\s*\\{\\s*" + environment + "\\s*\\}",
    "g"
  );
  let depth = 1;
  let match: RegExpExecArray | null;
  pattern.lastIndex = start;
  while ((match = pattern.exec(parser.string)) !== null) {
    if (IsEscaped(parser.string, match.index) || IsInComment(parser.string, match.index)) {
      continue;
    }
    if (match[1] === "begin") {
      depth++;
      continue;
    }
    depth--;
    if (depth === 0) {
      const body = parser.string.slice(start, match.index);
      parser.i = pattern.lastIndex;
      return body;
    }
  }
  throw new TexError(
    "MissingEndEnvironment",
    "Missing \\end{%1} for %2",
    env,
    name
  );
};

const FindBracedArgument = function (parser: TexParser, name: string) {
  const text = parser.string;
  const start = parser.i;
  let depth = 0;
  let inComment = false;
  for (let i = start; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inComment) {
      if (ch === "\n" || ch === "\r") {
        inComment = false;
      }
      continue;
    }
    if (ch === "\\") {
      i++; // skip the escaped character (e.g. \{, \}, \%, \\)
      continue;
    }
    if (ch === "%") {
      inComment = true;
      continue;
    }
    if (ch === "{") {
      depth++;
      continue;
    }
    if (ch === "}") {
      if (depth === 0) {
        throw new TexError("MissingBrace", "Missing { for %1", name);
      }
      depth--;
      if (depth === 0) {
        const argument = text.slice(start, i + 1);
        parser.i = i + 1;
        return argument;
      }
    }
  }
  if (depth === 0) {
    throw new TexError("MissingBrace", "Missing { for %1", name);
  }
  throw new TexError("MissingBrace", "Missing } for %1", name);
};

const Base64UrlEncode = function (bytes: Uint8Array) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const first = bytes[i];
    const second = bytes[i + 1] || 0;
    const third = bytes[i + 2] || 0;
    result += BASE64_URL_ALPHABET[first >> 2];
    result += BASE64_URL_ALPHABET[((first & 3) << 4) | (second >> 4)];
    if (i + 1 < bytes.length) {
      result += BASE64_URL_ALPHABET[((second & 15) << 2) | (third >> 6)];
    }
    if (i + 2 < bytes.length) {
      result += BASE64_URL_ALPHABET[third & 63];
    }
  }
  return result;
};

const UpmathUrl = function (latex: string) {
  const compressed = deflateSync(strToU8(latex), { level: 9 });
  return UPMATH_SVGB_URL + Base64UrlEncode(compressed);
};

interface def extends Record<string, any> {
  src: string;
  alt?: string;
  valign?: string;
  width?: string;
  height?: string;
}

imgMethods.Img = function (parser: TexParser, name: string) {
  const arg = parser.GetBrackets(name, "");
  const def: def = {
    src: "",
    alt: "",
    valign: "",
    width: "",
    height: "",
  };
  if (arg.match(/[,=]/)) {
    for (const pair of arg.split(/\s*,\s*/)) {
      const [key, ...value] = pair.split(/\s*=\s*/);
      if (!def.hasOwnProperty(key))
        throw new TexError(
          "UnknownKey",
          'Unknown parameter "%1" in %2',
          key,
          name
        );
      def[key] = CheckDimen(value.join("="));
    }
  } else {
    def.valign = CheckDimen(arg);
    def.width = CheckDimen(parser.GetBrackets(name, ""));
    def.height = CheckDimen(parser.GetBrackets(name, ""));
  }
  def.alt = parser.GetBrackets(name, "");
  def.src = parser.GetArgument(name);
  if (!def.valign) delete def.valign;
  if (!def.width) delete def.width;
  if (!def.height) delete def.height;
  if (!def.alt) delete def.alt;
  parser.Push(parser.create("token", "mglyph", def));
};

imgMethods.UpmathEnvironment = function (parser: TexParser, begin: StackItem) {
  const env = begin.getName();
  const body = FindEndEnvironment(parser, env, "\\begin{" + env + "}");
  const latex = "\\begin{" + env + "}" + body + "\\end{" + env + "}";
  const def: def = {
    src: UpmathUrl(latex),
    alt: latex,
  };
  parser.Push(parser.create("token", "mglyph", def));
};

imgMethods.Xymatrix = function (parser: TexParser, name: string) {
  const latex = name + FindBracedArgument(parser, name);
  const def: def = {
    src: UpmathUrl(latex),
    alt: latex,
  };
  parser.Push(parser.create("token", "mglyph", def));
};

new CommandMap("img", { img: "Img", xymatrix: "Xymatrix" }, imgMethods);
new EnvironmentMap("img-environment", ParseMethods.environment, {
  tikzpicture: [imgMethods.UpmathEnvironment, null],
  xy: [imgMethods.UpmathEnvironment, null],
});

export const configuration = Configuration.create("img", {
  handler: { macro: ["img"], environment: ["img-environment"] },
});

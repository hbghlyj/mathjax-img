import { Configuration } from "@mathjax/src/js/input/tex/Configuration.js";
import ParseMethods from "@mathjax/src/js/input/tex/ParseMethods.js";
import { CommandMap, EnvironmentMap } from "@mathjax/src/js/input/tex/TokenMap.js";
import TexError from "@mathjax/src/js/input/tex/TexError.js";
let imgMethods = {};
const UPMATH_SVG_URL = "https://i.upmath.me/svg/";
const CheckDimen = function (dimen) {
    if (dimen === "")
        return "";
    if (dimen.match(/^\s*([-+]?(\.\d+|\d+(\.\d*)?))\s*(pt|em|ex|mu|px|mm|cm|in|pc)\s*$/)) {
        return dimen.replace(/ /g, "");
    }
    throw new TexError("BadImageDimen", "Bad dimension for image: %1", dimen);
};
const EscapeRegExp = function (text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};
const IsEscaped = function (text, index) {
    let count = 0;
    while (index - count - 1 >= 0 && text.charAt(index - count - 1) === "\\") {
        count++;
    }
    return count % 2 === 1;
};
const IsInComment = function (text, index) {
    const lineStart = Math.max(text.lastIndexOf("\n", index - 1), text.lastIndexOf("\r", index - 1)) + 1;
    for (let i = lineStart; i < index; i++) {
        if (text.charAt(i) === "%" && !IsEscaped(text, i)) {
            return true;
        }
    }
    return false;
};
const FindEndEnvironment = function (parser, env, name) {
    const start = parser.i;
    const environment = EscapeRegExp(env);
    const pattern = new RegExp("\\\\(begin|end)\\s*\\{\\s*" + environment + "\\s*\\}", "g");
    let depth = 1;
    let match;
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
    throw new TexError("MissingTikzEnd", "Missing \\end{%1} for %2", env, name);
};
const UpmathUrl = function (latex) {
    return UPMATH_SVG_URL + encodeURIComponent(latex);
};
imgMethods.Img = function (parser, name) {
    const arg = parser.GetBrackets(name, "");
    const def = {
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
                throw new TexError("UnknownKey", 'Unknown parameter "%1" in %2', key, name);
            def[key] = CheckDimen(value.join("="));
        }
    }
    else {
        def.valign = CheckDimen(arg);
        def.width = CheckDimen(parser.GetBrackets(name, ""));
        def.height = CheckDimen(parser.GetBrackets(name, ""));
    }
    def.alt = parser.GetBrackets(name, "");
    def.src = parser.GetArgument(name);
    if (!def.valign)
        delete def.valign;
    if (!def.width)
        delete def.width;
    if (!def.height)
        delete def.height;
    if (!def.alt)
        delete def.alt;
    parser.Push(parser.create("token", "mglyph", def));
};
imgMethods.TikzPicture = function (parser, begin) {
    const env = begin.getName();
    const body = FindEndEnvironment(parser, env, "\\begin{" + env + "}");
    const latex = "\\begin{" + env + "}" + body + "\\end{" + env + "}";
    const def = {
        src: UpmathUrl(latex),
        alt: latex,
    };
    parser.Push(parser.create("token", "mglyph", def));
};
new CommandMap("img", { img: "Img" }, imgMethods);
new EnvironmentMap("img-environment", ParseMethods.environment, {
    tikzpicture: [imgMethods.TikzPicture, null],
});
export const configuration = Configuration.create("img", {
    handler: { macro: ["img"], environment: ["img-environment"] },
});
//# sourceMappingURL=img.js.map
import { deflateSync, strToU8 } from "fflate";
import { Configuration } from "@mathjax/src/js/input/tex/Configuration.js";
import ParseMethods from "@mathjax/src/js/input/tex/ParseMethods.js";
import { CommandMap, EnvironmentMap } from "@mathjax/src/js/input/tex/TokenMap.js";
import TexError from "@mathjax/src/js/input/tex/TexError.js";
let imgMethods = {};
const UPMATH_SVGB_URL = "https://i.upmath.me/svgb/";
const BASE64_URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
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
const Base64UrlEncode = function (bytes) {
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
const UpmathUrl = function (latex) {
    const compressed = deflateSync(strToU8(latex), { level: 9 });
    return UPMATH_SVGB_URL + Base64UrlEncode(compressed);
};
const UPMATH_SVGB_RE = /\/svgb\/([A-Za-z0-9_-]+)/;
const upmathFetched = new Set();
function upmathPayloadFromUrl(url) {
    const m = url.match(UPMATH_SVGB_RE);
    return m ? m[1] : null;
}
function applyUpmathSizes(url, shiftStr, widthStr, heightStr) {
    if (typeof document === 'undefined')
        return;
    const shift = parseFloat(shiftStr);
    const w = parseFloat(widthStr);
    const h = parseFloat(heightStr);
    if (!(w > 0 && h > 0))
        return;
    const payloadFromMsg = upmathPayloadFromUrl(url);
    const imgs = document.querySelectorAll('mjx-mglyph img, img[src*="upmath.me/svgb/"]');
    imgs.forEach((el) => {
        const img = el;
        const rawSrc = img.getAttribute('src') || '';
        const resolvedSrc = img.src || rawSrc || '';
        const payloadFromImg = upmathPayloadFromUrl(rawSrc) || upmathPayloadFromUrl(resolvedSrc);
        let matches = false;
        if (payloadFromMsg && payloadFromImg) {
            matches = payloadFromMsg === payloadFromImg;
        }
        else {
            matches =
                rawSrc === url ||
                    resolvedSrc === url ||
                    (payloadFromMsg !== null && rawSrc.includes(payloadFromMsg));
        }
        if (!matches)
            return;
        try {
            const style = img.style;
            const curW = style.width;
            const curH = style.height;
            const isAuto = (!curW || curW === '1em') && (!curH || curH === '1em');
            const isAlreadyCorrect = curW === w + 'pt' && curH === h + 'pt';
            if (!isAuto && !isAlreadyCorrect) {
                if (style.opacity === '0') {
                    style.opacity = '1';
                }
                return;
            }
            style.width = w + 'pt';
            style.height = h + 'pt';
            if (!isNaN(shift)) {
                style.verticalAlign = -shift + 'pt';
            }
            if (style.opacity === '0') {
                style.opacity = '1';
            }
        }
        catch (_a) {
        }
    });
}
function applyGenericNaturalSize(img) {
    if (typeof document === 'undefined')
        return;
    const style = img.style;
    if (style.width !== '1em' || style.height !== '1em')
        return;
    const src = img.getAttribute('src') || '';
    if (!src)
        return;
    if (src.includes('upmath.me/svgb/'))
        return;
    const doApply = () => {
        try {
            const nw = img.naturalWidth;
            const nh = img.naturalHeight;
            if (nw > 0 && nh > 0) {
                style.width = nw + 'px';
                style.height = nh + 'px';
                if (style.opacity === '0')
                    style.opacity = '1';
            }
        }
        catch (_a) {
        }
    };
    if (img.complete) {
        doApply();
    }
    else {
        img.addEventListener('load', () => {
            doApply();
        }, { once: true });
    }
}
function parseUpmathPostMessage(data) {
    if (typeof data !== 'string')
        return null;
    const first = data.indexOf('|');
    if (first === -1)
        return null;
    const second = data.indexOf('|', first + 1);
    if (second === -1)
        return null;
    const third = data.indexOf('|', second + 1);
    if (third === -1)
        return null;
    const shift = data.slice(0, first).trim();
    const width = data.slice(first + 1, second).trim();
    const height = data.slice(second + 1, third).trim();
    const url = data.slice(third + 1).trim();
    if (!shift || !width || !height || !url)
        return null;
    const numRe = /^[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?$/;
    if (!numRe.test(shift) || !numRe.test(width) || !numRe.test(height)) {
        return null;
    }
    if (!url.includes('upmath.me'))
        return null;
    return { shift, width, height, url };
}
function fetchUpmathDimensions(src) {
    if (typeof fetch === 'undefined')
        return;
    if (upmathFetched.has(src))
        return;
    if (!src.includes('upmath.me/svgb/'))
        return;
    upmathFetched.add(src);
    try {
        fetch(src, { mode: 'cors' })
            .then((resp) => {
            if (!resp.ok)
                throw new Error('fetch failed');
            return resp.text();
        })
            .then((text) => {
            const m = text.match(/postMessage\((?:&quot;|")([\d\|\.\-eE]*)(?:&quot;|")/);
            if (m && m[1]) {
                const parts = m[1].split('|');
                if (parts.length >= 3) {
                    const shift = parts[0];
                    const width = parts[1];
                    const height = parts[2];
                    applyUpmathSizes(src, shift, width, height);
                }
            }
        })
            .catch(() => {
        });
    }
    catch (_a) {
    }
}
function scanForUpmathImages() {
    if (typeof document === 'undefined')
        return;
    const upmathImgs = document.querySelectorAll('mjx-mglyph img[src*="upmath.me/svgb/"], img[src*="upmath.me/svgb/"]');
    upmathImgs.forEach((el) => {
        const img = el;
        const src = img.getAttribute('src') || img.src || '';
        if (src)
            fetchUpmathDimensions(src);
    });
    const genericImgs = document.querySelectorAll('mjx-mglyph img');
    genericImgs.forEach((el) => {
        const img = el;
        applyGenericNaturalSize(img);
    });
}
function setupUpmathSizing() {
    if (typeof window === 'undefined' || typeof document === 'undefined')
        return;
    window.addEventListener('message', (event) => {
        const parsed = parseUpmathPostMessage(event.data);
        if (!parsed)
            return;
        applyUpmathSizes(parsed.url, parsed.shift, parsed.width, parsed.height);
    });
    const tryObserve = () => {
        try {
            if (typeof MutationObserver !== 'undefined') {
                const observer = new MutationObserver((mutations) => {
                    let hasNew = false;
                    for (const mut of mutations) {
                        for (const n of Array.from(mut.addedNodes)) {
                            const el = n;
                            if (!el || el.nodeType !== 1)
                                continue;
                            if (el.matches &&
                                (el.matches('mjx-mglyph') ||
                                    el.matches('mjx-mglyph *'))) {
                                hasNew = true;
                                break;
                            }
                            if (el.querySelector &&
                                el.querySelector('mjx-mglyph img, mjx-mglyph')) {
                                hasNew = true;
                                break;
                            }
                        }
                        if (hasNew)
                            break;
                    }
                    if (hasNew) {
                        setTimeout(scanForUpmathImages, 50);
                    }
                });
                observer.observe(document.documentElement, {
                    childList: true,
                    subtree: true,
                });
            }
        }
        catch (_a) {
        }
    };
    const scheduleScans = () => {
        scanForUpmathImages();
        setTimeout(scanForUpmathImages, 500);
        setTimeout(scanForUpmathImages, 1500);
        setTimeout(scanForUpmathImages, 3000);
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            tryObserve();
            scheduleScans();
        });
    }
    else {
        tryObserve();
        scheduleScans();
    }
    window.addEventListener('load', scheduleScans);
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const w = window;
    if (!w.__mathjax_img_upmath_setup) {
        w.__mathjax_img_upmath_setup = true;
        setupUpmathSizing();
    }
}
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
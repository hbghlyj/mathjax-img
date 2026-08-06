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
    throw new TexError("MissingEndEnvironment", "Missing \\end{%1} for %2", env, name);
};
const FindBracedArgument = function (parser, name) {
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
            i++;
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
const SkipSpacesAndComments = function (text, start) {
    let i = start;
    while (i < text.length) {
        const ch = text.charAt(i);
        if (ch === "%") {
            while (i < text.length && text.charAt(i) !== "\n" && text.charAt(i) !== "\r") {
                i++;
            }
            continue;
        }
        if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") {
            break;
        }
        i++;
    }
    return i;
};
const FindTikzArgument = function (parser, name) {
    const text = parser.string;
    const start = parser.i;
    const scanBalanced = function (from) {
        let depth = 0;
        let inComment = false;
        for (let i = from; i < text.length; i++) {
            const ch = text.charAt(i);
            if (inComment) {
                if (ch === "\n" || ch === "\r") {
                    inComment = false;
                }
                continue;
            }
            if (ch === "\\") {
                i++;
                continue;
            }
            if (ch === "%") {
                inComment = true;
                continue;
            }
            if (ch === "{" || ch === "[") {
                depth++;
                continue;
            }
            if (ch === "}" || ch === "]") {
                depth--;
                if (depth === 0) {
                    return i + 1;
                }
            }
        }
        throw new TexError("MissingClosingBracket", "Missing closing bracket for %1", name);
    };
    const scanToSemicolon = function (from) {
        let depth = 0;
        let inComment = false;
        for (let i = from; i < text.length; i++) {
            const ch = text.charAt(i);
            if (inComment) {
                if (ch === "\n" || ch === "\r") {
                    inComment = false;
                }
                continue;
            }
            if (ch === "\\") {
                i++;
                continue;
            }
            if (ch === "%") {
                inComment = true;
                continue;
            }
            if (ch === "{" || ch === "[") {
                depth++;
                continue;
            }
            if (ch === "}" || ch === "]") {
                if (depth > 0) {
                    depth--;
                }
                continue;
            }
            if (ch === ";" && depth === 0) {
                return i + 1;
            }
        }
        throw new TexError("MissingSemicolon", "Missing ; for %1", name);
    };
    let i = SkipSpacesAndComments(text, start);
    if (i >= text.length) {
        throw new TexError("MissingBrace", "Missing argument for %1", name);
    }
    const first = text.charAt(i);
    let end;
    if (first === "{") {
        end = scanBalanced(i);
    }
    else if (first === "[") {
        end = scanBalanced(i);
        const next = SkipSpacesAndComments(text, end);
        if (next < text.length && text.charAt(next) === "{") {
            end = scanBalanced(next);
        }
        else if (next < text.length) {
            end = scanToSemicolon(next);
        }
    }
    else {
        end = scanToSemicolon(i);
    }
    const argument = text.slice(start, end);
    parser.i = end;
    return argument;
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
const UPMATH_SIZED_ATTR = 'data-upmath-sized';
const UPMATH_TRIED_ATTR = 'data-upmath-tried';
const GENERIC_SIZED_ATTR = 'data-mglyph-sized';
const upmathFetched = new Set();
function upmathPayloadFromUrl(url) {
    const m = url.match(UPMATH_SVGB_RE);
    return m ? m[1] : null;
}
function markSized(img, attr) {
    try {
        img.setAttribute(attr, 'true');
    }
    catch (_a) {
    }
}
function isMarked(img, attr) {
    try {
        return img.hasAttribute(attr);
    }
    catch (_a) {
        return false;
    }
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
    const selector = `mjx-mglyph img:not([${UPMATH_SIZED_ATTR}]), img[src*="upmath.me/svgb/"]:not([${UPMATH_SIZED_ATTR}])`;
    const imgs = document.querySelectorAll(selector);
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
                if (style.opacity === '0')
                    style.opacity = '1';
                markSized(img, UPMATH_SIZED_ATTR);
                return;
            }
            style.width = w + 'pt';
            style.height = h + 'pt';
            if (!isNaN(shift)) {
                style.verticalAlign = -shift + 'pt';
            }
            if (style.opacity === '0')
                style.opacity = '1';
            markSized(img, UPMATH_SIZED_ATTR);
        }
        catch (_a) {
        }
    });
}
function applyGenericNaturalSize(img) {
    if (typeof document === 'undefined')
        return;
    if (isMarked(img, GENERIC_SIZED_ATTR) || isMarked(img, UPMATH_SIZED_ATTR))
        return;
    const style = img.style;
    if (style.width !== '1em' || style.height !== '1em') {
        markSized(img, GENERIC_SIZED_ATTR);
        return;
    }
    const src = img.getAttribute('src') || '';
    if (!src)
        return;
    if (src.includes('upmath.me/svgb/'))
        return;
    const doApply = () => {
        try {
            if (isMarked(img, GENERIC_SIZED_ATTR))
                return;
            const nw = img.naturalWidth;
            const nh = img.naturalHeight;
            if (nw > 0 && nh > 0) {
                style.width = nw + 'px';
                style.height = nh + 'px';
                if (style.opacity === '0')
                    style.opacity = '1';
            }
            markSized(img, GENERIC_SIZED_ATTR);
        }
        catch (_a) {
        }
    };
    if (img.complete) {
        doApply();
    }
    else {
        img.addEventListener('load', () => doApply(), { once: true });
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
    if (!numRe.test(shift) || !numRe.test(width) || !numRe.test(height))
        return null;
    if (!url.includes('upmath.me'))
        return null;
    return { shift, width, height, url };
}
function fetchUpmathDimensions(src, imgEl) {
    if (typeof fetch === 'undefined')
        return;
    if (upmathFetched.has(src))
        return;
    if (!src.includes('upmath.me/svgb/'))
        return;
    if (imgEl && isMarked(imgEl, UPMATH_TRIED_ATTR))
        return;
    upmathFetched.add(src);
    if (imgEl)
        markSized(imgEl, UPMATH_TRIED_ATTR);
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
                    applyUpmathSizes(src, parts[0], parts[1], parts[2]);
                }
            }
        })
            .catch(() => { });
    }
    catch (_a) {
    }
}
function processNodeForUpmath(node) {
    if (!node || node.nodeType !== 1)
        return;
    const tryImg = (el) => {
        var _a;
        const img = el;
        const src = img.getAttribute ? img.getAttribute('src') || '' : '';
        if (!src)
            return;
        if (isMarked(el, UPMATH_SIZED_ATTR))
            return;
        if (src.includes('upmath.me/svgb/')) {
            if (!isMarked(el, UPMATH_TRIED_ATTR)) {
                fetchUpmathDimensions(src, el);
            }
        }
        else {
            if (el.closest && el.closest('mjx-mglyph')) {
                applyGenericNaturalSize(img);
            }
            else if ((((_a = el.parentElement) === null || _a === void 0 ? void 0 : _a.tagName) || '').toLowerCase() === 'mjx-mglyph') {
                applyGenericNaturalSize(img);
            }
        }
    };
    if (node.matches) {
        if (node.matches('mjx-mglyph img')) {
            tryImg(node);
            return;
        }
        if (node.matches('mjx-mglyph')) {
            const inner = (node.querySelectorAll ? node.querySelectorAll('img') : []);
            inner.forEach((el) => tryImg(el));
            return;
        }
    }
    if (node.querySelectorAll) {
        const imgs = node.querySelectorAll('mjx-mglyph img');
        imgs.forEach((el) => tryImg(el));
        const direct = node.querySelectorAll('img[src*="upmath.me/svgb/"]');
        direct.forEach((el) => {
            if (!isMarked(el, UPMATH_TRIED_ATTR) && !isMarked(el, UPMATH_SIZED_ATTR)) {
                const src = el.getAttribute('src') || '';
                if (src)
                    fetchUpmathDimensions(src, el);
            }
        });
    }
}
function scanForUpmathImages(root = document) {
    if (typeof document === 'undefined')
        return;
    const upmathImgs = root.querySelectorAll(`mjx-mglyph img[src*="upmath.me/svgb/"]:not([${UPMATH_SIZED_ATTR}]):not([${UPMATH_TRIED_ATTR}]), img[src*="upmath.me/svgb/"]:not([${UPMATH_SIZED_ATTR}]):not([${UPMATH_TRIED_ATTR}])`);
    upmathImgs.forEach((el) => {
        const img = el;
        const src = img.getAttribute('src') || img.src || '';
        if (src)
            fetchUpmathDimensions(src, el);
    });
    const genericImgs = root.querySelectorAll(`mjx-mglyph img:not([${GENERIC_SIZED_ATTR}]):not([${UPMATH_SIZED_ATTR}])`);
    genericImgs.forEach((el) => {
        applyGenericNaturalSize(el);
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
    let debounceTimer = null;
    const scheduleScan = (immediate = false) => {
        if (debounceTimer !== null)
            clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(() => {
            debounceTimer = null;
            scanForUpmathImages();
        }, immediate ? 0 : 80);
    };
    let observer = null;
    let idleTimer = null;
    const IDLE_DISCONNECT_MS = 12000;
    const resetIdleTimer = () => {
        if (idleTimer !== null)
            clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => {
            if (observer) {
                observer.disconnect();
                observer = null;
            }
        }, IDLE_DISCONNECT_MS);
    };
    const tryObserve = () => {
        var _a, _b, _c;
        try {
            if (typeof MutationObserver === 'undefined')
                return;
            if (observer)
                return;
            observer = new MutationObserver((mutations) => {
                let hasRelevant = false;
                for (const mut of mutations) {
                    for (const n of Array.from(mut.addedNodes)) {
                        const el = n;
                        if (!el || el.nodeType !== 1)
                            continue;
                        if (el.matches) {
                            if (el.matches('mjx-mglyph') ||
                                el.matches('mjx-mglyph img') ||
                                el.matches('mjx-container') ||
                                el.matches('mjx-math')) {
                                processNodeForUpmath(el);
                                hasRelevant = true;
                                continue;
                            }
                        }
                        if (el.querySelector) {
                            if (el.querySelector('mjx-mglyph')) {
                                processNodeForUpmath(el);
                                hasRelevant = true;
                            }
                        }
                    }
                }
                if (hasRelevant) {
                    scheduleScan();
                    resetIdleTimer();
                }
            });
            observer.observe(document.documentElement, { childList: true, subtree: true });
            resetIdleTimer();
            try {
                const MJ = window.MathJax;
                const disconnect = () => {
                    if (debounceTimer !== null) {
                        clearTimeout(debounceTimer);
                        debounceTimer = null;
                    }
                    scheduleScan(true);
                    window.setTimeout(() => {
                        if (observer) {
                            observer.disconnect();
                            observer = null;
                        }
                        if (idleTimer !== null) {
                            clearTimeout(idleTimer);
                            idleTimer = null;
                        }
                    }, 500);
                };
                if ((_b = (_a = MJ === null || MJ === void 0 ? void 0 : MJ.startup) === null || _a === void 0 ? void 0 : _a.promise) === null || _b === void 0 ? void 0 : _b.then) {
                    MJ.startup.promise.then(() => {
                        window.setTimeout(disconnect, 3000);
                    });
                }
                if ((_c = MJ === null || MJ === void 0 ? void 0 : MJ.Hub) === null || _c === void 0 ? void 0 : _c.Queue) {
                    MJ.Hub.Queue(() => disconnect());
                }
            }
            catch (_d) {
            }
        }
        catch (_e) {
        }
    };
    const scheduleInitialScans = () => {
        scanForUpmathImages();
        window.setTimeout(() => scanForUpmathImages(), 500);
        window.setTimeout(() => scanForUpmathImages(), 1500);
        window.setTimeout(() => scanForUpmathImages(), 3500);
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            tryObserve();
            scheduleInitialScans();
        });
    }
    else {
        tryObserve();
        scheduleInitialScans();
    }
    window.addEventListener('load', () => {
        scheduleInitialScans();
        resetIdleTimer();
    });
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
imgMethods.UpmathEnvironment = function (parser, begin) {
    const env = begin.getName();
    const body = FindEndEnvironment(parser, env, "\\begin{" + env + "}");
    const latex = "\\begin{" + env + "}" + body + "\\end{" + env + "}";
    const def = {
        src: UpmathUrl(latex),
        alt: latex,
    };
    parser.Push(parser.create("token", "mglyph", def));
};
imgMethods.Xymatrix = function (parser, name) {
    const latex = name + FindBracedArgument(parser, name);
    const def = {
        src: UpmathUrl(latex),
        alt: latex,
    };
    parser.Push(parser.create("token", "mglyph", def));
};
imgMethods.Tikz = function (parser, name) {
    const latex = name + FindTikzArgument(parser, name);
    const def = {
        src: UpmathUrl(latex),
        alt: latex,
    };
    parser.Push(parser.create("token", "mglyph", def));
};
new CommandMap("img", { img: "Img", xymatrix: "Xymatrix", tikz: "Tikz" }, imgMethods);
new EnvironmentMap("img-environment", ParseMethods.environment, {
    tikzcd: [imgMethods.UpmathEnvironment, null],
    tikzpicture: [imgMethods.UpmathEnvironment, null],
    xy: [imgMethods.UpmathEnvironment, null],
});
export const configuration = Configuration.create("img", {
    handler: { macro: ["img"], environment: ["img-environment"] },
});
//# sourceMappingURL=img.js.map
# mathjax-img

MathJax TeX extension to embed images.

## MathJax Extension: `img.js`, leveraging mglyph in TeX input

This extension implements a TeX macro `\img` for embedding images in mathematical formulae. It also recognizes `tikzpicture` environments and xy-pic diagrams (`\xymatrix{...}` and `\begin{xy} ... \end{xy}`) and turns them into static image URLs rendered by the [Upmath LaTeX Renderer](https://i.upmath.me/).

## Usage: `\img`

    \img[valign=<vertical alignment>,width=<width>,height=<height>][<alttext>]{URL}

or

    \img[<vertical alignment>][<width>][<height>][<alttext>]{URL}

This adds an `\img` macro for inserting images into a MathJax expression. It takes 5 arguments: the URL for the image and, optionally, the vertical alignment value, the width, the height, and the alttext. Any of the final four can be blank in order to use the default.

With no vertical-align value, the image will sit on the baseline. With no width or height, the image will be its natural size where supported by the output jax; MathJax CHTML currently falls back to `1em` unless explicit dimensions are provided by MathJax. With one of the width or height specified, the image will be scaled to match that dimension while keeping the aspect ratio the same. If both are given, then image will be scaled to match both dimensions, without regard to the original aspect ratio. The alttext will be used to provide a textual alternative in the rendering.

## Usage: TikZ via Upmath

Inside MathJax TeX input, a full TikZ environment is consumed as raw LaTeX and converted to an `mglyph` image whose `src` is an Upmath compressed SVG URL:

    \[
    \begin{tikzpicture}
      \draw[->] (0,0) -- (1,1);
    \end{tikzpicture}
    \]

The generated URL uses Upmath's `svgb` endpoint, where the full TikZ environment is UTF-8 encoded, deflate-compressed, and URL-safe Base64 encoded:

    https://i.upmath.me/svgb/<deflate-raw-url-safe-base64 tikzpicture environment>

For example, the previous block becomes an image URL equivalent to:

    https://i.upmath.me/svgb/i0lKTc_Mqy7JzK4qyEwuKS1KreVSUIhJKUosj9a1i1XQMNAx0FTQ1VXQMNQx1LTmiknNS0FRDQA

The entire `\begin{tikzpicture} ... \end{tikzpicture}` block is compressed and sent to Upmath, so TikZ options placed after `\begin{tikzpicture}` are preserved:

    \[
    \begin{tikzpicture}[domain=0:2]
      \draw[very thin] (-0.1,-0.1) grid (2.1,2.1);
      \draw plot (\x,{sin(\x r)});
    \end{tikzpicture}
    \]

For small drawings, the inline `\tikz` command can be used as well, either bare (terminated by a semicolon) or with options and a braced argument:

    \[
    \tikz \fill[orange] (1ex,1ex) circle [radius=1ex];
    \]

    \[
    \tikz[scale=2]{\draw (0,0) -- (1,1);}
    \]

`tikzcd` environments are supported the same way (Upmath loads the `tikz-cd` package). Options placed after `\begin{tikzcd}`, such as `ampersand replacement`, are preserved in the payload; the diagram content can be written with `\&amp;` instead of raw `&`, so it survives as HTML source text:

    \[
    \begin{tikzcd}[ampersand replacement=\&]
      A \oplus B
      \ar[r, "{\begin{pmatrix} e &amp; f \\ g &amp; h \end{pmatrix}}"]
      \&amp; C \oplus D
    \end{tikzcd}
    \]

## Usage: xy-pic via Upmath

Like `tikzpicture`, xy-pic diagrams are consumed as raw LaTeX and converted to an `mglyph` image whose `src` is an Upmath compressed SVG URL. Both the `\xymatrix` command and the `xy` environment are supported:

    \[
    \xymatrix{
      A \ar[r]^f \ar[d]_g & B \ar[d]^{g'} \\
      D \ar[r]_{f'} & C
    }
    \]

    \[
    \begin{xy}
      (0,0)*+{A}; (20,0)*+{B} **\dir{-} ?>*\dir{>}
    \end{xy}
    \]

The entire `\xymatrix{...}` argument, including xy-pic modifiers placed between `\xymatrix` and the opening brace, is preserved in the payload:

    \[
    \xymatrix@C=1pc{ A \ar[r] & B }
    \]

Upmath typesets the diagram in math mode with `\usepackage[all]{xy}`, so extensions loaded by the `all` option (arrows, curves, frames, etc.) are available.

## Using NodeJS

Install `mathjax-full` and `mathjax-img` and follow the instructions for NodeJS, e.g.,

    import { TeX } from 'mathjax/js/input/tex.js';
    import { CHTML } from 'mathjax/js/output/chtml.js';
    import { configuration as img } from 'mathjax-img';

    const tex = new TeX({
        packages: [img.name]
    });
    const chtml = new CHTML();

## Using a browser

For client-side use, you need load `img.min.js`.

Follow the instructions from the MathJax documentation on [loading a third-party extensions](http://docs.mathjax.org/en/latest/web/webpack.html#loading-the-extension), e.g.,

    MathJax = {
        loader: {
            load: ['[img]/img.min.js'],
            paths: {img: 'https://cdn.jsdelivr.net/npm/mathjax-img@5'}
        },
        tex: {
            packages: {'[+]': ['img']}
        }
    };

## References

* MathJax: http://www.mathjax.org/
* Upmath LaTeX Renderer: https://i.upmath.me/
* Original discussion https://groups.google.com/d/msg/mathjax-users/SXjY3rQXOzc/YGcc48HwDR4J
* MathJax v3 https://github.com/mathjax/MathJax/issues/2517#issuecomment-686709079


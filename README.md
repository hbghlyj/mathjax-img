# mathjax-img

MathJax TeX extension to embed images.

## MathJax Extension: `img.js`, leveraging mglyph in TeX input

This extension implements a TeX macro `\img` for embedding images in mathematical formulae. It also recognizes `tikzpicture` environments and turns them into static image URLs rendered by the [Upmath LaTeX Renderer](https://i.upmath.me/).

## Usage: `\img`

    \img[valign=<vertical alignment>,width=<width>,height=<height>][<alttext>]{URL}

or

    \img[<vertical alignment>][<width>][<height>][<alttext>]{URL}

This adds an `\img` macro for inserting images into a MathJax expression. It takes 5 arguments: the URL for the image and, optionally, the vertical alignment value, the width, the height, and the alttext. Any of the final four can be blank in order to use the default.

With no vertical-align value, the image will sit on the baseline. With no width or height, the image will be its natural size where supported by the output jax; MathJax CHTML currently falls back to `1em` unless explicit dimensions are provided by MathJax. With one of the width or height specified, the image will be scaled to match that dimension while keeping the aspect ratio the same. If both are given, then image will be scaled to match both dimensions, without regard to the original aspect ratio. The alttext will be used to provide a textual alternative in the rendering.

## Usage: TikZ via Upmath

Inside MathJax TeX input, a full TikZ environment is consumed as raw LaTeX and converted to an `mglyph` image whose `src` is an Upmath SVG URL:

    \[
    \begin{tikzpicture}
      \draw[->] (0,0) -- (1,1);
    \end{tikzpicture}
    \]

The generated URL has the form:

    https://i.upmath.me/svg/<encoded tikzpicture environment>

For example, the previous block becomes an image URL equivalent to:

    https://i.upmath.me/svg/%5Cbegin%7Btikzpicture%7D%0A%20%20%5Cdraw%5B-%3E%5D%20(0%2C0)%20--%20(1%2C1)%3B%0A%5Cend%7Btikzpicture%7D

The entire `\begin{tikzpicture} ... \end{tikzpicture}` block is encoded and sent to Upmath, so TikZ options placed after `\begin{tikzpicture}` are preserved:

    \[
    \begin{tikzpicture}[domain=0:2]
      \draw[very thin] (-0.1,-0.1) grid (2.1,2.1);
      \draw plot (\x,{sin(\x r)});
    \end{tikzpicture}
    \]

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


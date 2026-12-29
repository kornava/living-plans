#!/usr/bin/env python3
"""Build the single-file Living Plans app.

Inputs (src/): template.html, styles.css, app.js, fonts/*.woff2
Output: app/index.html  — one self-contained file with fonts, CSS and JS inlined.
"""
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "app" / "index.html"

FONTS = [
    ("Fraunces", "normal", "300 700", "fraunces-roman.woff2"),
    ("Fraunces", "italic", "300 700", "fraunces-italic.woff2"),
    ("Instrument Sans", "normal", "400 700", "instrument-roman.woff2"),
    ("Instrument Sans", "italic", "400 700", "instrument-italic.woff2"),
]


def font_css() -> str:
    blocks = []
    for family, style, weight, filename in FONTS:
        raw = (SRC / "fonts" / filename).read_bytes()
        b64 = base64.b64encode(raw).decode("ascii")
        blocks.append(
            "@font-face{font-family:'%s';font-style:%s;font-weight:%s;font-display:swap;"
            "src:url(data:font/woff2;base64,%s) format('woff2');}" % (family, style, weight, b64)
        )
    return "\n".join(blocks)


def main() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    js = (SRC / "app.js").read_text(encoding="utf-8")
    gsap_file = SRC / "gsap.min.js"
    gsap = gsap_file.read_text(encoding="utf-8") if gsap_file.exists() else ""
    html = (
        template.replace("/*__FONTS__*/", font_css())
        .replace("/*__CSS__*/", css)
        .replace("/*__GSAP__*/", gsap)
        .replace("/*__JS__*/", js)
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    kb = OUT.stat().st_size / 1024
    print(f"built {OUT} ({kb:.0f} KB)")


if __name__ == "__main__":
    main()

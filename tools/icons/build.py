#!/usr/bin/env python3
"""Build the site icons from the portrait tile beside this script.

Run it from the repo root:

    python3 tools/icons/build.py

`portrait.png` holds the portrait art as a 512 by 512 transparent tile.
Replace that file when the art changes, and run this script again.

The script writes these files into `public/`:

    favicon-32x32.png    32 by 32, transparent
    favicon.svg          an SVG wrapper around the 64 px favicon
    apple-touch-icon.png 180 by 180, opaque
    icon-192.png         192 by 192, opaque
    icon-512.png         512 by 512, opaque

The opaque icons fill their frame with `PORTRAIT_BG`, the dark `--header`
token from src/styles/global.css. iOS draws a transparent touch icon on black,
and Android shows a transparent manifest icon on a light plate. The frame
colour gives both systems the colour the header draws the portrait on.
`favicon.png` and `monogram.webp` stay as they are.

Dependencies: python3 and Pillow.
"""

from __future__ import annotations

import base64
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[1] / "public"
PORTRAIT = HERE / "portrait.png"
FAVICON = PUBLIC / "favicon.png"
# The dark theme `--header` token from src/styles/global.css.
PORTRAIT_BG = "#0d1a10"


def resized(size: int, background: str | None) -> Image.Image:
    art = Image.open(PORTRAIT).convert("RGBA").resize((size, size), Image.LANCZOS)
    if background is None:
        return art
    fill = Image.new("RGBA", (size, size), background)
    return Image.alpha_composite(fill, art).convert("RGB")


def write_svg() -> None:
    data = base64.b64encode(FAVICON.read_bytes()).decode("ascii")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">'
        f'<image width="64" height="64" href="data:image/png;base64,{data}"/>'
        "</svg>\n"
    )
    (PUBLIC / "favicon.svg").write_text(svg, encoding="ascii")


def main() -> None:
    resized(32, None).save(PUBLIC / "favicon-32x32.png", optimize=True)
    resized(180, PORTRAIT_BG).save(PUBLIC / "apple-touch-icon.png", optimize=True)
    resized(192, PORTRAIT_BG).save(PUBLIC / "icon-192.png", optimize=True)
    resized(512, PORTRAIT_BG).save(PUBLIC / "icon-512.png", optimize=True)
    write_svg()
    for name in (
        "favicon-32x32.png",
        "favicon.svg",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
    ):
        print(f"wrote public/{name}")


if __name__ == "__main__":
    main()

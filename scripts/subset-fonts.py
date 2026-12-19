#!/usr/bin/env python3
"""게임 글꼴을 화면에 실제로 나오는 글자만 남겨 작게 만든다 → public/boat/fonts/*.woff2

화면 문구(components/boat*, lib/boat*)를 고쳐 새 한글 글자가 생기면 다시 돌린다.
빠진 글자는 시스템 글꼴로 대신 나오므로 게임이 깨지지는 않는다.

  pip install fonttools brotli
  python3 scripts/subset-fonts.py <원본 글꼴 폴더>

원본 글꼴 (모두 SIL Open Font License 1.1):
  Pretendard-Medium/Bold/ExtraBold.woff2  npm 패키지 pretendard 의 dist/web/static/woff2/
  BlackHanSans-Regular.ttf                github.com/google/fonts ofl/blackhansans/
  BarlowCondensed-SemiBoldItalic.ttf, BarlowCondensed-ExtraBoldItalic.ttf
                                          github.com/google/fonts ofl/barlowcondensed/
"""
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

REPO = pathlib.Path(__file__).resolve().parent.parent
OUT = REPO / "public" / "boat" / "fonts"
TEXT_DIRS = ["components/boat", "components/boat3d", "lib/boat", "lib/boat3d"]

# 원본 파일 이름 → (출력 이름, 한글 포함 여부)
FONTS = {
    "Pretendard-Medium.woff2": ("pretendard-500", True),
    "Pretendard-Bold.woff2": ("pretendard-700", True),
    "Pretendard-ExtraBold.woff2": ("pretendard-800", True),
    "BlackHanSans-Regular.ttf": ("blackhan", True),
    "BarlowCondensed-SemiBoldItalic.ttf": ("barlowc-600i", False),
    "BarlowCondensed-ExtraBoldItalic.ttf": ("barlowc-800i", False),
}

LATIN = "".join(chr(c) for c in range(0x20, 0x7F)) + "·…‘’“”→←↑↓−×÷°•–—▲▼◀▶✓★☆"


def used_chars() -> str:
    chars = set(LATIN)
    for d in TEXT_DIRS:
        for f in (REPO / d).rglob("*.ts*"):
            chars.update(c for c in f.read_text(encoding="utf8") if ord(c) > 0x7F and not c.isspace())
    return "".join(sorted(chars))


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = pathlib.Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    text = used_chars()
    for name, (out, korean) in FONTS.items():
        found = list(src.rglob(name))
        if not found:
            sys.exit(f"원본 글꼴이 없다: {name}")
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["kern", "liga", "tnum", "ccmp", "calt"]
        opts.name_IDs = [1, 2]
        opts.notdef_outline = True
        font = TTFont(found[0])
        s = subset.Subsetter(opts)
        s.populate(text=text if korean else LATIN)
        s.subset(font)
        font.flavor = "woff2"
        target = OUT / f"{out}.woff2"
        font.save(target)
        print(f"{target.relative_to(REPO)}  {target.stat().st_size / 1024:.0f}KB")
    print(f"글자 {len(text)}개")


if __name__ == "__main__":
    main()

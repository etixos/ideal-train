#!/usr/bin/env python3
"""Acceptance check for Mercantile Sans drafts.

Usage:  python3 tools/check-font.py Regular.ttf SemiBold.ttf
Accepts TTF, OTF, WOFF or WOFF2. Needs fontTools (pip install fonttools brotli).

FAIL lines are requirements the interface depends on. WARN lines are design targets.
All values are scaled to 1,000 units per em. Exit code is 1 if any line fails.
"""
import os
import string
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

SENTENCE = "Charges in a month are billed on the 1st and due the 25th."
MINUS = "−"
RULE_CHARS = list("0123456789$+" + MINUS + ",.():/%#-") + [" "]
NAMES = {MINUS: "minus", " ": "space", ",": "comma", ".": "full stop", "-": "hyphen"}
PLEX = {"lower": (505, 528), "upper": (634, 656), "sentence": (25983, 26789)}
NEEDED = "$%#@&·…−+×/()‹›‘’“”áéíñóúüÁÉÑ¿¡"


class Face:
    def __init__(self, path):
        self.path = path
        self.t = TTFont(path)
        self.k = 1000 / self.t["head"].unitsPerEm
        self.cmap = self.t.getBestCmap()
        self.hmtx = self.t["hmtx"]
        self.glyphs = self.t.getGlyphSet()

    def has(self, ch):
        return ord(ch) in self.cmap

    def adv(self, ch):
        return self.hmtx[self.cmap[ord(ch)]][0] * self.k if self.has(ch) else None

    def box(self, ch):
        pen = BoundsPen(self.glyphs)
        self.glyphs[self.cmap[ord(ch)]].draw(pen)
        return [v * self.k for v in pen.bounds] if pen.bounds else [0, 0, 0, 0]

    def width(self, ch):
        b = self.box(ch)
        return b[2] - b[0]


results = []


def line(level, ok, what, got, want):
    results.append((("PASS" if ok else level), what, got, want))


def fmt(v):
    return "missing" if v is None else str(int(round(v))) if abs(v - round(v)) < 0.05 else f"{v:.1f}"


def check_weight(f, label, plex_index):
    o, h = f.t["OS/2"], f.t["hhea"]
    k = f.k
    line("FAIL", f.t["head"].unitsPerEm == 1000, f"{label}: units per em", f.t["head"].unitsPerEm, 1000)
    for what, got, want in [
        ("typographic ascender", o.sTypoAscender * k, 780), ("typographic descender", o.sTypoDescender * k, -220),
        ("line gap", o.sTypoLineGap * k, 300), ("hhea ascent", h.ascent * k, 1025), ("hhea descent", h.descent * k, -275),
        ("win ascent", o.usWinAscent * k, 1025), ("win descent", o.usWinDescent * k, 275)]:
        line("FAIL", abs(got - want) < 0.5, f"{label}: {what}", fmt(got), want)
    digits = [f.adv(c) for c in "0123456789"]
    line("FAIL", all(d is not None and abs(d - 600) < 0.5 for d in digits), f"{label}: every digit 600 wide by default",
         " ".join(fmt(d) for d in digits), "600 each")
    for ch, name in [("$", "dollar sign"), ("+", "plus"), (MINUS, "minus"), (" ", "digit-width space")]:
        a = f.adv(ch)
        line("FAIL", a is not None and abs(a - 600) < 0.5, f"{label}: {name} advance", fmt(a), 600)
    c, p = f.adv(","), f.adv(".")
    line("FAIL", c is not None and p is not None and abs(c - p) < 0.5, f"{label}: comma and full stop the same width", f"{fmt(c)} / {fmt(p)}", "equal")
    tops = [f.box(ch)[3] for ch in "147"]
    line("FAIL", all(abs(t - 698) <= 2 for t in tops), f"{label}: flat-topped digits 698 high", " ".join(fmt(t) for t in tops), "698")
    z = f.box("0")
    line("WARN", 700 <= z[3] <= 722 and -22 <= z[1] <= -2, f"{label}: zero overshoots top and bottom", f"{fmt(z[1])} to {fmt(z[3])}", "about -12 to 710")
    line("WARN", 470 <= f.width("0") <= 490, f"{label}: zero shape width", fmt(f.width("0")), "470 to 490")
    line("WARN", f.width("0") < f.width("O") * 0.9, f"{label}: zero clearly narrower than capital O", f"{fmt(f.width('0'))} vs {fmt(f.width('O'))}", "0 under 90% of O")
    one = f.box("1")
    line("WARN", one[2] - one[0] >= 380, f"{label}: the 1 fills its box", f"{fmt(one[0])} to {fmt(one[2])}", "at least 380 wide")
    if f.has(MINUS) and f.has("-"):
        line("FAIL", f.cmap[ord(MINUS)] != f.cmap[ord("-")], f"{label}: minus is its own character, not the hyphen", "separate" if f.cmap[ord(MINUS)] != f.cmap[ord("-")] else "shared", "separate")
        m, pl = f.box(MINUS), f.box("+")
        line("WARN", abs((m[2] - m[0]) - (pl[2] - pl[0])) <= 12, f"{label}: minus as long as the bar of the plus", f"{fmt(m[2]-m[0])} vs {fmt(pl[2]-pl[0])}", "equal")
        line("WARN", abs((m[1] + m[3]) / 2 - 349) <= 60, f"{label}: minus centred on the figures", fmt((m[1] + m[3]) / 2), "289 to 409")
    xh, cap = f.box("x")[3], f.box("H")[3]
    line("WARN", 500 <= xh <= 530, f"{label}: height of small letters", fmt(xh), "500 to 530")
    line("WARN", 685 <= cap <= 710, f"{label}: height of capitals", fmt(cap), "685 to 710")
    lower = sum(f.adv(c) for c in string.ascii_lowercase) / 26
    upper = sum(f.adv(c) for c in string.ascii_uppercase) / 26
    sent = sum(f.adv(c) for c in SENTENCE)
    for what, got, key in [("average small-letter advance", lower, "lower"), ("average capital advance", upper, "upper"), ("test sentence length", sent, "sentence")]:
        ref = PLEX[key][plex_index]
        line("WARN", abs(got / ref - 1) <= 0.03, f"{label}: {what}", f"{fmt(got)} ({(got / ref - 1) * 100:+.1f}%)", f"within 3% of {ref}")
    lw, iw, ow = f.width("l"), f.width("I"), f.width("1")
    line("WARN", max(lw, iw) > 1.25 * min(lw, iw), f"{label}: small l differs in shape from capital I", f"{fmt(lw)} vs {fmt(iw)}", "widths differ by 25%")
    line("WARN", ow > 1.25 * max(lw, 1) or ow > 1.25 * iw, f"{label}: the 1 differs from l and I", fmt(ow), "wider than both")
    missing = [ch for ch in NEEDED if not f.has(ch)]
    line("FAIL", not missing, f"{label}: required characters present", "all" if not missing else "missing " + " ".join(missing), "all")
    size = os.path.getsize(f.path) / 1024
    if f.path.lower().endswith(".woff2"):
        line("WARN", size <= 100, f"{label}: WOFF2 file size", f"{size:.0f} KB", "100 KB or less")


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    reg, semi = Face(sys.argv[1]), Face(sys.argv[2])
    line("FAIL", reg.t["OS/2"].usWeightClass == 400, "Regular: weight class", reg.t["OS/2"].usWeightClass, 400)
    line("FAIL", semi.t["OS/2"].usWeightClass == 600, "SemiBold: weight class", semi.t["OS/2"].usWeightClass, 600)
    check_weight(reg, "Regular", 0)
    check_weight(semi, "SemiBold", 1)
    for ch in RULE_CHARS:
        a, b = reg.adv(ch), semi.adv(ch)
        name = NAMES.get(ch, ch)
        line("FAIL", a is not None and b is not None and abs(a - b) < 0.5, f"Weight rule: {name} same width in both weights", f"{fmt(a)} / {fmt(b)}", "equal")
    w = max(len(r[1]) for r in results)
    g = max(len(str(r[2])) for r in results)
    for status, what, got, want in results:
        print(f"{status:4}  {what:<{w}}  {str(got):<{g}}  want {want}")
    fails = sum(r[0] == "FAIL" for r in results)
    warns = sum(r[0] == "WARN" for r in results)
    print(f"\n{sum(r[0] == 'PASS' for r in results)} passed, {fails} failed, {warns} off target")
    print("Accepted." if not fails else "Not accepted: fix the FAIL lines.")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())

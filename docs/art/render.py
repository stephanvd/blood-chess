# /// script
# requires-python = ">=3.11"
# dependencies = ["chess==1.11.2", "fonttools==4.61.1", "brotli==1.2.0"]
# ///
"""Render the launch card and both position comparisons from repository data."""
import hashlib
import json
import os
import random
import subprocess
from pathlib import Path
from statistics import median
from urllib.request import urlopen

import chess
from fontTools.ttLib import TTFont

INK, PAPER, RED, MUTED = '#0c0b0c', '#f9ebd5', '#fc3048', '#c4b8ac'
FONTS = 'https://raw.githubusercontent.com/anomalyco/blood/37ae1825fb93746720fd07aa7f21a83cfa23df28/site/vendor/landing-base/public/fonts/'


def font(name, checksum):
    file = Path('target/art') / (name + '.woff2')
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(FONTS + file.name, timeout=30) as response:
            file.write_bytes(response.read())
    if hashlib.sha256(file.read_bytes()).hexdigest() != checksum:
        raise ValueError(f'Unexpected font contents in {file}')
    tt = TTFont(file)
    tt.flavor = None
    tt.save(file.with_suffix('.ttf'))


def setup():
    font('anton', '23aab0b2692a0c89eb7997d3c7cf5bda41276d6cd4ab6cc0edc3edfcece32b09')
    font('openmono-brand-700', '66370c71c9c336659076d706bc1d79477449427831b5f1018b1a65efe520892a')
    # Scope the launch typefaces to the renderer. Use DejaVu Sans for chessmen.
    Path('target/art/fonts.conf').write_text(
        '<fontconfig><include>/etc/fonts/fonts.conf</include>'
        '<dir prefix="relative">.</dir></fontconfig>')


class Art:
    def __init__(self, h):
        self.parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="{h}">']
        self.rect(0, 0, 1600, h, INK)
        self.rng = random.Random(64)

    def rect(self, x, y, w, h, fill):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>')

    def text(self, x, y, value, size, color=PAPER, anchor='start', face='OpenMono'):
        weight = 700 if face == 'OpenMono' else 400
        self.parts.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" fill="{color}" '
                          f'font-family="{face}" font-size="{size}" font-weight="{weight}">{value}</text>')

    def drop(self, x, y, size):
        self.parts.append(f'<path fill="{RED}" transform="translate({x} {y}) scale({size/100})" '
                          'd="M-4 3 Q0 -3 4 3 L30 47 A35 35 0 1 1 -30 47Z"/>')

    def stamp(self, x, y, w, h, value, size, face='OpenMono'):
        self.parts.append(f'<g transform="translate({x} {y}) rotate(-2.2 {w/2} {h/2})">')
        self.rect(0, 0, w, h, RED)
        self.text(w/2, h/2 + size*(.43 if face == 'Anton' else .35), value, size, INK, 'middle', face)
        self.wear(0, 0, w, h)
        self.parts.append('</g>')

    def wear(self, x, y, w, h):
        # Sparse ink breaks, confined to the display type and stamp areas.
        r = self.rng
        marks = ''.join(f'M{x+r.randrange(w)} {y+r.randrange(h)}l{r.choice([1,1,2,3])} -1'
                        for _ in range(w*h//145))
        self.parts.append(f'<path d="{marks}" stroke="{INK}" stroke-width="1.6" opacity=".58"/>')

    def save(self, output):
        subprocess.run(['rsvg-convert', '-o', output], check=True, text=True,
                       input=''.join(self.parts)+'</svg>',
                       env=dict(os.environ, FONTCONFIG_FILE=str(Path('target/art/fonts.conf').resolve())))


def benchmark():
    data = json.loads(Path('bench/runs/fresh.json').read_text())
    cases, samples = data['cases'], data['samples_ns']
    blood, fast, default = [list(map(median, zip(*samples[name])))
                            for name in ('Blood', 'chessbit fast', 'chessbit')]
    wins = [b < min(f, d) for b, f, d in zip(blood, fast, default, strict=True)]
    assert len(cases) == len(wins) == 100
    a = Art(900)
    a.drop(91, 48, 62)
    a.text(131, 105, 'BLOOD-CHESS', 61, RED, face='Anton')
    a.text(1530, 94, 'PERFT  /  LICHESS  /  APRIL 2013', 28, MUTED, 'end')
    a.rect(70, 145, 1460, 2, '#4d3936')
    a.stamp(69, 193, 205, 168, sum(wins), 156, 'Anton')
    a.text(303, 343, 'WINS IN 100 POSITIONS', 147, face='Anton')
    a.wear(302, 209, 1230, 142)
    a.text(72, 425, 'Blood vs the faster of two chessbit builds on each unseen position', 32)
    for row, phase in enumerate(('opening', 'middle', 'ending')):
        ix = [i for i, c in enumerate(cases) if c['phase'] == phase]
        y = 492+86*row
        a.text(70, y+37, ['OPENINGS', 'MIDDLEGAMES', 'ENDGAMES'][row], 38, face='Anton')
        for k, i in enumerate(ix):
            x = 349+29*k
            if wins[i]:
                a.drop(x, y+5, 33)
            else:
                a.parts.append(f'<path d="M{x-10} {y+11}l20 22m0 -22l-20 22" stroke="{PAPER}" stroke-width="5"/>')
        a.text(1530, y+37, f'{sum(wins[i] for i in ix)}/{len(ix)}', 48, anchor='end')
    a.drop(81, 751, 28)
    a.text(109, 775, 'Blood win', 26)
    a.text(299, 775, '×  chessbit win', 26)
    a.text(1530, 775, 'Median of 63 passes per position', 26, MUTED, 'end')
    a.rect(70, 810, 1460, 2, '#4d3936')
    a.text(70, 866, 'github.com/stephanvd/blood-chess', 27)
    a.text(1530, 866, 'Xeon E3-1270 v6  /  Depths 4 + 5', 26, MUTED, 'end')
    a.save('launch/benchmark.png')


def boards(index, names, name):
    fixtures = json.loads(Path('bench/original.json').read_text())
    a = Art(932)
    a.rect(799, 52, 2, 825, '#442f30')
    for side, san in enumerate(names):
        b = chess.Board(fixtures[index]['fen'])
        move = b.push_san(san)
        replies = b.legal_moves.count()
        x = 86+784*side
        a.text(x, 101, san, 83, face='Anton')
        a.stamp(x+414, 42, 242, 64, f'{replies} REPLIES', 34)
        bishop = name == 'pin'
        if bishop:
            targets = {m.to_square for m in b.legal_moves if m.from_square == chess.E7}
            assert b.is_pinned(chess.BLACK, chess.E7) == (side == 0)
            assert len(targets) == 6*side and replies == (40, 44)[side]
            a.text(x+152, 86, 'BISHOP FREE' if side else 'BISHOP PINNED', 28, MUTED)
        else:
            if side == 0:
                first_replies = set(b.legal_moves)
            assert replies == 20 and set(b.legal_moves) == first_replies
        for file in range(8):
            a.text(x+file*82+41, 864, 'abcdefgh'[file], 30, MUTED, 'middle')
        for rank in range(8):
            y = 153+rank*82
            a.text(x-31, y+52, 8-rank, 30, MUTED, 'middle')
            for file in range(8):
                sq = chess.square(file, 7-rank)
                left = x+82*file
                c = ['#efe0ca', '#af8476'][(rank+file)%2]
                if sq == move.from_square:
                    c = '#ff927d'
                if sq == move.to_square:
                    c = RED
                if bishop and sq == chess.E7:
                    c = '#ff5261' if not side else '#ffbf63'
                a.rect(left, y, 82, 82, c)
                if bishop and not side and file == 4 and 2 <= rank <= 4:
                    a.parts.append(f'<path d="M{left+41} {y}v82" stroke="#ad0020" stroke-width="7" stroke-dasharray="14 6.5"/>')
                if bishop and sq in targets:
                    a.parts.append(f'<circle cx="{left+41}" cy="{y+41}" r="12" fill="#ffbf63" stroke="{INK}" stroke-width="4"/>')
                piece = b.piece_at(sq)
                if piece:
                    if piece.color:
                        a.text(left+41, y+65, piece.unicode_symbol(invert_color=True), 78, '#fffdfa', 'middle', 'DejaVu Sans')
                    a.text(left+41, y+65, piece.unicode_symbol(), 78, INK, 'middle', 'DejaVu Sans')
    a.save(f'docs/art/{name}.png')


if __name__ == '__main__':
    setup()
    benchmark()
    boards(0, ['Nf3', 'Nh3'], 'knights')
    boards(28, ['Qe3', 'Qd3'], 'pin')

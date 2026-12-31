"""Recreate the four samples from successive Lichess monthly archives."""
import hashlib, io, json, subprocess, sys
from pathlib import Path
import chess.pgn

archive = Path(sys.argv[1])
# Retain --fresh as the original February selector for reproducibility.
mode = sys.argv[2] if len(sys.argv) == 3 else 'january'
assert len(sys.argv) in (2,3)
expected = {
    'january': 'aa40b3671fa3cf1072eb182892cd90b0e1e003a4a5943492f64b77e7f3fd1635',
    '--fresh': 'c136acdf343293c45252906fee91e3b561fb26a936979f52dbe04bb649a2fd86',
    '--march': '89da64fc3c1fe3bfd571d7f626232189f3259aa728b46ea81e5cb8f3fdb34b9e',
    '--april': '11c795d3c81c49fa97cd958b0984c044410c78ad90f454ed08abb57ab7d00d52'
}[mode]
assert hashlib.sha256(archive.read_bytes()).hexdigest() == expected
source = io.StringIO(subprocess.check_output(['zstd','-dc',archive],text=True))
known = {c['fen'].split()[0] for c in json.loads(Path('bench/original.json').read_text())}
if mode in ('--fresh','--march','--april'):
    known.update(c['fen'].split()[0] for c in json.loads(Path('bench/holdout.json').read_text()))
if mode in ('--march','--april'):
    known.update(c['fen'].split()[0] for c in json.loads(Path('bench/fresh.json').read_text()))
if mode == '--april':
    known.update(c['fen'].split()[0] for c in json.loads(Path('bench/march.json').read_text()))
rows = []
number = 0
for i in range(100):
    phase = ['opening','middle','ending'][i%3]
    while True:
        game = chess.pgn.read_game(source)
        if game is None: raise ValueError('Insufficient games')
        number += 1
        if game.errors or game.headers.get('Termination') != 'Normal': continue
        board = game.board()
        candidates = []
        for ply,move in enumerate(game.mainline_moves(),1):
            board.push(move)
            pieces = board.occupied.bit_count()
            if phase == 'opening' and not (12 <= ply <= 19): continue
            if phase == 'middle' and not (36 <= ply <= 55 and pieces >= 15): continue
            if phase == 'ending' and not (ply >= 56 and pieces <= 10): continue
            if board.board_fen() in known or board.is_game_over(): continue
            candidates.append((ply,board.fen()))
        if candidates: break
    ply,fen = candidates[len(candidates)//2]
    known.add(fen.split()[0])
    rows.append(dict(game=number,phase=phase,ply=ply,fen=fen,depth=5 if phase=='ending' else 4))
print(json.dumps(rows,indent=2))

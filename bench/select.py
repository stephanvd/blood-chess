"""Recreate the frozen holdout from Lichess's January 2013 standard archive."""
import hashlib, io, json, subprocess, sys
from pathlib import Path
import chess.pgn

archive = Path(sys.argv[1])
assert hashlib.sha256(archive.read_bytes()).hexdigest() == 'aa40b3671fa3cf1072eb182892cd90b0e1e003a4a5943492f64b77e7f3fd1635'
source = io.StringIO(subprocess.check_output(['zstd','-dc',archive],text=True))
known = {c['fen'].split()[0] for c in json.loads(Path('bench/original.json').read_text())}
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

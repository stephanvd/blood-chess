"""Generate diagrams from the same FENs used by the benchmark."""
from pathlib import Path
import json
import chess
import subprocess

fixtures=json.loads(Path("bench/original.json").read_text())
ink="#13292c"
def diagram(index, names, captions, output):
    svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="565" viewBox="0 0 1000 565">',
         '<rect width="1000" height="565" rx="20" fill="#102325"/>']
    def text(x,y,value,size,col="#faf6e9",font="Lato",weight=700):
        svg.append(f'<text x="{x}" y="{y}" text-anchor="middle" fill="{col}" font-size="{size}" font-family="{font}" font-weight="{weight}">{value}</text>')
    for i,name in enumerate(names):
        b=chess.Board(fixtures[index]['fen'])
        move=b.parse_san(name)
        b.push(move)
        replies=b.legal_moves.count()
        pinned=b.is_pinned(chess.BLACK,chess.E7)
        if index:
            assert pinned==(i==0)
            assert len([m for m in b.legal_moves if m.from_square==chess.E7])==i*6
        else: assert replies==20
        x=55+i*490
        text(x+200,44,name,31)
        for file in range(8):
            text(x+file*50+25,491,'abcdefgh'[file],18,'#b3c9c3')
        for rank in range(8):
            y=65+rank*50
            text(x-18,y+32,8-rank,18,'#b3c9c3')
            for file in range(8):
                sq=chess.square(file,7-rank)
                left=x+50*file
                c=['#efe6ca','#84a299'][(rank+file)%2]
                if sq in (move.from_square,move.to_square): c='#f7c459'
                if index and sq==chess.E7: c=['#ed947d','#6dd9be'][i]
                svg.append(f'<rect x="{left}" y="{y}" width="50" height="50" fill="{c}"/>')
                piece=b.piece_at(sq)
                if piece:
                    if piece.color:
                        text(left+25,y+40,piece.unicode_symbol(invert_color=True),44,'#ffffff','DejaVu Sans',400)
                    text(left+25,y+40,piece.unicode_symbol(),44,ink,'DejaVu Sans',400)
        text(x+200,535,f"{captions[i]} · {replies} replies",24,'#aae5cc')
    svg.append('</svg>')
    subprocess.run(['rsvg-convert','-o',f'docs/art/{output}.png'],input=''.join(svg),text=True,check=True)
diagram(0,['Nf3','Nh3'],['Same black moves']*2,'knights')
diagram(28,['Qe3','Qd3'],['Bishop pinned','Bishop free'],'pin')

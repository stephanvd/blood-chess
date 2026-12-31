"""Rebuild the 1600 x 900 social card from the archived match."""
import json
from pathlib import Path
from statistics import median
import subprocess

data=json.loads(Path('bench/runs/fresh.json').read_text())
cases=data['cases']
samples=data['samples_ns']
bg='#102325'
mint='#80efbf'
paper='#fbf6e8'
muted='#adc8c3'
coral='#ff9979'
art=['<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">',
     f'<rect width="1600" height="900" fill="{bg}"/>']

def text(x,y,label,size,color=paper,weight=700,align='start',font='Lato'):
    art.append(f'<text x="{x}" y="{y}" text-anchor="{align}" fill="{color}" font-family="{font}" font-size="{size}" font-weight="{weight}">{label}</text>')

def rect(x,y,w,h,color,r=0):
    art.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"/>')

def win(i):
    times=[median(row[i] for row in samples[name]) for name in ['Blood','chessbit fast','chessbit']]
    return times[0]<min(times[1:])

text(69,92,'♞',80,mint,400,font='DejaVu Sans')
text(160,79,'blood-chess',43)
text(1520,77,'SINGLE THREAD    /    NO TRANSPOSITION CACHE',25,muted,700,'end')
rect(80,122,1440,2,'#345052')
wins=sum(win(i) for i in range(len(cases)))
text(80,235,f'{wins} wins in 100 unseen positions',92,paper,900)
text(83,301,'Blood vs the faster of two chessbit builds on each position',42,muted,400)
for j,(phase,label) in enumerate([('opening','Openings'),('middle','Middlegames'),('ending','Endings')]):
    ix=[i for i,c in enumerate(cases) if c.get('phase')==phase]
    y=382+105*j
    text(81,y+35,label,36)
    for k,i in enumerate(ix):
        rect(340+k*29,y,23,48,mint if win(i) else coral,4)
    text(1518,y+40,f'{sum(win(i) for i in ix)} / {len(ix)}',50,mint,900,'end')
for x,color,label in [(82,mint,'Blood win'),(330,coral,'chessbit win')]:
    rect(x,710,22,22,color,3)
    text(x+38,731,label,29)
text(1518,731,'Median of 63 passes per position',30,muted,400,'end')
rect(80,783,1440,2,'#345052')
text(81,848,'github.com/stephanvd/blood-chess',32)
text(1518,848,'Intel Xeon E3-1270 v6   ·   Perft depths 4 and 5',29,muted,400,'end')
art.append('</svg>')
subprocess.run(['rsvg-convert','-o','launch/benchmark.png'],input=''.join(art),text=True,check=True)

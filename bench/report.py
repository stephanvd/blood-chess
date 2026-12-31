"""Generate Markdown from raw, non-warmup samples. No third-party deps."""
from pathlib import Path
import json
from statistics import median
import sys

runs = Path(sys.argv[1] if len(sys.argv)>1 else 'bench/runs')
def read(name):
    data = json.loads((runs/(name+'.json')).read_text())
    for rows in data['samples_ns'].values():
        assert len(rows)==data['rounds']
        assert all(len(r)==len(data['cases']) and min(r)>0 for r in rows)
    return data

def rate(data,name,indices):
    nodes=sum(data['cases'][i]['nodes'] for i in indices)
    totals=[sum(row[i] for i in indices) for row in data['samples_ns'][name]]
    return nodes*1000/median(totals)

def table(title, data, groups):
    print('##',title+'\n')
    print('| Build | '+' | '.join(groups)+' |')
    print('|---|'+'---:|'*len(groups))
    for name in data['samples_ns']:
        print('| '+name+' | '+' | '.join(f'{rate(data,name,ids):,.2f}' for ids in groups.values())+' |')
    print()

def match(data, fresh=False):
    cases=data['cases']
    assert len(cases)==(100 if fresh else 137)
    if fresh:
        print('## February holdout\n')
        groups={'Fresh':range(100)}
    else:
        print('## Development set\n')
        groups={'All known':range(137),'Standard':range(7),'Games':range(7,37),'Original':range(37),'January':range(37,137)}
    for phase in ('opening','middle','ending'):
        groups[phase.title()]=[i for i,c in enumerate(cases) if c.get('phase')==phase]
    names=['Blood','chessbit fast','chessbit']
    rates=[[rate(data,n,[i]) for n in names] for i in range(len(cases))]
    delta=[100*(b/max(f,d)-1) for b,f,d in rates]
    print('| Set | Wins | Ties | Losses | Median margin | Blood | Fast | Default |')
    print('|---|---:|---:|---:|---:|---:|---:|---:|')
    for key,ids in groups.items():
        margins=[delta[i] for i in ids]
        cells=' | '.join(f'{rate(data,n,ids):,.2f}' for n in names)
        print(f'| {key} | {sum(x>0 for x in margins)} | {margins.count(0)} | {sum(x<0 for x in margins)} | {median(margins):+.2f}% | {cells} |')
    print('\n### February positions\n' if fresh else '\n### Known positions\n')
    print('Rows follow the JSON inputs in order. Lichess game numbers index the corresponding monthly archive, starting at one.\n')
    print('| # | Position | Depth | Leaves | Blood | Fast | Default | Margin |')
    print('|---:|---|---:|---:|---:|---:|---:|---:|')
    for i,c in enumerate(cases):
        label=f"Standard {i+1}" if i<7 and not fresh else f"{c.get('phase','Match')} {c['game']} ply {c['ply']}"
        cells=' | '.join(f'{r:,.2f}' for r in rates[i])
        print(f"| {i+1} | {label} | {c['depth']} | {c['nodes']:,} | {cells} | {delta[i]:+.2f}% |")

print('# Benchmark ledger\n')
print('Millions of legal lines per second. Each suite uses its own median elapsed time. Each margin uses the faster chessbit median for that position. See the [method](README.md) and [raw samples](runs/).\n')
field=read('field')
head=read('match')
fresh=read('fresh')
assert head['cases']+fresh['cases']==field['cases']
assert all(data['rounds']==63 and data['warmups']==2 for data in (fresh,head))
inputs=Path(__file__).parent
def positions(name):
    return json.loads((inputs/(name+'.json')).read_text())

assert head['cases']==positions('original')+positions('holdout')
assert fresh['cases']==positions('fresh')
assert len({r['fen'].split()[0] for r in fresh['cases']})==100
assert {r['fen'].split()[0] for r in fresh['cases']}.isdisjoint(r['fen'].split()[0] for r in head['cases'])
table('Native field, seven passes',field,{'Standard':range(7),'Games':range(7,37),'January':range(37,137),'February':range(137,237)})
times={name:list(map(median,zip(*samples))) for name,samples in field['samples_ns'].items()}
blood=times.pop('Blood')
for label,ids in [('known',range(137)),('February',range(137,237))]:
    wins=sum(blood[i]<min(t[i] for t in times.values()) for i in ids)
    print(f'Blood had the fastest median across the entire field on {wins}/{len(ids)} {label} positions.\n')
table('Short suite, seven passes',read('short'),{'Short':range(7)})
table('Earlier revisions, seven passes',read('history'),{'Standard':range(7)})
table('Serial cache, five passes',read('cache'),{'Standard':range(7),'Start depth 7':[7]})
control=read('endings')
assert [c['fen'] for c in control['cases']]==[c['fen'] for c in head['cases'] if c.get('phase')=='ending']
table('January control, same endings at depth four',control,{'Endings':range(33)})
wins=sum(rate(control,'Blood',[i])>max(rate(control,k,[i]) for k in ('chessbit','chessbit fast')) for i in range(33))
print(f'Blood won {wins}/33 at depth four. [Individual timings](runs/endings.json)\n')
match(fresh,True)
match(head)

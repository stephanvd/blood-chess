"""One logical CPU. Rotate the first program each pass. All times in ns."""
import json
import os
from pathlib import Path
import statistics
import subprocess as sp
import sys
import time

if len(os.sched_getaffinity(0)) != 1:
    sys.exit('Pin the process to one logical CPU with taskset.')
mode = sys.argv[1]
cases = json.loads(Path('bench/original.json').read_text())
cases += json.loads(Path('bench/holdout.json').read_text())
cases += json.loads(Path('bench/fresh.json').read_text())
cases += json.loads(Path('bench/march.json').read_text())
programs = {'Blood': 'perft-native'}
if mode in ('fresh','field'):
    fresh = json.loads(Path('bench/april.json').read_text())
    cases = fresh if mode == 'fresh' else cases + fresh
if mode in ('match','fresh','field','endings'):
    programs.update({'chessbit fast':'chessbit-fast','chessbit':'chessbit-timed'})
    rounds = 63
    if mode == 'endings':
        # Follow-up control after seeing the holdout. Keep the same boards.
        import re
        cases = [dict(c,depth=4) for c in cases[:137] if c.get('phase') == 'ending']
        queries = ''.join(f"position fen {r['fen']}\ngo perft 4\n" for r in cases)
        output = sp.check_output(['target/stockfish'],input=queries+'quit\n',text=True)
        for c,n in zip(cases,re.findall(r'Nodes searched: (\d+)',output),strict=True):
            c['nodes'] = int(n)
    if mode == 'field':
        rounds = 7
        programs.update({'Gigantua':'gigantua','MPerft null':'mperft null','MPerft bulk':'mperft',
                         'GigaChess':'timed-perft giga','cozy-chess':'timed-perft cozy',
                         'Shakmaty':'timed-perft shakmaty','Stockfish 19':'stockfish'})
elif mode == 'history':
    cases = cases[:7]
    programs.update({'Mailbox + bulk':'lists/run','Grouped replies':'groups/run','Rook endings':'rook/run'})
    rounds = 7
elif mode == 'cache':
    cases = cases[:7] + [dict(cases[0],depth=7,nodes=3195901860)]
    programs['Blood cached'] = 'perft-native --cached'
    rounds = 5
else:
    sys.exit('Specify match, fresh, field, endings, history or cache')

payload = ''.join(f"{r['depth']} {r['fen']}\n" for r in cases)
sf = None

def ask(cmd, prefix):
    print(cmd,file=sf.stdin,flush=True)
    for line in sf.stdout:
        if line.startswith(prefix):
            return line.strip()
    raise RuntimeError(cmd)

def measure(program):
    global sf
    if program != 'stockfish':
        output = sp.check_output(('target/'+program).split(),input=payload,text=True,timeout=90)
        return [tuple(map(int,line.split())) for line in output.splitlines()]
    if sf is None:
        sf = sp.Popen(['target/stockfish'],stdin=sp.PIPE,stdout=sp.PIPE,text=True)
        ask('uci','uciok')
        ask('setoption name Threads value 1\nisready','readyok')
    results = []
    for row in cases:
        query = f"position fen {row['fen']}\ngo perft {row['depth']}"
        start = time.perf_counter_ns()
        answer = ask(query,'Nodes searched:')
        elapsed = time.perf_counter_ns()-start
        results.append((int(answer.split()[-1]),elapsed))
    return results

samples = {name:[] for name in programs}
names = list(samples)
try:
    for i in range(rounds+2):
        for j in range(len(names)):
            name = names[(i+j)%len(names)]
            result = measure(programs[name])
            for row,(count,ns) in zip(cases,result,strict=True):
                if count != row['nodes'] or ns <= 0:
                    raise ValueError(name,row,count,ns)
            if i>=2:
                samples[name].append([ns for count,ns in result])
        print(mode,i-1,flush=True)
finally:
    if sf:
        sf.communicate('quit\n')

out = dict(cpu=list(os.sched_getaffinity(0))[0],warmups=2,rounds=rounds,cases=cases,samples_ns=samples)
Path(sys.argv[2]).write_text(json.dumps(out,indent=1)+'\n')
for name,runs in samples.items():
    print(name,round(sum(c['nodes'] for c in cases)*1000/statistics.median(map(sum,runs)),2),'M/s')

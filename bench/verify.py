"""Use the Stockfish 19 CLI to check the original positions and label a sample."""
import json,re,subprocess,sys
from pathlib import Path
original=json.loads(Path('bench/original.json').read_text())
sample=json.loads(Path(sys.argv[1]).read_text())
assert sys.argv[2:] in ([], ['--fresh'], ['--march'], ['--april'])
if sys.argv[2:]:
    original+=json.loads(Path('bench/holdout.json').read_text())
if sys.argv[2:] in (['--march'], ['--april']):
    original+=json.loads(Path('bench/fresh.json').read_text())
if sys.argv[2:] == ['--april']:
    original+=json.loads(Path('bench/march.json').read_text())
layouts = {r['fen'].split()[0] for r in sample}
assert len(layouts) == 100 and layouts.isdisjoint({r['fen'].split()[0] for r in original})
cases=original+sample
assert len(original) in (37,137,237,337) and len(sample)==100
assert len({r['game'] for r in sample})==100
commands=''.join(f"position fen {r['fen']}\ngo perft {r['depth']}\n" for r in cases)
out=subprocess.check_output(['target/stockfish'],input=commands+'quit\n',text=True)
counts=re.findall(r'Nodes searched: (\d+)',out)
assert 'Stockfish 19' in out
for row,count in zip(cases,counts,strict=True):
    assert row.get('nodes',int(count))==int(count)>0
    row['nodes']=int(count)
print(json.dumps(sample,indent=2))

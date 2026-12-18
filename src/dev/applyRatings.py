import csv, io, re, sys
key=lambda s: re.sub(r'\s+(jr|sr|ii|iii|iv)$','',re.sub(r'[^a-z0-9 ]','',s.lower())).strip()
want={}
for l in open(sys.argv[1]):
    t,n,v=l.strip().split('|'); want[(t,key(n))]=int(v)
hit=set()
for (t,_) in list(want):
    pass
teams={t for t,_ in want}
for t in sorted(teams):
    f=f'src/data/rosters/{t}.csv'
    lines=open(f).read().split('\n')
    out=[]
    for line in lines:
        if not line or line.startswith('#') or line.startswith('status'):
            out.append(line); continue
        r=next(csv.reader([line]))
        k=(t,key(r[2]))
        if k in want:
            hit.add(k)
            if r[5]!=str(want[k]): print(t, r[2], r[5], '->', want[k])
            r[5]=str(want[k])
            b=io.StringIO(); csv.writer(b, lineterminator='').writerow(r); line=b.getvalue()
        out.append(line)
    open(f,'w').write('\n'.join(out))
print('not found:', [k for k in want if k not in hit])

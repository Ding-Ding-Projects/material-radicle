# Cuts the icon font of the website down to the icons its shared features use.
#   node scripts/site/build.mjs (stops at the missing icon), then: python3 scripts/site/cut-icons.py
# Needs the Python packages fonttools and brotli.
import os,re
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','')
names=set(re.findall(r'"([a-z0-9_]+)"',open(root+'node_modules/material-symbols/index.d.ts').read()))
js=open(root+'out/site/assets/personal/personal.js').read()
used=sorted({w for w in re.findall(r'(?<=["\'`>])([a-z0-9_]+)(?=["\'`<])',js)} & names)
print(len(names),len(used))
open(root+'site/fonts/icons.txt','w').write('\n'.join(used)+'\n')
from fontTools.ttLib import TTFont
from fontTools import subset
f=TTFont(root+'node_modules/material-symbols/material-symbols-rounded.woff2')
# glyphs through the ligature table
cmap=f.getBestCmap(); rev={v:chr(k) for k,v in cmap.items()}
want=set(used); keep=set()
for l in f['GSUB'].table.LookupList.Lookup:
    for st in l.SubTable:
        st=getattr(st,'ExtSubTable',st)
        if st.LookupType!=4: continue
        for first,ligs in list(st.ligatures.items()):
            left=[g for g in ligs if rev.get(first,'?')+''.join(rev.get(c,'?') for c in g.Component) in want]
            keep|={g.LigGlyph for g in left}
            if left: st.ligatures[first]=left
            else: del st.ligatures[first]
o=subset.Options(); o.layout_features=['*']; o.flavor='woff2'; o.layout_closure=False
s=subset.Subsetter(o); s.populate(text=''.join(set(''.join(used))),glyphs=list(keep)); s.subset(f)
from fontTools.varLib import instancer
axes={a.axisTag:(a.minValue,a.defaultValue,a.maxValue) for a in f['fvar'].axes} ; print(axes)
f=instancer.instantiateVariableFont(f,{'opsz':24,'GRAD':0})
f.flavor='woff2'; f.save(root+'site/fonts/icons.woff2'); print(len(keep))

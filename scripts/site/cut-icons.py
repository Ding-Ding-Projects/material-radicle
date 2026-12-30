# Cuts the icon font of the website down to the icons its shared features use.
#   node scripts/site/build.mjs (stops at the missing icon), then: python3 scripts/site/cut-icons.py
# Needs the Python packages fonttools and brotli.
import glob,os,re
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','')
names=set(re.findall(r'"([a-z0-9_]+)"',open(root+'node_modules/material-symbols/index.d.ts').read()))
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

def ligatures(f):
    rev={v:chr(k) for k,v in f.getBestCmap().items()}
    return {rev.get(a,'?')+''.join(rev.get(c,'?') for c in g.Component) for l in f['GSUB'].table.LookupList.Lookup for st in l.SubTable for st in [getattr(st,'ExtSubTable',st)] if st.LookupType==4 for a,ls in st.ligatures.items() for g in ls}

# The package's own list leaves out older names that still draw an icon.
listed=names
names=ligatures(TTFont(root+'node_modules/material-symbols/material-symbols-rounded.woff2'))
open(root+'site/fonts/older-names.txt','w').write('\n'.join(sorted(names-listed))+'\n')

def words(texts):
    return sorted({w for t in texts for w in re.findall(r'(?<=["\'`> ])([a-z0-9_]+)(?=["\'`< ])',t)} & names)

def cut(used,name):
    f=TTFont(root+'node_modules/material-symbols/material-symbols-rounded.woff2')
    # An icon is a ligature of the letters of its name: keep only the wanted ligatures.
    rev={v:chr(k) for k,v in f.getBestCmap().items()}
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
    o=subset.Options(); o.layout_features=['*']; o.layout_closure=False
    s=subset.Subsetter(o); s.populate(text=''.join(set(''.join(used))),glyphs=list(keep)); s.subset(f)
    f=instancer.instantiateVariableFont(f,{'opsz':24,'GRAD':0})
    f.flavor='woff2'; f.save(root+f'site/fonts/{name}.woff2')
    open(root+f'site/fonts/{name}.txt','w').write('\n'.join(used)+'\n')
    print(name,len(used),'icons',len(keep),'glyphs',os.path.getsize(root+f'site/fonts/{name}.woff2')//1024,'KB')

built=root+'out/site/assets/personal/personal.js'
if os.path.exists(built): cut(words([open(built).read()]),'icons')
boards=glob.glob(root+'design/canvas/*.dc.html')+glob.glob(root+'design/*/canvas/*.dc.html')
spans=set()
for b in boards:
    for t in re.findall(r'class="ms"[^>]*>\s*([a-z0-9_]+)\s*<',open(b).read()): spans.add(t)
print('not in the font:',sorted(spans-names))
# Values that a board's own script puts in: quoted icon names.
quoted=set(words([m for b in boards for m in re.findall(r'<script type="text/x-dc".*?</script>',open(b).read(),re.S)]))
cut(sorted((spans&names)|{q for q in quoted if '_' in q or q in spans}),'board-icons')

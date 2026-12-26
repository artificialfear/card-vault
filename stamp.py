"""Put content hashes on script URLs so phones don't run old files. Run before every commit."""
import hashlib,re
h=lambda f:hashlib.sha256(open(f,'rb').read()).hexdigest()[:10]
s=open('index.html',encoding='utf-8').read()
s=re.sub(r'((?:config|cloud)\.js)\?v=\w+',lambda m:f'{m[1]}?v={h(m[1])}',s)
open('index.html','w',encoding='utf-8').write(s)

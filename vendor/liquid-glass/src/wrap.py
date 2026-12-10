import re,sys
s=open('css/out.css').read()
start=s.index('\n',s.index('@layer theme {'))
# end of theme block: first line that is "}" at column 0 after start
m=re.search(r'\n}\n',s[start:]); tb=start+m.end()
rest=s[tb:]
cut=min([i for i in [rest.find('@property'),rest.find('@layer properties {'),rest.find('@keyframes')] if i>=0])
util,tail=rest[:cut],rest[cut:]
out=s[:tb]+'@scope (.lg-tw) {\n'+util+'}\n'+tail
open('css/lg.css','w').write(out)
print(len(out))

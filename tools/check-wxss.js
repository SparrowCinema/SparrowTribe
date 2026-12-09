// 小程序 WXSS 编译器比浏览器严格，下面这些写法浏览器认、WXSS 整页编译失败（白屏「编译 .wxss 文件错误」）：
// 1. 通配符选择器（*、>*、*+* 等），calc() 里的乘号不算；
// 2. 不带元素或类名、直接以伪类开头的选择器（如 `.a > :first-child`、`:not(.x)`），相当于隐式通配符（2026-12-09 #874 的 `.pl-main > :first-child` 让整个小程序白屏）；
// 3. :where() / :is() / :has() 等较新的伪类函数；
// 4. 花括号不配平。
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const files=[];(function walk(d){for(const n of fs.readdirSync(d)){const p=path.join(d,n);if(fs.statSync(p).isDirectory())walk(p);else if(n.endsWith('.wxss'))files.push(p);}})(path.join(root,'miniprogram'));
const bad=[];
function checkSel(f,raw){
  const sel=raw.trim();if(!sel||sel[0]==='@')return;
  if(/^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/.test(sel))return; // @keyframes 里的帧
  const where=path.relative(root,f)+': '+sel.slice(-80);
  if(/(^|[\s>+~,(])\*/.test(sel)||/\*\s*[:+~>.[]/.test(sel))bad.push('通配符 '+where);
  if(/:(where|is|has|matches)\s*\(/.test(sel))bad.push(':where/:is/:has '+where);
  for(const part of sel.split(','))for(const unit of part.trim().split(/\s*[>+~]\s*|\s+/))if(unit&&unit[0]===':')bad.push('选择器以伪类开头（隐式通配符）'+where);
}
for(const f of files){
  const css=fs.readFileSync(f,'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
  let depth=0,sel='';
  for(const ch of css){
    if(ch==='{'){checkSel(f,sel);sel='';depth++;}
    else if(ch==='}'){depth--;sel='';if(depth<0){bad.push('多余的 } '+path.relative(root,f));depth=0;}}
    else if(ch===';')sel='';
    else sel+=ch;
  }
  if(depth!==0)bad.push('花括号不配平（缺 '+depth+' 个 }）'+path.relative(root,f));
}
if(bad.length){console.error('WXSS 编译器不支持的写法：\n'+bad.join('\n'));process.exit(1);}
console.log('PASS: '+files.length+' WXSS files: no universal or bare-pseudo selectors, no :where/:is/:has, braces balanced.');

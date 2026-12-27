(async()=>{ fridge=[{name:'ביצים',urgent:false}]; loadRecipes(); while(!loaded&&!error) await new Promise(r=>setTimeout(r,300));
const o=[]; const api=recipes.filter(m=>!m.link), web=recipes.filter(m=>m.link);
o.push(`api ${api.length} web ${web.length}; hidden as duplicates: `+WEB_RECIPES.filter(r=>!web.some(w=>w.id===r.id)).map(r=>r.english).join(', '));
const words=s=>new Set(s.toLowerCase().replace(/[^a-z ]/g,' ').split(/\s+/).filter(w=>w.length>3));
WEB_RECIPES.forEach(r=>{const a=words(r.english);const near=api.filter(m=>{const b=words(m.name);const c=[...a].filter(x=>b.has(x)).length;return c>0&&c>=Math.min(a.size,b.size)}).map(m=>m.name);if(near.length)o.push(`near ${r.english}: ${near.slice(0,6).join(' | ')}`)});
const F={ 'ביצים עגבניות בצל שום':'ביצים,עגבניות,בצל,שום','סטודנט':'ביצים,פסטה,טונה,גבינה צהובה,לחם','צמחוני':'חומוס,לימון,טחינה,מלפפונים,עגבניות,פטרוזיליה','עוף':'עוף,תפוחי אדמה,בצל,גזר,אורז','מתוק':'ביצים,קמח,סוכר,חמאה,חלב,בננות','בשר':'בשר טחון,בצל,רסק עגבניות,פסטה'};
for(const[k,v]of Object.entries(F)){fridge=v.split(',').map(name=>({name,urgent:false}));const all=allMeals();const T=t=>{time=t;const f=all.filter(passesTime);time='all';return `${f.length} (top 12 match ${f.length?averageMatch(sortByMatch(f).slice(0,12)):0}%, >=50%: ${f.filter(m=>matchPercent(m)>=50).length}, web ${f.filter(m=>m.link).length})`};
const unk=all.filter(m=>estimateMinutes(m)===Infinity).length;
o.push(`\n[${k}] all ${all.length} | 10: ${T('10')} | 20: ${T('20')} | more: ${T('more')} | unknown ${unk}`);
o.push('  labels: '+LABELS.map(l=>`${l.id} ${all.filter(l.test).length}/${all.filter(m=>matchPercent(m)>=50&&l.test(m)).length}`).join(', '));}
{let q=11;const R=()=>(q=(q*16807)%2147483647)/2147483647;const S=api.filter(m=>estimateMinutes(m)<=20);o.push(`\nSAMPLE <=20 of ${S.length}: `+Array.from({length:14},()=>S[Math.floor(R()*S.length)]).map(m=>`\n* ${m.name} => ${estimateMinutes(m)}: ${m.instructions.replace(/\s+/g,' ').slice(0,420)}`).join(''));}
const names=[...new Set(api.flatMap(m=>m.ingredients.map(i=>i.name.toLowerCase())))];const un=names.filter(n=>!DICTIONARY.has(n));o.push(`\nAPI ingredient names ${names.length}, unknown ${un.length}: ${un.join(', ')}; recipes with unknown: ${api.filter(m=>m.ingredients.some(i=>!DICTIONARY.has(i.name.toLowerCase()))).length}`);
const L=id=>LABELS.find(l=>l.id===id).test;
o.push('API Vegetarian but we say no: '+api.filter(m=>m.category==='Vegetarian'&&!L('vegetarian')(m)).map(m=>m.name+' ['+m.ingredients.map(i=>toHebrew(i.name)).filter(n=>['meat','poultry','pork','gelatin','fish','seafood'].some(g=>GROUPS[g].includes(n))||!DICTIONARY.has(n)).join('+')+']').join('; '));
o.push('API Vegan but we say no: '+api.filter(m=>m.category==='Vegan'&&!L('vegan')(m)).map(m=>m.name+' ['+m.ingredients.map(i=>toHebrew(i.name)).filter(n=>['meat','poultry','pork','gelatin','fish','seafood','dairy','egg','honey'].some(g=>GROUPS[g].includes(n))||!DICTIONARY.has(n)).join('+')+']').join('; '));
o.push('We say vegetarian but API category is meat/fish: '+api.filter(m=>['Beef','Chicken','Lamb','Pork','Goat','Seafood'].includes(m.category)&&L('vegetarian')(m)).map(m=>m.name+' ['+m.ingredients.map(i=>i.name).join(',')+']').join('; '));
let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
for(const id of ['kosher','vegan','gluten-free','keto','dairy-free']){const y=api.filter(L(id));o.push(`\n${id} yes ${y.length}: `+Array.from({length:7},()=>y[Math.floor(rnd()*y.length)]).map(m=>m.name+' ['+m.ingredients.map(i=>i.name).join(',')+']').join('\n   '));}
const G=(k,f)=>{const c={};web.forEach(m=>{const v=f(m);c[v]=(c[v]||0)+1});return k+': '+JSON.stringify(c)};
o.push('\nWEB '+G('category',m=>m.category),G('area',m=>m.area),G('time',m=>m.minutes<=10?'<=10':m.minutes<=20?'11-20':'>20'),'labels '+LABELS.map(l=>`${l.id} ${web.filter(l.test).length}`).join(', '));
const pre=document.createElement('pre');pre.id='audit';pre.textContent='AUDITDONE\n'+o.join('\n');document.body.replaceChildren(pre);pre.style.whiteSpace='pre-wrap';})();

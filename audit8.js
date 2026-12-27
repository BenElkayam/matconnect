
const P=new URLSearchParams(location.search);const seed=Number(P.get('seed')||11),N=Number(P.get('n')||30),STR=P.get('strat');
(async()=>{ fridge=[{name:'ביצים',urgent:false}]; loadRecipes(); while(!loaded&&!error) await new Promise(r=>setTimeout(r,300));
const o=[];const api=recipes.filter(m=>!m.link);
const F={'eggs-tomato':'ביצים,עגבניות,בצל,שום','student':'ביצים,פסטה,טונה,גבינה צהובה,לחם','veg':'חומוס,לימון,טחינה,מלפפונים,עגבניות,פטרוזיליה','chicken':'עוף,תפוחי אדמה,בצל,גזר,אורז','sweet':'ביצים,קמח,סוכר,חמאה,חלב,בננות','meat':'בשר טחון,בצל,רסק עגבניות,פסטה'};
const g=l=>LEVELS.map(L=>l.filter(m=>findLevel(m)===L).length).join('/');
o.push('API '+api.length+' '+g(api)+' all '+recipes.length+' '+g(recipes));
o.push(Object.entries(F).map(([k,v])=>{fridge=v.split(',').map(name=>({name,urgent:false}));return k+' '+g(allMeals())}).join(' | '));
const h={};api.forEach(m=>{const p=hardPoints(m);h[p]=(h[p]||0)+1});o.push('points '+JSON.stringify(h));
o.push('signs '+HARD_SIGNS.map(s=>s.text.slice(0,16)+':'+api.filter(s.test).length).join(', '));
o.push('no steps '+api.filter(m=>m.instructions.length<200).map(m=>m.name+'('+m.instructions.length+','+hardPoints(m)+')').join('; '));
const T={};api.forEach(m=>{const t=timeText(m)||'-';T[t]=(T[t]||0)+1});o.push('time '+JSON.stringify(T));
let q=seed;const R=()=>(q=(q*16807)%2147483647)/2147483647;const pick=(l,n)=>{l=[...l];const r=[];while(r.length<n&&l.length)r.push(l.splice(Math.floor(R()*l.length),1)[0]);return r};
const S=STR?LEVELS.flatMap(L=>pick(api.filter(m=>findLevel(m)===L),N/3)):pick(api,N);
let k=0;S.forEach(m=>o.push(`#${++k} ${m.name} [${hardPoints(m)}: ${HARD_SIGNS.filter(s=>s.test(m)).map(s=>s.text.slice(0,12)).join('+')}] foods ${countFoods(m)} steps ${countSteps(m)} time ${timeText(m)||'-'}: ${m.instructions.replace(/\s+/g,' ').slice(0,1000)}${m.instructions.length>1000?' ...('+m.instructions.length+')':''}`));
const pre=document.createElement('pre');pre.textContent='AUDITDONE\n'+o.join('\n');document.body.replaceChildren(pre);pre.style.whiteSpace='pre-wrap';})();

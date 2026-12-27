const oldEst=(()=>{const TIME_WORDS = [
  [/\bone\b/g, '1'], [/\btwo\b/g, '2'], [/\bthree\b|\ba few\b|\bseveral\b/g, '3'], [/\bfour\b/g, '4'], [/\bfive\b/g, '5'],
  [/\bsix\b/g, '6'], [/\bten\b/g, '10'], [/\bfifteen\b/g, '15'], [/\btwenty\b/g, '20'], [/\bthirty\b/g, '30'], [/\bforty\b/g, '40'],
  [/\b(keeps?|stored?) (for|up to|in|well)\b([^.]|\.\d)*/g, ''], // זמן אחסון הוא לא זמן הכנה
  [/\bup to \d+ (days|weeks|months)/g, ''],
  [/half an hour|חצי שעה/g, '30 min'],
  [/רבע שעה/g, '15 min'],
  [/\ban hour and a half/g, '1.5 hours'],
  [/(\d+) and a half hours/g, '$1.5 hours'],
  [/\ban hour/g, '1 hour'],
  [/שעתיים/g, '2 שעות'],
  [/(^|[^\d]\s|ל)שעה/g, '$1 1 שעה'],
  [/overnight/g, '8 hours'],
  [/(\d+) (more|extra|additional)/g, '$1'], // "10 more minutes"
];

// שלבים של המתנה ארוכה: הקפאה, קירור, השריה והתפחה
const WAITING = /freez|chill|refrigerat|marinat|\brise\b|\bproof|doubled in size/;

// כמה דקות יש בכל יחידה
const MINUTES_PER_UNIT = [[/^(min|דק)/, 1], [/^(h|שע)/, 60], [/^day/, 1440], [/^week/, 10080]];

// מחברת את כל הזמנים שכתובים בהוראות. Infinity = אין זמן בהוראות.
// "Fry 5 minutes, then bake for 10 to 15 minutes" ← 5 + 15 = 20
function estimateMinutes(meal) {
  if (meal.minutes) return meal.minutes;
  const text = TIME_WORDS.reduce((result, [words, number]) => result.replace(words, number), toDecimals(meal.instructions));
  // מספר, אולי טווח ("10-15"), ואז יחידה. בטווח לוקחים את המספר הגבוה
  const pattern = /([\d.]+)(?:\s*(?:-|–|to|or)\s*([\d.]+))?[\s-]*(min(?:ute)?s?\b|hours?\b|hrs?\b|days?\b|weeks?\b|דק|שע)/g;
  const found = [...text.matchAll(pattern)];
  if (found.length === 0) return Infinity;
  const total = found.reduce((sum, [, from, to, unit]) => {
    const [, minutes] = MINUTES_PER_UNIT.find(([name]) => name.test(unit));
    return sum + Number(to ?? from) * minutes;
  }, 0);
  if (total < 5) return Infinity; // כנראה כתוב שם רק הזמן של שלב אחד
  if (total <= 20 && WAITING.test(text)) return Infinity; // יש הקפאה או התפחה, וזמן ההמתנה לא כתוב
  return total;
}

return estimateMinutes})();

(async()=>{ fridge=[{name:'ביצים',urgent:false}]; loadRecipes(); while(!loaded&&!error) await new Promise(r=>setTimeout(r,300));
const o=[]; const api=recipes.filter(m=>!m.link);const c=(f,t)=>api.filter(m=>f(m)<=t).length;
o.push(`API ${api.length}; <=10 old ${c(oldEst,10)} new ${c(estimateMinutes,10)}; <=20 old ${c(oldEst,20)} new ${c(estimateMinutes,20)}; unknown old ${api.filter(m=>oldEst(m)===Infinity).length} new ${api.filter(m=>estimateMinutes(m)===Infinity).length}`);
const F={'shakshuka':'ביצים,עגבניות,בצל,שום','student':'ביצים,פסטה,טונה,גבינה צהובה,לחם','veg':'חומוס,לימון,טחינה,מלפפונים,עגבניות,פטרוזיליה','chicken':'עוף,תפוחי אדמה,בצל,גזר,אורז','sweet':'ביצים,קמח,סוכר,חמאה,חלב,בננות','meat':'בשר טחון,בצל,רסק עגבניות,פסטה'};
for(const[k,v]of Object.entries(F)){fridge=v.split(',').map(name=>({name,urgent:false}));const all=allMeals();const n=(f,a,b)=>all.filter(m=>f(m)>a&&f(m)<=b).length;const w=t=>all.filter(m=>m.link&&m.minutes<=t);
const g=f=>[n(f,-1,10),n(f,-1,20),all.filter(m=>f(m)>20&&f(m)<Infinity).length,all.filter(m=>f(m)===Infinity).length].join('/');
o.push(`${k} all ${all.length}: old ${g(oldEst)} new ${g(estimateMinutes)} | web10 ${w(10).length} web20 ${w(20).length}, web20>=50% ${w(20).filter(m=>matchPercent(m)>=50).length} | top<=10: ${sortByMatch(all.filter(m=>estimateMinutes(m)<=10)).slice(0,8).map(m=>m.name+' '+matchPercent(m)+'%').join(', ')} | top<=20: ${sortByMatch(all.filter(m=>estimateMinutes(m)<=20)).slice(0,12).map(m=>m.name+' '+matchPercent(m)+'%').join(', ')}`);}
const show=m=>`* ${m.name} [${m.ingredients.length} ing] old ${oldEst(m)} new ${estimateMinutes(m)}: ${m.instructions.replace(/\s+/g,' ').slice(0,1300)}`;
o.push('--- ALL <=20 new');api.filter(m=>estimateMinutes(m)<=20).sort((a,b)=>estimateMinutes(a)-estimateMinutes(b)).forEach(m=>o.push(show(m)));
const keys={};api.forEach(m=>{const k=m.name.toLowerCase().replace(/\brecipe\b/g,'').replace(/[^a-z]/g,'');(keys[k]=keys[k]||[]).push(m.name)});o.push('DUP '+Object.values(keys).filter(a=>a.length>1).map(a=>a.join(' = ')).join('; '));
const pre=document.createElement('pre');pre.textContent='AUDITDONE\n'+o.join('\n');document.body.replaceChildren(pre);pre.style.whiteSpace='pre-wrap';})();

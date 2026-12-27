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

const prepOnly=m=>m.minutes||(oldEst(m)===Infinity?Infinity:oldEst(m)+m.ingredients.length);
const txt=m=>TIME_WORDS.reduce((r,[w,n])=>r.replace(w,n),toDecimals(m.instructions));
const strictOnly=m=>m.minutes||(oldEst(m)<=20&&hasHiddenTime(txt(m))?Infinity:oldEst(m));
const both=m=>estimateMinutes(m);
(async()=>{ fridge=[{name:'ביצים',urgent:false}]; loadRecipes(); while(!loaded&&!error) await new Promise(r=>setTimeout(r,300));
const o=[]; const api=recipes.filter(m=>!m.link);const V={today:oldEst,prep:prepOnly,strict:strictOnly,both};
const band=x=>x<=10?'10':x<=20?'20':x<Infinity?'more':'?';
const F={'eggs-tomato':'ביצים,עגבניות,בצל,שום','student':'ביצים,פסטה,טונה,גבינה צהובה,לחם','veg':'חומוס,לימון,טחינה,מלפפונים,עגבניות,פטרוזיליה','chicken':'עוף,תפוחי אדמה,בצל,גזר,אורז','sweet':'ביצים,קמח,סוכר,חמאה,חלב,בננות','meat':'בשר טחון,בצל,רסק עגבניות,פסטה'};
o.push('bands <=10 / 11-20 / >20 / unknown');
for(const[n,f]of Object.entries(V)){const g=l=>['10','20','more','?'].map(b=>l.filter(m=>band(f(m))===b).length).join('/');o.push(`${n}: API ${g(api)} `+Object.entries(F).map(([k,v])=>{fridge=v.split(',').map(name=>({name,urgent:false}));return k+' '+g(allMeals())}).join(' | '));}
let q=11;const R=()=>(q=(q*16807)%2147483647)/2147483647;const pick=(l,n)=>{l=[...l];const r=[];while(r.length<n&&l.length)r.push(l.splice(Math.floor(R()*l.length),1)[0]);return r};
const T=api.filter(m=>oldEst(m)<=10),M=pick(api.filter(m=>oldEst(m)>10&&oldEst(m)<=20),18),L=pick(api.filter(m=>oldEst(m)>20&&oldEst(m)<Infinity),12);
let k=0;const show=(n)=>m=>`#${++k} ${m.name} {${m.ingredients.length}} ${Object.values(V).map(f=>f(m)===Infinity?'?':Math.round(f(m))).join(',')}: ${m.instructions.replace(/\s+/g,' ').replace(/step \d /g,'').slice(0,n)}`;
o.push('today,prep,strict,both','=== TODAY <=10 ('+T.length+')',...T.map(show(620)),'=== TODAY 11-20 sample',...M.map(show(620)),'=== TODAY >20 sample',...L.map(show(420)));
const pre=document.createElement('pre');pre.textContent='AUDITDONE\n'+o.join('\n');document.body.replaceChildren(pre);pre.style.whiteSpace='pre-wrap';})();

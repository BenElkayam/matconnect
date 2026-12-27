// ההערכות והמאפיינים: כמה זמן לוקח המתכון, ולמי הוא מתאים.
// כל הפונקציות כאן מקבלות מתכון ומחזירות תשובה. הן לא משנות את ה-state ולא כותבות לדף

// "כמה זמן יש לכם?" בוחרים אפשרות אחת
const TIMES = [
  { id: '10', text: "עד 10 דק'", test: (minutes) => minutes <= 10 },
  { id: '20', text: "עד 20 דק'", test: (minutes) => minutes <= 20 },
  { id: 'more', text: "מעל 20 דק'", test: (minutes) => minutes > 20 && minutes < Infinity },
];

// "מה מתאים לכם?" הראשונים (main) מוצגים תמיד, והשאר מתחת ל"עוד".
// כדי להוסיף מאפיין מוסיפים כאן שורה
const LABELS = [
  { id: 'kosher', text: 'כשר לפי המצרכים', test: isKosher, main: true },
  { id: 'vegetarian', text: 'צמחוני', test: (meal) => isWithout(meal, ['meat', 'poultry', 'pork', 'gelatin', 'fish', 'seafood']), main: true },
  { id: 'vegan', text: 'טבעוני', test: (meal) => isWithout(meal, ['meat', 'poultry', 'pork', 'gelatin', 'fish', 'seafood', 'dairy', 'egg', 'honey']), main: true },
  { id: 'dairy-free', text: 'בלי חלב', test: (meal) => isWithout(meal, ['dairy']) },
  { id: 'gluten-free', text: 'בלי גלוטן', test: (meal) => isWithout(meal, ['gluten']) },
  { id: 'keto', text: 'קטוגני', test: (meal) => isWithout(meal, ['sugar', 'starch', 'otherCarbs']) },
  { id: 'protein', text: 'עשיר בחלבון', test: isHighProtein, main: true },
  { id: 'low-fat', text: 'מעט שומן', test: isLowFat },
  { id: 'light', text: 'קל יחסית', test: isLight },
];

// ---------- זמן ----------
// ב-API אין זמן, קלוריות או מספר מנות. לכן אלה הערכות בלבד, וכך הן גם מוצגות.
// במתכונים מ-recipes.js הזמן כתוב במקור, ואז לא צריך להעריך

// ביטויים של זמן, ואיך כותבים אותם במספרים. הסדר חשוב: קודם מספרים במילים
const TIME_WORDS = [
  [/\bone\b/g, '1'], [/\btwo\b|\ba couple of\b/g, '2'], [/\bthree\b|\ba few\b|\bseveral\b/g, '3'], [/\bfour\b/g, '4'], [/\bfive\b/g, '5'],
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

// סימנים לעבודה ארוכה. מתכון שיש בו מילה כזאת הוא אף פעם לא מהיר
const LONG_WORK = ['dough', 'knead', 'yeast', 'soak', 'marinat', 'overnight', 'freez', 'rise', 'proof', 'oven', 'batches',
  'deep fry', 'deep-fry', 'deep fried', 'deep pan', 'barbecue', 'see recipe', 'slow cook', 'pressure cook'];
// שלבים שלוקחים זמן. אם שלב כזה מופיע בלי זמן לידו, הזמן האמיתי ארוך ממה שכתוב
const SLOW_STEPS = ['bake', 'baking', 'roast', 'grill', 'broil', 'boil', 'simmer', 'steam', 'stew', 'braise', 'poach', 'cool', 'refrigerat', 'fridge',
  'chill ', 'to rest', 'until tender', 'until soft', 'cook until', 'fry until', 'reduce until', 'continue to cook', 'turn the', 'turn it', 'turn them', 'turn over', 'flip', 'instructions', 'directions'];
const PREP_PER_FOOD = 1; // דקת הכנה לכל מצרך: לשטוף, לחתוך, למדוד

// כמה דקות יש בכל יחידה
const MINUTES_PER_UNIT = [[/^(min|דק)/, 1], [/^(h|שע)/, 60], [/^day/, 1440], [/^week/, 10080]];

// מספר, אולי טווח ("10-15"), ואז יחידה. בטווח לוקחים את המספר הגבוה
const TIME_PATTERN = /([\d.]+)(?:\s*(?:-|–|to|or)\s*([\d.]+))?[\s-]*(min(?:ute)?s?\b|hours?\b|hrs?\b|days?\b|weeks?\b|דק|שע)/g;

// כמה דקות לוקח המתכון, בהערכה: הזמנים שכתובים בהוראות, ועוד דקה לכל מצרך. Infinity = לא ידוע.
// "Fry 5 minutes, then cook for 10 to 15 minutes" עם 4 מצרכים ← 5 + 15 + 4 = 24
function estimateMinutes(meal) {
  if (meal.minutes) return meal.minutes;
  const text = TIME_WORDS.reduce((result, [words, number]) => result.replace(words, number), toDecimals(meal.instructions));
  const found = [...text.matchAll(TIME_PATTERN)];
  if (found.length === 0) return Infinity;
  const cooking = found.reduce((sum, [, from, to, unit]) => {
    const [, minutes] = MINUTES_PER_UNIT.find(([name]) => name.test(unit));
    return sum + Number(to ?? from) * minutes;
  }, 0);
  const total = cooking + meal.ingredients.length * PREP_PER_FOOD;
  return total <= 20 && hasHiddenTime(text) ? Infinity : total;
}

// האם יש בהוראות עבודה שלא כתוב כמה זמן היא לוקחת? אז אי אפשר להבטיח שהמתכון מהיר
function hasHiddenTime(text) {
  const steps = text.split(/\.\s|\n/); // כל משפט הוא שלב
  return LONG_WORK.some((word) => text.includes(word))
    || steps.some((step) => SLOW_STEPS.some((word) => step.includes(word)) && step.search(TIME_PATTERN) === -1);
}

// הופכת שברים בטקסט למספרים: "1 1/2 Cups" ← "1.5 cups", "½" ← "0.5", "1,000" ← "1000"
function toDecimals(text) {
  return String(text ?? '').toLowerCase()
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/⅓/g, ' 1/3').replace(/⅔/g, ' 2/3').replace(/⅛/g, ' 1/8')
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/(?:(\d+)[\s-]+)?(\d+)\/(\d+)/g, (match, whole, top, bottom) => String(Number(whole ?? 0) + top / bottom));
}

function timeText(meal) {
  const minutes = estimateMinutes(meal);
  if (meal.minutes) return `${minutes} דק'`; // זמן מדויק מהמקור
  if (minutes === Infinity) return 'זמן לא ידוע';
  if (minutes <= 10) return "הערכה: עד 10 דק'";
  if (minutes <= 20) return "הערכה: עד 20 דק'";
  if (minutes <= 60) return 'הערכה: עד שעה';
  return 'הערכה: יותר משעה';
}

// ---------- כמויות ותזונה ----------
// כמה גרם (או מ"ל) יש ביחידות של משקל ונפח
const METRIC = { g: 1, gr: 1, gram: 1, grams: 1, ml: 1, גרם: 1, 'מ"ל': 1, kg: 1000, 'ק"ג': 1000, l: 1000, cl: 10 };

// כמה גרם בערך יש בכמות: "500g" ← 500, "2 tbs" ← 30, "1/2 cup" ← 100. null אם אין מספר.
// pieceGrams = כמה שוקלת חתיכה אחת, כשכתוב רק "2"
function toGrams(measure, pieceGrams = 100) {
  const text = toDecimals(measure).replace(/(\d+)\s*x\s*(\d+)/, (match, times, size) => String(times * size)); // "2 x 400g"
  const metric = text.match(/([\d.]+)\s*(?:(kg|grams?|gr|g|ml|cl|l)\b|(ק"ג|גרם|מ"ל))/); // משקל כתוב תמיד עדיף: "3 rashers (100g)"
  if (metric) return Number(metric[1]) * METRIC[metric[2] ?? metric[3]];

  const range = text.match(/([\d.]+)(?:\s*(?:-|–|to)\s*([\d.]+))?/); // "2-3 tbs": לוקחים את הגבוה
  if (!range) return null;
  const unit = GRAMS_PER_UNIT.find(([pattern]) => pattern.test(text));
  return Number(range[2] ?? range[1]) * (unit ? unit[1] : pieceGrams);
}

// כמה גרם יש במתכון ממצרכים של קבוצה אחת. כמות שלא כתובה נחשבת 50 גרם
function gramsOf(meal, group) {
  return meal.ingredients
    .filter((item) => isInGroup(item, group))
    .reduce((sum, item) => {
      const pieceGrams = toHebrew(item.name) === 'ביצים' ? 50 : 100;
      return sum + (toGrams(item.measure, pieceGrams) ?? 50);
    }, 0);
}

// במתכון שהמשתמש הוסיף אין כמויות, ולכן לא מעריכים בו תזונה
function isHighProtein(meal) {
  return meal.category !== 'Own' && gramsOf(meal, 'protein') >= 400;
}

function isLowFat(meal) {
  const isFried = /deep.?(fat|fry|fried)|cm of [a-z ]*oil|טיגון עמוק/i.test(meal.instructions);
  const hasSkin = meal.ingredients.some((item) => /thigh|leg|wing|drumstick/i.test(item.name)); // עוף עם עור
  const allKnown = isWithout(meal, []); // מצרך לא מוכר יכול להיות שמן
  return meal.category !== 'Own' && allKnown && !isFried && !hasSkin && gramsOf(meal, 'fatty') <= 30; // שתי כפות לכל המתכון
}

function isLight(meal) {
  return isLowFat(meal) && gramsOf(meal, 'sugar') + gramsOf(meal, 'starch') <= 250;
}

// ---------- מאפיינים לפי קבוצות המצרכים (GROUPS ב-foods.js) ----------
function isInGroup(item, group) {
  return GROUPS[group].includes(toHebrew(item.name));
}

// גם סוג המנה נחשב: יש ב-API מתכון חזיר ששכחו לכתוב בו את החזיר ברשימת המצרכים
function hasGroup(meal, groups) {
  return groups.includes(CATEGORY_GROUPS[meal.category]) || meal.ingredients.some((item) => groups.some((group) => isInGroup(item, group)));
}

// האם אין במתכון אף מצרך מהקבוצות. מצרך שלא במילון הוא לא ידוע, ואז התשובה היא לא
function isWithout(meal, groups) {
  const allKnown = meal.ingredients.every((item) => DICTIONARY.has(item.name.toLowerCase()));
  return allKnown && !hasGroup(meal, groups);
}

// בלי חזיר, פירות ים וג'לטין, ובלי בשר וחלב יחד. בלי בדיקה של תעודת כשרות או שחיטה
function isKosher(meal) {
  const mixesMeatAndDairy = hasGroup(meal, ['meat', 'poultry']) && hasGroup(meal, ['dairy']);
  return isWithout(meal, ['pork', 'seafood', 'gelatin']) && !mixesMeatAndDairy;
}

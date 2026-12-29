// סוגי המנות, ההערכות והמאפיינים: מה זה, כמה עבודה יש בו, ולמי הוא מתאים.
// כל הפונקציות כאן מקבלות מתכון ומחזירות תשובה. הן לא משנות את ה-state ולא כותבות לדף

// "מה בא לכם?" סוגי המנות. מתכון יכול להתאים לכמה סוגים: מרק עוף הוא גם מרק וגם עוף.
// ב-API אין סוג של מרקים, ולכן מזהים אותם לפי השם. כדי להוסיף סוג מוסיפים כאן שורה
const TYPES = [
  { id: 'soup', text: 'מרקים', test: (meal) => isNamed(meal, /מרק|soup|chowder|bisque|bors?ch|bortsch|gazpacho|ajo blanco|\bpho\b|ramen|laksa|tom (kha|yum)|ch?orba|rosol|ribollita|pistou|tarator|thai.*broth/i) },
  { id: 'meat', text: 'בשר', test: (meal) => isMadeOf(meal, ['Beef', 'Lamb', 'Goat', 'Pork'], ['meat', 'pork']) },
  { id: 'chicken', text: 'עוף', test: (meal) => isMadeOf(meal, ['Chicken'], ['poultry']) },
  { id: 'fish', text: 'דגים', test: (meal) => isMadeOf(meal, ['Seafood'], ['fish', 'seafood']) },
  { id: 'pasta', text: 'פסטה ואטריות', test: (meal) => meal.category === 'Pasta' || (meal.category !== 'Dessert' && isNamed(meal, /פסטה|ספגטי|אטריות|pasta|spaghetti|noodle|linguine|penne|rigatoni|lasagn|cannelloni|fett?uc|lo mein|pad (thai|see ew)|udon|chow fun|mee goreng|fideu/i)) },
  { id: 'veggie', text: 'מנות צמחוניות', test: (meal) => ['Vegetarian', 'Vegan'].includes(meal.category) || (['Starter', 'Miscellaneous'].includes(meal.category) && isWithout(meal, ['meat', 'poultry', 'fish', 'seafood', 'pork'])) },
  { id: 'side', text: 'סלטים ותוספות', test: (meal) => meal.category === 'Side' || isNamed(meal, /סלט|salad|slaw/i) },
  { id: 'breakfast', text: 'ארוחת בוקר', test: (meal) => meal.category === 'Breakfast' },
  { id: 'dessert', text: 'קינוחים', test: (meal) => meal.category === 'Dessert' },
  { id: 'own', text: 'המתכונים שלי', test: (meal) => meal.category === 'Own' },
];

// "כמה להשקיע?" בוחרים אפשרות אחת. max = עד כמה נקודות קושי מותר ברמה הזאת
const LEVELS = [
  { id: 'easy', text: 'קל', max: 2 },
  { id: 'medium', text: 'בינוני', max: 4 },
  { id: 'hard', text: 'מושקע', max: Infinity },
];

// סימני הקושי, וכמה נקודות שווה כל אחד. כדי לשנות את הכלל משנים כאן שורה
const HARD_SIGNS = [
  { points: 1, text: 'יותר מ-8 מצרכים, בלי מצרכי בסיס', test: (meal) => countFoods(meal) > 8 },
  { points: 1, text: 'יותר מ-12 מצרכים, בלי מצרכי בסיס', test: (meal) => countFoods(meal) > 12 },
  { points: 1, text: 'יותר מ-12 שלבים', test: (meal) => countSteps(meal) > 12 },
  { points: 1, text: 'טיגון', test: (meal) => mentions(meal, /\bfry|fried|saut|brown the|sear|טיגון|מטגנים|מקפיצים|משחימים|מזהיבים|צורבים/) },
  { points: 1, text: 'בישול בסיר', test: (meal) => mentions(meal, /boil|simmer|poach|steam|מבשלים|רתיחה|מרתיחים/) },
  { points: 1, text: 'תנור או גריל', test: (meal) => mentions(meal, /oven|bake|roast|grill|broil|barbecue|תנור|אופים|צולים/) },
  { points: 1, text: 'שני דברים במקביל', test: (meal) => mentions(meal, /meanwhile|for the (sauce|filling|topping|dressing|marinade)|בינתיים|מחבת נפרדת/) },
  { points: 1, text: 'עיצוב ביד או ציפוי', test: (meal) => mentions(meal, /patties|into balls|meatballs|skewer|breadcrumbs|dredge|קציצות|כדורים|לביבות|קורצים|מצפים|ציפוי/) },
  { points: 2, text: 'בצק', test: (meal) => mentions(meal, /dough|knead|yeast|pastry|בצק|שמרים|מרדדים/) },
  { points: 2, text: 'מילוי או גלגול', test: (meal) => mentions(meal, /stuff|filling|wrapper|roll (it |them )?up|ממלאים (אותם|את הפלפלים|כל)|מילוי|מלית/) },
  { points: 2, text: 'טיגון בשמן עמוק', test: (meal) => mentions(meal, /deep.?(fat|fry|fried|pan)|(inch(es)?|cm) of [a-z ]*oil|oil reaches|(טיגון|שמן) עמוק/) },
  { points: 3, text: 'שלב עדין, כמו קצף ביצים, קרמל או ג\'לטין', test: (meal) => mentions(meal, /egg whites|peaks|caramel(?!i)|curdl|gelatin|חלבונים|ג'לטין/) },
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
  { id: 'light', text: 'ארוחה קלה', test: isLight },
];

// ---------- סוג המנה ----------
function isNamed(meal, pattern) {
  return pattern.test(`${meal.name} ${meal.english ?? ''}`);
}

// לפי הסוג שכתוב במתכון. ב"שונות" ובמתכון שלכם הסוג לא אומר מה יש בו, ולכן בודקים את המצרכים
function isMadeOf(meal, categories, groups) {
  return categories.includes(meal.category) || (['Miscellaneous', 'Own'].includes(meal.category) && hasGroup(meal, groups));
}

// ---------- רמת קושי ----------
function mentions(meal, pattern) {
  return pattern.test(String(meal.instructions ?? '').toLowerCase()); // במתכון שמור ישן אולי אין הוראות
}

// כמה מצרכים צריך להכין. שמן, מלח ותבלינים בסיסיים לא נספרים
function countFoods(meal) {
  return meal.ingredients.filter((item) => !BASIC_NAMES.includes(toHebrew(item.name))).length;
}

// כל משפט בהוראות הוא שלב
function countSteps(meal) {
  return String(meal.instructions ?? '').split(/[.!]\s|\n/).filter((step) => step.trim().length > 12).length;
}

function hardPoints(meal) {
  return HARD_SIGNS.filter((sign) => sign.test(meal)).reduce((sum, sign) => sum + sign.points, 0);
}

// הרמה הראשונה שהנקודות של המתכון נכנסות בה.
// במתכון שהנקודות מטעות בו הרמה נקבעה ביד, והיא כתובה בשדה level בקובץ הנתונים
function findLevel(meal) {
  const points = hardPoints(meal);
  return LEVELS.find((level) => level.id === meal.level) ?? LEVELS.find((level) => points <= level.max);
}

// ---------- זמן ----------
// ב-API אין שדה של זמן. במתכונים מ-recipes.js הזמן כתוב במקור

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
  [/כמה שעות/g, '3 שעות'],
  [/(?<!ב)לילה/g, '8 שעות'], // לא "בלילה", שהיא בצק נוזלי
  [/שעה וחצי/g, '1.5 שעות'],
  [/(^|[^\d]\s|ל|כ)שעה/g, '$1 1 שעה'],
  [/overnight/g, '8 hours'],
  [/(\d+) (more|extra|additional)/g, '$1'], // "10 more minutes"
];

// כמה דקות יש בכל יחידה
const MINUTES_PER_UNIT = [[/^(min|דק)/, 1], [/^(h|שע)/, 60], [/^day/, 1440], [/^week/, 10080]];

// מספר, אולי טווח ("10-15"), ואז יחידה. בטווח לוקחים את המספר הגבוה
const TIME_PATTERN = /([\d.]+)(?:\s*(?:-|–|to|or)\s*([\d.]+))?[\s-]*(min(?:ute)?s?\b|hours?\b|hrs?\b|days?\b|weeks?\b|דק|שע)/g;

// סכום הזמנים שכתובים בהוראות, בדקות. "Fry 5 minutes, then cook for 10 to 15 minutes" ← 5 + 15 = 20
function writtenMinutes(meal) {
  const text = TIME_WORDS.reduce((result, [words, number]) => result.replace(words, number), toDecimals(meal.instructions));
  return [...text.matchAll(TIME_PATTERN)].reduce((sum, [, from, to, unit]) => {
    const [, minutes] = MINUTES_PER_UNIT.find(([name]) => name.test(unit));
    return sum + Number(to ?? from) * minutes;
  }, 0);
}

// הופכת שברים בטקסט למספרים: "1 1/2 Cups" ← "1.5 cups", "½" ← "0.5", "1,000" ← "1000"
function toDecimals(text) {
  return String(text ?? '').toLowerCase()
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/⅓/g, ' 1/3').replace(/⅔/g, ' 2/3').replace(/⅛/g, ' 1/8')
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/(?:(\d+)[\s-]+)?(\d+)\/(\d+)/g, (match, whole, top, bottom) => String(Number(whole ?? 0) + top / bottom));
}

// זמן מדויק אם הוא כתוב במקור. אחרת רק מזהירים כשברור שזה ארוך, כי קל לא תמיד אומר מהיר
function timeText(meal) {
  if (meal.minutes > 119) return `כ-${Math.round(meal.minutes / 60)} שעות`;
  if (meal.minutes) return `${meal.minutes} דק'`;
  const isLong = writtenMinutes(meal) > 60 || mentions(meal, /yeast|slow cooker|doubled|until (firm|frozen)/);
  return isLong ? 'לוקח יותר משעה' : '';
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

  // "¼ כוס לבצק, 2 כפות לטיגון": מחברים את החלקים. חלק נוסף נספר רק אם יש בו יחידת מידה
  const [first, ...others] = text.split(/,|ועוד/).map(amountOf);
  if (first === null) return null;
  return others.reduce((sum, amount) => sum + (amount?.unit ? amount.number * amount.unit : 0), first.number * (first.unit ?? pieceGrams));
}

// "2-3 כפות" ← { number: 3, unit: 15 }. null אם אין מספר
function amountOf(text) {
  const range = text.match(/([\d.]+)(?:\s*(?:-|–|to)\s*([\d.]+))?/); // בטווח לוקחים את הגבוה
  if (!range) return null;
  const unit = GRAMS_PER_UNIT.find(([pattern]) => pattern.test(text));
  return { number: Number(range[2] ?? range[1]), unit: unit?.[1] };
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

// במתכון שהמשתמש הוסיף הכמויות לא תמיד כתובות, ולכן לא מעריכים בו תזונה
function isHighProtein(meal) {
  return meal.category !== 'Own' && gramsOf(meal, 'protein') >= 400;
}

function isLowFat(meal) {
  const isFried = /deep.?(fat|fry|fried)|cm of [a-z ]*oil|(טיגון|שמן) עמוק/i.test(meal.instructions);
  const hasSkin = meal.ingredients.some((item) => /thigh|leg|wing|drumstick/i.test(item.name) || toHebrew(item.name) === 'עוף עם עצם'); // עוף עם עור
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

const API = 'https://www.themealdb.com/api/json/v1/1';
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz1']; // ה-API נותן מתכונים לפי התו הראשון בשם. יש אחד שמתחיל ב-1
const MAX_MEALS = 12; // כמה מתכונים מציגים
const FRIDGE_KEY = 'matconnect:ingredients';
const FAVORITES_KEY = 'matconnect:favorites';
const OWN_KEY = 'matconnect:own-meals';
const RESCUED_KEY = 'matconnect:rescued';

// מילון לחיפוש מהיר: מכל שם של מצרך, בעברית או באנגלית, אל המצרך עצמו
const DICTIONARY = new Map(
  FOODS.flatMap((food) => [...food.names, ...food.api].map((name) => [name.toLowerCase(), food]))
);
const BASIC_NAMES = FOODS.filter((food) => food.basic).map((food) => food.names[0]);

const SHELF_FOODS = Object.keys(ICONS).slice(0, 16); // המצרכים שמופיעים תמיד על המדפים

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

// ---------- state: כל מה שמשתנה באפליקציה ----------
let recipes = []; // רשימה אחת של כל המתכונים: מהשרת ומ-recipes.js, באותו מבנה
let loaded = false; // האם המתכונים מהשרת כבר הגיעו
let fridge = loadFridge(); // המצרכים שיש בבית: [{ name: 'ביצים', urgent: false }]
let ownMeals = loadList(OWN_KEY, isMeal); // מתכונים שהמשתמש הוסיף
let favorites = loadList(FAVORITES_KEY, isMeal); // המתכונים המועדפים
let rescued = loadList(RESCUED_KEY, isText); // שמות המצרכים שהצלנו מהפח
let loading = false;
let error = '';
let notice = ''; // הודעה ליד טופס המצרכים
let ownMessage = ''; // הודעה ליד טופס המתכון שלי
let time = 'all'; // הזמן שנבחר: 'all', '10', '20' או 'more'
let category = 'all'; // סוג המנה שנבחר
let area = 'all'; // המטבח שנבחר
let labels = []; // ה-id של המאפיינים שנבחרו בסינון
let onlyFavorites = false;
let showAllFoods = false; // בטלפון מוצגים שני מדפים, עד שלוחצים על "עוד מצרכים"
let openMealId = null; // המתכון שפתוח עכשיו
let savingOwnMeal = false; // כדי שלחיצה כפולה לא תשמור פעמיים

// ---------- האלמנטים בדף ----------
const favoritesButton = document.querySelector('#favorites-button');
const shelves = document.querySelector('#shelves');
const moreFoodsButton = document.querySelector('#more-foods');
const goResults = document.querySelector('#go-results');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const foodNames = document.querySelector('#food-names');
const noticeEl = document.querySelector('#notice');
const fridgeHelp = document.querySelector('#fridge-help');
const urgentList = document.querySelector('#urgent-list');
const clearButton = document.querySelector('#clear-button');
const timeFilters = document.querySelector('#time-filters');
const mainFilters = document.querySelector('#main-filters');
const moreFilters = document.querySelector('#more-filters');
const moreTitle = document.querySelector('#more-title');
const categorySelect = document.querySelector('#category');
const areaSelect = document.querySelector('#area');
const clearFiltersButton = document.querySelector('#clear-filters');
const basicsEl = document.querySelector('#basics');
const statusEl = document.querySelector('#status');
const retryButton = document.querySelector('#retry-button');
const summaryEl = document.querySelector('#summary');
const rescuedEl = document.querySelector('#rescued');
const suggestionEl = document.querySelector('#suggestion');
const suggestionTitle = document.querySelector('#suggestion-title');
const suggestionText = document.querySelector('#suggestion-text');
const suggestionButton = document.querySelector('#suggestion-button');
const results = document.querySelector('#results');
const ownForm = document.querySelector('#own-form');
const ownName = document.querySelector('#own-name');
const ownIngredients = document.querySelector('#own-ingredients');
const ownInstructions = document.querySelector('#own-instructions');
const ownImage = document.querySelector('#own-image');
const ownMessageEl = document.querySelector('#own-message');

// ---------- שמירה בדפדפן ----------
// קוראת רשימה מהדפדפן. פריט שלא נראה תקין לא נכנס, כדי שמידע פגום לא יפיל את הדף
function loadList(key, isValid) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved.filter(isValid) : [];
  } catch {
    return [];
  }
}

function isText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isFood(item) {
  return isText(item?.name);
}

function isMeal(item) {
  return isText(item?.id) && isText(item.name) && isText(item.category)
    && Array.isArray(item.ingredients) && item.ingredients.length > 0
    && item.ingredients.every((food) => isText(food?.name));
}

// המקרר השמור, עם השמות המעודכנים מהמילון ובלי כפילויות
function loadFridge() {
  return loadList(FRIDGE_KEY, isFood)
    .map((food) => ({ name: toHebrew(food.name), urgent: food.urgent === true }))
    .filter((food, i, list) => list.findIndex((item) => item.name === food.name) === i);
}

// מחזירה true אם השמירה הצליחה
function saveList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch {
    notice = 'לא הצלחנו לשמור בדפדפן, אז השינוי ייעלם אחרי רענון.';
    return false;
  }
}

// ---------- תרגום ----------
// מקבלת מילה שהמשתמש כתב, ומחזירה את שם המצרך. null אם המילה לא מוכרת
function toFoodName(word) {
  const text = word
    .replace(/[׳’]/g, "'") // גרש עברי הופך לגרש רגיל
    .replace(/[.\u200e\u200f]/g, '') // נקודה וסימני כיוון נסתרים שמגיעים מהעתקה
    .replace(/\s+/g, ' ') // כמה רווחים הופכים לאחד
    .trim()
    .toLowerCase();
  const plural = [`${text}s`, `${text}es`].find((name) => DICTIONARY.has(name)); // apple מוצא את Apples
  if (!DICTIONARY.has(text) && plural) return toHebrew(plural);
  const isEnglish = /^[a-z][a-z -]+$/.test(text); // מילה באנגלית מתקבלת גם אם היא לא במילון
  return DICTIONARY.has(text) || isEnglish ? toHebrew(text) : null;
}

// מצרך מהמילון שמתחיל באותן שלוש אותיות: "עגבנייהה" ← "עגבניות". undefined אם אין
function findSimilar(word) {
  const start = word.trim().toLowerCase().slice(0, 3);
  if (start.length < 3) return undefined;
  const names = FOODS.map((food) => food.names[0]).filter((name) => name.startsWith(start));
  return names.sort((a, b) => a.length - b.length)[0]; // השם הקצר הוא בדרך כלל המצרך הפשוט
}

// 'Eggs' ← 'ביצים'. אם אין תרגום, נשאר השם באנגלית
function toHebrew(name) {
  const key = name.trim().toLowerCase();
  return DICTIONARY.get(key)?.names[0] ?? key;
}

// "ביצים, בצל" ← ['ביצים', 'בצל']
function splitWords(text) {
  return text.split(/[,;]/).map((word) => word.trim()).filter((word) => word !== '');
}

// ---------- שרת ----------
// כל המתכונים ששמם מתחיל באות מסוימת. כל הפניות לשרת עוברות כאן
async function fetchMeals(letter) {
  // אם אין תשובה אחרי 15 שניות, fetch נכשלת ועוברים ל-catch
  const res = await fetch(`${API}/search.php?f=${letter}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`השרת החזיר שגיאה ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data?.meals) ? data.meals.filter(Boolean) : []; // כשאין תוצאות ה-API מחזיר null
}

// ממירה מתכון מהמבנה של ה-API למבנה שלנו.
// אם שדה ב-API משנה שם, מתקנים כאן, והתצוגה לא משתנה
function normalizeMeal(meal) {
  const numbers = Array.from({ length: 20 }, (_, i) => i + 1); // 1 עד 20
  const ingredients = numbers
    .map((n) => ({ name: meal[`strIngredient${n}`], measure: meal[`strMeasure${n}`] }))
    .filter((item) => isText(item.name))
    .map((item) => ({ ...item, name: item.name.trim() }));

  return {
    id: String(meal.idMeal ?? ''),
    name: meal.strMeal,
    image: meal.strMealThumb,
    category: isText(meal.strCategory) ? meal.strCategory : 'Miscellaneous',
    area: isText(meal.strArea) ? meal.strArea : 'Unknown',
    instructions: String(meal.strInstructions ?? ''),
    video: meal.strYoutube,
    source: 'TheMealDB',
    ingredients,
  };
}

// ממירה מתכון מ-recipes.js לאותו מבנה בדיוק
function normalizeWebRecipe(recipe) {
  return {
    ...recipe,
    image: '',
    video: '',
    ingredients: recipe.ingredients.map(([name, measure]) => ({ name, measure })),
  };
}

// שם המנה באותיות אנגליות קטנות בלבד, כדי ש-"Egg-Drop Soup" ו-"Egg Drop Soup" ייחשבו אותה מנה
function dishKey(name) {
  return name.toLowerCase().replace(/[^a-z]/g, '');
}

// מאחדת את שני המקורות לרשימה אחת. מנה שכבר הגיעה מהשרת לא מופיעה פעמיים
function mergeRecipes(fromServer) {
  const dishes = fromServer.map((meal) => dishKey(meal.name));
  const fromWeb = WEB_RECIPES.filter((recipe) => !dishes.includes(dishKey(recipe.english)));
  return [...fromServer, ...fromWeb.map(normalizeWebRecipe)];
}

// טוענת את כל המתכונים פעם אחת. אחרי זה החיפוש והסינון עובדים על המערך, בלי לחכות לשרת
async function loadRecipes() {
  if (loading || loaded || fridge.length === 0) {
    if (fridge.length === 0) error = '';
    render();
    return;
  }

  loading = true;
  error = '';
  render();
  try {
    // כל הבקשות יוצאות יחד. אם אחת נכשלת, מנסים אותה שוב פעם אחת
    const lists = await Promise.all(LETTERS.map((letter) => fetchMeals(letter).catch(() => fetchMeals(letter))));
    const fromServer = lists.flat().map(normalizeMeal).filter(isMeal);
    if (fromServer.length === 0) throw new Error('הנתונים מהשרת הגיעו במבנה לא מוכר');
    recipes = mergeRecipes(fromServer);
    loaded = true;
  } catch (err) {
    recipes = mergeRecipes([]); // בלי השרת נשארים רק המתכונים מ-recipes.js
    error = `לא הצלחנו לטעון מתכונים (${err.message}). בדקו שיש חיבור לאינטרנט ונסו שוב.`;
  }
  loading = false;
  render();
}

// ---------- התאמה למקרר ----------
// האם מי שיש לו food במקרר, יש לו את המצרך בשם name
function isSameFood(food, name) {
  return food.name === name || (DICTIONARY.get(food.name)?.includes ?? []).includes(name);
}

function isAtHome(apiName) {
  const name = toHebrew(apiName);
  return BASIC_NAMES.includes(name) || fridge.some((food) => isSameFood(food, name));
}

// המצרכים מהמקרר שהמתכון משתמש בהם
function usedFoods(meal) {
  return fridge.filter((food) => meal.ingredients.some((item) => isSameFood(food, toHebrew(item.name))));
}

// אלה מתוכם שצריך להציל
function urgentFoods(meal) {
  return usedFoods(meal).filter((food) => food.urgent);
}

function missingItems(meal) {
  return meal.ingredients.filter((item) => !isAtHome(item.name));
}

// שמות המצרכים שחסרים, בעברית. Set מוריד כפילויות
function missingNames(meal) {
  return [...new Set(missingItems(meal).map((item) => toHebrew(item.name)))];
}

function matchPercent(meal) {
  const have = meal.ingredients.length - missingItems(meal).length;
  return Math.round((have / meal.ingredients.length) * 100);
}

function averageMatch(list) {
  const total = list.reduce((sum, meal) => sum + matchPercent(meal), 0);
  return Math.round(total / list.length);
}

// סדר המתכונים: קודם אלה שמצילים יותר מצרכים, אחר כך לפי אחוז ההתאמה, ואז לפי כמה מהמקרר נכנס
function byMatch(a, b) {
  return urgentFoods(b).length - urgentFoods(a).length
    || matchPercent(b) - matchPercent(a)
    || usedFoods(b).length - usedFoods(a).length;
}

// ---------- הערכות: זמן ותזונה ----------
// ב-API אין זמן, קלוריות או מספר מנות. לכן אלה הערכות בלבד, וכך הן גם מוצגות.
// במתכונים מ-recipes.js הזמן כתוב במקור, ואז לא צריך להעריך

// מחברת את כל הזמנים שכתובים בהוראות. זמן חיתוך והכנות בדרך כלל לא כתוב שם. Infinity = אין זמן בהוראות
function estimateMinutes(meal) {
  if (meal.minutes) return meal.minutes;
  const text = toDecimals(meal.instructions)
    .replace(/(keeps?|stored?|freeze)[^.]*/g, '') // זמן אחסון הוא לא זמן הכנה
    .replace(/half an hour/g, '30 minutes')
    .replace(/an hour and a half/g, '1.5 hours')
    .replace(/\b(an|one) hour/g, '1 hour')
    .replace(/\btwo hours/g, '2 hours')
    .replace(/(a few|several|three) hours/g, '3 hours')
    .replace(/overnight/g, '8 hours');
  // "20 minutes", "1-2 hrs", "10 to 15 mins", "20 דקות". בטווח לוקחים את המספר הגבוה
  const times = [...text.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to|or)\s*(\d+(?:\.\d+)?))?[\s-]*(min(?:ute)?s?\b|hours?\b|hrs?\b|דק|שע)/g)];
  if (times.length === 0) return Infinity;
  return times.reduce((sum, [, from, to, unit]) => {
    return sum + Number(to ?? from) * (unit.startsWith('min') || unit === 'דק' ? 1 : 60);
  }, 0);
}

// הופכת שברים בטקסט למספרים: "1 1/2 Cups" ← "1.5 cups", "½" ← "0.5"
function toDecimals(text) {
  return String(text ?? '').toLowerCase()
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4')
    .replace(/(?:(\d+)\s+)?(\d+)\/(\d+)/g, (match, whole, top, bottom) => String(Number(whole ?? 0) + top / bottom));
}

function timeText(meal) {
  const minutes = estimateMinutes(meal);
  if (meal.minutes) return `${minutes} דק'`; // זמן מדויק מהמקור
  if (minutes === Infinity) return 'זמן לא ידוע';
  if (minutes <= 10) return "עד 10 דק'";
  if (minutes <= 20) return "עד 20 דק'";
  if (minutes <= 60) return 'עד שעה';
  return 'יותר משעה';
}

// כמה גרם בערך יש בכמות: "500g" ← 500, "2 tbs" ← 30, "1/2 cup" ← 100. null אם אין מספר.
// pieceGrams = כמה שוקלת חתיכה אחת, כשכתוב רק "2"
function toGrams(measure, pieceGrams = 100) {
  const text = toDecimals(measure);
  const metric = text.match(/(\d+(?:\.\d+)?)\s*(?:(kg|g|gr|grams?|ml)\b|(ק"ג|גרם|מ"ל))/); // משקל כתוב תמיד עדיף: "3 rashers (100g)"
  if (metric) return Number(metric[1]) * (metric[2] === 'kg' || metric[3] === 'ק"ג' ? 1000 : 1);

  const range = text.match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?/); // "2-3 tbs": לוקחים את הגבוה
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
  const isFried = /deep.?(fat|fry|fried)/i.test(meal.instructions);
  const hasSkin = meal.ingredients.some((item) => /thigh|leg|wing|drumstick/i.test(item.name)); // עוף עם עור
  return meal.category !== 'Own' && !isFried && !hasSkin && gramsOf(meal, 'fatty') <= 30; // שתי כפות לכל המתכון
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

// ---------- מה מציגים ----------
// כל המתכונים שמתאימים למקרר, לפני הסינון
function allMeals() {
  return onlyFavorites ? favorites : [...ownMeals, ...recipes.filter((meal) => usedFoods(meal).length > 0)];
}

// כל הסינון, חוץ מהזמן
function passesLabels(meal) {
  return (category === 'all' || meal.category === category)
    && (area === 'all' || (meal.area ?? 'Unknown') === area)
    && LABELS.filter((label) => labels.includes(label.id)).every((label) => label.test(meal));
}

function passesTime(meal) {
  const option = TIMES.find((item) => item.id === time);
  return !option || option.test(estimateMinutes(meal));
}

function hasFilters() {
  return time !== 'all' || category !== 'all' || area !== 'all' || labels.length > 0;
}

// המצרך מהמילון שחסר בהכי הרבה מתכונים ברשימה: { name: 'חלב', count: 3 }
function mostMissing(list) {
  const counts = list.flatMap(missingNames).filter((name) => DICTIONARY.has(name)).reduce((sum, name) => {
    sum[name] = (sum[name] ?? 0) + 1;
    return sum;
  }, {});
  const [name] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  return name ? { name, count: counts[name] } : null;
}

// ההמלצה "חסר לכם רק אחד", לפי כל המתכונים שעברו את הסינון. null אם אין מה להמליץ
function findSuggestion(list) {
  if (loading || onlyFavorites) return null;
  const oneMissing = mostMissing(list.filter((meal) => missingNames(meal).length === 1));
  if (oneMissing) {
    const target = oneMissing.count === 1 ? 'לעוד מתכון אחד לפחות' : `לעוד ${oneMissing.count} מתכונים לפחות`;
    return { name: oneMissing.name, title: `חסר לכם רק אחד: ${oneMissing.name}`, text: `אם תוסיפו, יהיה לכם הכול ${target}.` };
  }
  const common = mostMissing(list);
  if (!common || common.count === 1) return null;
  return { name: common.name, title: `הכי כדאי להוסיף: ${common.name}`, text: `זה מה שחסר ב-${common.count} מתוך ${list.length} המתכונים שנמצאו.` };
}

// ---------- פעולות של המשתמש ----------
function addFoods(text) {
  const words = splitWords(text);
  const unknown = words.filter((word) => toFoodName(word) === null);
  const names = words.map(toFoodName).filter((name) => name !== null);

  // מוסיפים כל מצרך רק אם הוא עוד לא במקרר
  fridge = names.reduce((list, name) => {
    return list.some((food) => food.name === name) ? list : [...list, { name, urgent: false }];
  }, fridge);

  const similar = unknown.map(findSimilar).filter(Boolean);
  const advice = similar.length > 0
    ? `אולי התכוונתם ל: ${similar.join(', ')}?`
    : 'כתבו כל מצרך בנפרד, עם פסיק ובלי כמויות, או נסו באנגלית.';
  notice = unknown.length > 0 ? `לא מכירים: ${unknown.join(', ')}. ${advice}` : '';
  if (words.length === 0) notice = 'כתבו מצרך אחד לפחות.';
  onlyFavorites = false; // חיפוש חדש מציג את כל המתכונים
  saveList(FRIDGE_KEY, fridge);
  loadRecipes();
}

function removeFood(name) {
  fridge = fridge.filter((food) => food.name !== name);
  notice = '';
  saveList(FRIDGE_KEY, fridge);
  loadRecipes();
}

// לחיצה על מצרך במדף: מכניסה אותו למקרר, או מוציאה אם הוא כבר שם
function toggleFood(name) {
  if (fridge.some((food) => food.name === name)) removeFood(name);
  else addFoods(name);
}

function clearFilters() {
  time = 'all';
  category = 'all';
  area = 'all';
  labels = [];
}

// לחיצה שנייה על אותו זמן מבטלת אותו
function chooseTime(id) {
  time = time === id ? 'all' : id;
  render();
}

function toggleLabel(id) {
  labels = labels.includes(id) ? labels.filter((item) => item !== id) : [...labels, id];
  render();
}

// "הצל אותי": מסמנים שהמצרך עומד להתקלקל, או מבטלים את הסימון
function toggleUrgent(name) {
  fridge = fridge.map((food) => (food.name === name ? { ...food, urgent: !food.urgent } : food));
  notice = '';
  saveList(FRIDGE_KEY, fridge);
  render();
}

// לחיצה על "בישלתי": המצרכים הדחופים של המתכון נספרים כמצרכים שניצלו
function cookMeal(meal) {
  const names = urgentFoods(meal).map((food) => food.name);
  notice = '';
  rescued = [...rescued, ...names];
  fridge = fridge.map((food) => (names.includes(food.name) ? { ...food, urgent: false } : food));
  saveList(RESCUED_KEY, rescued);
  saveList(FRIDGE_KEY, fridge);
  render();
}

function isFavorite(id) {
  return favorites.some((meal) => meal.id === id);
}

function toggleFavorite(meal) {
  notice = '';
  favorites = isFavorite(meal.id)
    ? favorites.filter((item) => item.id !== meal.id)
    : [...favorites, meal];
  saveList(FAVORITES_KEY, favorites);
  render();
}

function removeOwnMeal(id) {
  ownMessage = '';
  ownMeals = ownMeals.filter((meal) => meal.id !== id);
  favorites = favorites.filter((meal) => meal.id !== id);
  saveList(OWN_KEY, ownMeals);
  saveList(FAVORITES_KEY, favorites);
  render();
}

// מקטינה את התמונה לרוחב 600 פיקסלים, כי ב-localStorage יש מקום לכ-5MB בלבד.
// מחזירה את התמונה כטקסט (data URL), שאפשר לשמור ולשים ב-src
async function readImage(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 600 / picture.width);
  const canvas = document.createElement('canvas');
  canvas.width = picture.width * scale;
  canvas.height = picture.height * scale;
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

async function addOwnMeal() {
  if (savingOwnMeal) return;
  const words = splitWords(ownIngredients.value);
  if (ownName.value.trim() === '' || words.length === 0) {
    ownMessage = 'צריך שם ולפחות מצרך אחד.';
    render();
    return;
  }

  savingOwnMeal = true;
  try {
    const file = ownImage.files[0];
    const meal = {
      id: `own-${Date.now()}`,
      name: ownName.value.trim(),
      image: file ? await readImage(file) : '',
      category: 'Own',
      area: 'Unknown',
      instructions: ownInstructions.value.trim(),
      video: '',
      source: 'המתכון שלי',
      ingredients: words.map((word) => ({ name: toFoodName(word) ?? word, measure: '' })),
    };
    ownMeals = [...ownMeals, meal];
    const unknown = words.filter((word) => toFoodName(word) === null);
    ownMessage = saveList(OWN_KEY, ownMeals)
      ? `"${meal.name}" נוסף לרשימת המתכונים.`
      : `"${meal.name}" מוצג, אבל אין מקום לשמור אותו והוא ייעלם אחרי רענון.`;
    if (unknown.length > 0) ownMessage += ` לא מכירים: ${unknown.join(', ')}, ולכן אלה ייחשבו חסרים.`;
    clearFilters(); // כדי שהמתכון החדש בטוח יופיע
    onlyFavorites = false;
    ownForm.reset();
  } catch {
    ownMessage = 'לא הצלחנו לקרוא את התמונה. נסו קובץ JPG או PNG.';
  }
  savingOwnMeal = false;
  render();
}

// ---------- בניית הדף ----------
// קיצור: יוצרת אלמנט עם class וטקסט
function makeElement(tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// משנה טקסט רק אם הוא באמת השתנה, כדי שקורא מסך לא יקריא אותו שוב
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

// id קבוע עוזר ל-render להחזיר את הפוקוס לאותו כפתור
function createButton(id, className, text, onClick) {
  const button = makeElement('button', className, text);
  button.id = id;
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function createOption(value, text) {
  const option = makeElement('option', '', text);
  option.value = value;
  return option;
}

// כפתור שאפשר ללחוץ ולבטל: aria-pressed אומר לקורא מסך אם הוא לחוץ
function createToggle(id, className, text, isPressed, onClick) {
  const button = createButton(id, className, text, onClick);
  button.setAttribute('aria-pressed', String(isPressed));
  return button;
}

// מצרך על המדף: איקון ושם. לחוץ = יש אותו במקרר
function createFood(name) {
  const food = fridge.find((item) => item.name === name);
  const button = createToggle(`food-${name}`, food?.urgent ? 'food urgent' : 'food', '', Boolean(food), () => toggleFood(name));
  const icon = makeElement('span', 'food-icon', ICONS[name] ?? '🥫');
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon, makeElement('span', '', name));
  return button;
}

function createUrgent(food) {
  return createToggle(`urgent-${food.name}`, 'filter-button', food.name, food.urgent, () => toggleUrgent(food.name));
}

function createTime(option) {
  return createToggle(`time-${option.id}`, 'filter-button', option.text, time === option.id, () => chooseTime(option.id));
}

function createLabel(label) {
  return createToggle(`filter-${label.id}`, 'filter-button', label.text, labels.includes(label.id), () => toggleLabel(label.id));
}

// ממלאת select באפשרויות שיש להן מתכון, לפי הא"ב
function fillSelect(select, values, names, selected) {
  const options = [...new Set(values)]
    .map((value) => createOption(value, names[value] ?? value))
    .sort((a, b) => a.textContent.localeCompare(b.textContent, 'he'));
  select.replaceChildren(createOption('all', 'הכול'), ...options);
  select.value = selected;
}

function createPicture(meal) {
  if (!meal.image) { // בלי תמונה מציגים אימוג'י של המנה, או את הלוגו
    const picture = makeElement('div', meal.emoji ? 'no-image emoji' : 'no-image', meal.emoji ?? '');
    picture.setAttribute('aria-hidden', 'true');
    return picture;
  }
  const img = makeElement('img', '');
  img.src = meal.image;
  img.alt = meal.name;
  img.loading = 'lazy';
  return img;
}

// השפה של הטקסט, כדי שקורא מסך יקרא אותו נכון
function mealLanguage(meal) {
  return /[א-ת]/.test(meal.name) ? 'he' : 'en';
}

// החלק שנפתח בלחיצה על "למתכון": כמויות, הוראות הכנה וסרטון
function createRecipe(meal) {
  const recipe = makeElement('div', 'recipe');
  const list = makeElement('ul', '');
  list.append(...meal.ingredients.map((item) => {
    const atHome = isAtHome(item.name);
    const mark = makeElement('span', '', atHome ? '✓' : '✗');
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', atHome ? 'יש בבית' : 'חסר'); // קורא מסך אומר מילה במקום סימן
    const measure = makeElement('span', '', item.measure ?? '');
    measure.dir = 'ltr'; // כדי ש-"1 1/2 cups" לא יתהפך
    const line = makeElement('li', '');
    line.append(mark, ` ${toHebrew(item.name)} `, measure);
    return line;
  }));

  const have = meal.ingredients.length - missingItems(meal).length;
  recipe.append(makeElement('p', 'have', `יש לכם ${have} מתוך ${meal.ingredients.length} מצרכים`));

  const instructions = makeElement('p', 'instructions', meal.instructions || 'אין הוראות הכנה.');
  instructions.dir = 'auto'; // אנגלית משמאל לימין, עברית מימין לשמאל
  instructions.lang = mealLanguage(meal);
  recipe.append(list, instructions);

  if (isText(meal.video) && meal.video.startsWith('https://')) { // רק קישור רגיל
    const link = makeElement('a', '', 'סרטון הכנה ב-YouTube');
    link.id = `video-${meal.id}`;
    link.href = meal.video;
    link.target = '_blank';
    link.rel = 'noopener';
    recipe.append(link);
  }

  // פעולות שצריך רק אחרי שפתחו את המתכון
  const actions = makeElement('div', 'card-actions');
  if (urgentFoods(meal).length > 0) {
    actions.append(createButton(`cooked-${meal.id}`, 'cooked', 'בישלתי, המצרכים ניצלו!', () => cookMeal(meal)));
  }
  if (meal.category === 'Own') {
    actions.append(createButton(`remove-${meal.id}`, 'remove', 'מחיקת המתכון', () => removeOwnMeal(meal.id)));
  }
  recipe.append(actions);
  return recipe;
}

// כרטיס אפור שמופיע בזמן הטעינה, באותו מבנה של כרטיס אמיתי
function createSkeleton() {
  const card = makeElement('div', 'card skeleton');
  const body = makeElement('div', 'card-body');
  body.append(makeElement('div', 'skeleton-line'), makeElement('div', 'skeleton-line'), makeElement('div', 'skeleton-line'));
  card.append(makeElement('div', 'skeleton-image'), body);
  card.setAttribute('aria-hidden', 'true'); // קורא מסך שומע את הסטטוס "טוען מתכונים"
  return card;
}

// שורה אחת קצרה על המתכון: זמן, ועד שני מאפיינים
function mealFacts(meal) {
  const texts = LABELS.filter((label) => label.test(meal)).map((label) => label.text);
  return [timeText(meal), ...texts.slice(0, 2)].join(' · ');
}

// מאיפה המתכון. למתכון מהרשת יש קישור לעמוד המקורי
function createSource(meal) {
  const line = makeElement('p', 'source', `מקור: ${meal.link ? '' : meal.source ?? 'TheMealDB'}`);
  if (meal.link) {
    const link = makeElement('a', '', meal.source);
    link.id = `source-${meal.id}`;
    link.href = meal.link;
    link.target = '_blank';
    link.rel = 'noopener';
    line.append(link, meal.license ? ` (${meal.license})` : '');
  }
  return line;
}

function createCard(meal) {
  const card = makeElement('article', 'card');
  const body = makeElement('div', 'card-body');
  const missing = missingNames(meal);
  const isOpen = openMealId === meal.id;

  const title = makeElement('h3', '', meal.name);
  title.id = `title-${meal.id}`;
  title.dir = 'auto';
  title.lang = mealLanguage(meal);

  // בכרטיס מראים עד 3 חסרים. הרשימה המלאה מופיעה כשפותחים את המתכון
  const more = missing.length > 3 ? ` ועוד ${missing.length - 3}` : '';
  const missingText = missing.length === 0 ? 'יש לכם הכול!' : `חסר: ${missing.slice(0, 3).join(', ')}${more}`;

  const openButton = createButton(`open-${meal.id}`, 'open', isOpen ? 'לסגור' : 'למתכון', () => {
    openMealId = isOpen ? null : meal.id;
    render();
  });
  openButton.setAttribute('aria-expanded', String(isOpen));
  openButton.setAttribute('aria-describedby', title.id); // קורא מסך אומר גם את שם המתכון

  const favButton = createToggle(`fav-${meal.id}`, 'fav', isFavorite(meal.id) ? '★' : '☆', isFavorite(meal.id), () => toggleFavorite(meal));
  favButton.setAttribute('aria-label', 'מועדפים');
  favButton.setAttribute('aria-describedby', title.id);

  const actions = makeElement('div', 'card-actions');
  actions.append(openButton, favButton);
  body.append(title, makeElement('p', 'missing', missingText), makeElement('p', 'facts', mealFacts(meal)), createSource(meal), actions);

  const urgent = urgentFoods(meal);
  if (urgent.length > 0) {
    title.after(makeElement('p', 'rescues', `מציל: ${urgent.map((food) => food.name).join(', ')}`));
  }
  if (isOpen) body.append(createRecipe(meal));

  const badge = makeElement('div', 'badge', `${matchPercent(meal)}%`);
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', `${matchPercent(meal)}% מהמצרכים יש לכם`);
  card.append(createPicture(meal), badge, body);
  return card;
}

// all = לפני הסינון, found = אחרי הסינון, shown = מה שמוצג
function statusText(all, found, shown) {
  if (loading) return 'טוען מתכונים...';
  if (error && !onlyFavorites) return found.length > 0 ? `${error} בינתיים מוצגים רק ${found.length} מתכונים ששמורים באתר.` : error;
  if (onlyFavorites && favorites.length === 0) return 'עוד אין מועדפים. לחצו על ☆ במתכון שאהבתם.';
  if (found.length === 0 && all.length > 0) return `אף מתכון לא עובר את הסינון שבחרתם. בלי הסינון יש ${all.length}.`;
  if (onlyFavorites) return `מועדפים שמוצגים: ${shown.length}`;
  if (fridge.length === 0) return 'המקרר ריק. לחצו על מצרך אחד לפחות כדי לקבל מתכונים.';
  if (found.length === 0) return 'לא נמצאו מתכונים עם המצרכים האלה. נסו להוסיף מצרך אחר.';
  if (found.length === 1) return 'נמצא מתכון אחד';
  if (found.length === shown.length) return `נמצאו ${found.length} מתכונים`;
  return `נמצאו ${found.length} מתכונים. אלה ${shown.length} שהכי מתאימים לכם`;
}

// השורה שליד המקרר: כמה מתכונים נמצאו כרגע
function goResultsText(found) {
  if (loading) return 'טוען מתכונים...';
  if (found.length === 0) return 'עוד אין מתכונים מתאימים ↓';
  return found.length === 1 ? 'מתכון אחד מתאים. לצפייה ↓' : `${found.length} מתכונים מתאימים. לצפייה ↓`;
}

function rescuedText() {
  if (rescued.length === 0) return '';
  const last = rescued[rescued.length - 1];
  const total = rescued.length === 1 ? 'מצרך אחד' : `${rescued.length} מצרכים`;
  return `הצלתם מהפח ${total}! האחרון: ${last}.`;
}

// הפונקציה היחידה שמציגה מידע בדף. קוראים לה אחרי כל שינוי ב-state
function render() {
  const focused = document.activeElement; // איפה המשתמש עומד עכשיו
  const focusedArea = focused?.closest('section, header');

  // מה מציגים: כל המתאימים למקרר, אחרי הסינון, ומהם הראשונים (מתכון שלכם מוצג תמיד)
  const all = allMeals();
  const fitting = all.filter(passesLabels);
  const found = fitting.filter(passesTime).sort(byMatch);
  const unknownTime = time === 'all' ? 0 : fitting.filter((meal) => estimateMinutes(meal) === Infinity).length;
  const shown = found.filter((meal, i) => onlyFavorites || i < MAX_MEALS || meal.category === 'Own');

  // המקרר: 16 מצרכים קבועים, ואחריהם מה שהוסיפו בכתיבה
  const extraFoods = fridge.map((food) => food.name).filter((name) => !SHELF_FOODS.includes(name));
  shelves.replaceChildren(...[...SHELF_FOODS, ...extraFoods].map(createFood));
  shelves.classList.toggle('all', showAllFoods);
  moreFoodsButton.textContent = showAllFoods ? 'פחות מצרכים' : 'עוד מצרכים';
  moreFoodsButton.setAttribute('aria-expanded', String(showAllFoods));
  goResults.hidden = fridge.length === 0;
  setText(goResults, goResultsText(found));
  urgentList.replaceChildren(...fridge.map(createUrgent));
  fridgeHelp.hidden = fridge.length === 0;
  document.body.classList.toggle('connected', fridge.length > 0); // הכבל בציור מתחבר לצלחת
  setText(noticeEl, notice);
  foodNames.replaceChildren(...FOODS.map((food) => createOption(food.names[0], '')));

  // הסינון
  const hiddenLabels = LABELS.filter((label) => !label.main && labels.includes(label.id));
  const hiddenCount = hiddenLabels.length + (category === 'all' ? 0 : 1) + (area === 'all' ? 0 : 1);
  timeFilters.replaceChildren(...TIMES.map(createTime));
  mainFilters.replaceChildren(...LABELS.filter((label) => label.main).map(createLabel));
  moreFilters.replaceChildren(...LABELS.filter((label) => !label.main).map(createLabel));
  moreTitle.textContent = hiddenCount > 0 ? `עוד (${hiddenCount})` : 'עוד';
  fillSelect(categorySelect, [...all.map((meal) => meal.category), category].filter((value) => value !== 'all'), CATEGORY_NAMES, category);
  fillSelect(areaSelect, [...all.map((meal) => meal.area ?? 'Unknown'), area].filter((value) => value !== 'all'), AREA_NAMES, area);
  clearFiltersButton.hidden = !hasFilters();

  // המועדפים, הסטטוס והסיכום
  favoritesButton.textContent = onlyFavorites ? 'לכל המתכונים' : `★ מועדפים (${favorites.length})`;
  setText(statusEl, statusText(all, found, shown));
  statusEl.className = error && !onlyFavorites ? 'error' : '';
  retryButton.hidden = error === '' || loading || onlyFavorites;
  const summary = shown.length > 0 && !loading ? [`התאמה ממוצעת: ${averageMatch(shown)}%`] : [];
  if (unknownTime > 0 && !loading) summary.push(`ב-${unknownTime} מתכונים נוספים לא כתוב זמן`);
  summaryEl.textContent = summary.join(' · ');
  setText(rescuedEl, rescuedText());
  setText(ownMessageEl, ownMessage);

  // חסר לכם רק אחד
  const suggestion = findSuggestion(found);
  suggestionEl.hidden = suggestion === null;
  suggestionTitle.textContent = suggestion?.title ?? '';
  suggestionText.textContent = suggestion?.text ?? '';
  suggestionButton.textContent = suggestion ? `יש לי ${suggestion.name}` : '';
  suggestionButton.value = suggestion?.name ?? '';
  basicsEl.textContent = BASIC_NAMES.join(', ');

  // הכרטיסים. בזמן טעינה מראים שישה כרטיסים אפורים במקומם
  results.replaceChildren(...(loading && !onlyFavorites && fridge.length > 0 ? Array.from({ length: 6 }, createSkeleton) : shown.map(createCard)));

  // הכפתורים נבנו מחדש, אז מחזירים את הפוקוס למי שעובד עם המקלדת.
  // אם הכפתור שנלחץ נעלם, הפוקוס עובר לכותרת של אותו אזור
  if (!focusedArea) return;
  const same = focused.isConnected ? focused : document.getElementById(focused.id);
  const target = same && !same.closest('[hidden]') ? same : focusedArea.querySelector('h1, h2');
  target.focus({ preventScroll: true });
}

// ---------- אירועים ----------
searchForm.addEventListener('submit', (event) => {
  event.preventDefault(); // בלי זה הדפדפן יטען את הדף מחדש
  addFoods(searchInput.value);
  searchInput.value = '';
});

moreFoodsButton.addEventListener('click', () => {
  showAllFoods = !showAllFoods;
  render();
});

clearButton.addEventListener('click', () => {
  fridge = [];
  notice = '';
  saveList(FRIDGE_KEY, fridge);
  loadRecipes();
});

categorySelect.addEventListener('change', () => {
  category = categorySelect.value;
  render();
});

suggestionButton.addEventListener('click', (event) => {
  if (event.detail > 1) return; // לחיצה כפולה לא תוסיף גם את ההצעה הבאה
  addFoods(suggestionButton.value);
});

retryButton.addEventListener('click', loadRecipes);

areaSelect.addEventListener('change', () => {
  area = areaSelect.value;
  render();
});

clearFiltersButton.addEventListener('click', () => {
  clearFilters();
  render();
});

favoritesButton.addEventListener('click', () => {
  onlyFavorites = !onlyFavorites;
  clearFilters();
  render();
});

ownForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addOwnMeal();
});

// שינוי בלשונית אחרת של האתר: קוראים שוב את מה שנשמר
window.addEventListener('storage', () => {
  fridge = loadFridge();
  favorites = loadList(FAVORITES_KEY, isMeal);
  ownMeals = loadList(OWN_KEY, isMeal);
  rescued = loadList(RESCUED_KEY, isText);
  loadRecipes();
});

loadRecipes();

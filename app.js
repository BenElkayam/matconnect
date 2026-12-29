const API = 'https://www.themealdb.com/api/json/v1/1';
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz1']; // ה-API נותן מתכונים לפי התו הראשון בשם. יש אחד שמתחיל ב-1
const MIN_FOODS = 3; // מתכון עם פחות מצרכים מזה לא נכנס לרשימה
const PAGE_SIZE = 12; // כמה מתכונים מציגים בכל קבוצה, וכמה נוספים בכל לחיצה על "להציג עוד"
const FRIDGE_KEY = 'matconnect:ingredients';
const PANTRY_KEY = 'matconnect:pantry';
const FAVORITES_KEY = 'matconnect:favorites';
const OWN_KEY = 'matconnect:own-meals';
const RESCUED_KEY = 'matconnect:rescued';
const LABELS_KEY = 'matconnect:labels';

// מילון לחיפוש מהיר: מכל שם של מצרך, בעברית או באנגלית, אל המצרך עצמו
const DICTIONARY = new Map(
  FOODS.flatMap((food) => [...food.names, ...food.api].map((name) => [name.toLowerCase(), food]))
);
const BASIC_NAMES = FOODS.filter((food) => food.basic).map((food) => food.names[0]);

const SHELF_FOODS = Object.keys(ICONS).slice(0, 16); // המצרכים שמופיעים תמיד על המדפים

// התוצאות מחולקות לקבוצות לפי כמה מצרכים חסרים. max = עד כמה
const RESULT_GROUPS = [
  { id: 'now', title: 'אפשר להכין עכשיו', max: 0 },
  { id: 'near', title: 'חסר מצרך אחד או שניים', max: 2 },
  { id: 'far', title: 'חסרים 3 מצרכים ויותר', max: Infinity },
];

// ---------- state: כל מה שמשתנה באפליקציה ----------
let recipes = []; // רשימה אחת של כל המתכונים: מהשרת ומ-recipes.js, באותו מבנה
let loaded = false; // האם כבר ניסינו לטעון מהשרת. אחרי תקלה מנסים שוב רק בלחיצה על הכפתור
let fridge = loadFridge(); // המצרכים שיש בבית: [{ name: 'ביצים', urgent: false }]
let pantry = loadList(PANTRY_KEY, (name) => STAPLES.includes(name)); // מה שתמיד יש בבית: ['קמח', 'סוכר']
let ownMeals = loadList(OWN_KEY, isMeal); // מתכונים שהמשתמש הוסיף
let favorites = loadList(FAVORITES_KEY, isMeal); // המתכונים המועדפים
let rescued = loadList(RESCUED_KEY, isText); // שמות המצרכים שהצלנו מהפח
let loading = false;
let error = '';
let notice = ''; // הודעה ליד טופס המצרכים
let similarFoods = []; // הצעות למילה שלא הכרנו
let ownMessage = ''; // הודעה ליד טופס המתכון שלי
let dishType = 'all'; // סוג המנה שנבחר: 'all', 'soup', 'meat' ועוד, לפי TYPES
let level = 'all'; // רמת הקושי שנבחרה: 'all', 'easy', 'medium' או 'hard'
let area = 'all'; // המטבח שנבחר
let labels = loadList(LABELS_KEY, isLabel); // ה-id של המאפיינים שנבחרו בסינון. נשמר, כי מי ששומר כשרות שומר תמיד
let onlyFavorites = false;
let showAllFoods = false; // בטלפון מוצגים שני מדפים, עד שלוחצים על "עוד מצרכים"
let dishQuery = ''; // שם המנה שמחפשים. כשהוא לא ריק, מחפשים בכל המתכונים ולא רק לפי המקרר
let limits = startLimits(); // כמה מתכונים מציגים עכשיו בכל קבוצה: { now: 12, near: 12, far: 0 }
let openMealId = null; // המתכון שפתוח עכשיו
let savingOwnMeal = false; // כדי שלחיצה כפולה לא תשמור פעמיים
let brokenPictures = []; // ה-id של מתכונים שהתמונה שלהם לא נטענה

// ---------- האלמנטים בדף ----------
const favoritesButton = document.querySelector('#favorites-button');
const shelves = document.querySelector('#shelves');
const moreFoodsButton = document.querySelector('#more-foods');
const goResults = document.querySelector('#go-results');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const foodNames = document.querySelector('#food-names');
const noticeEl = document.querySelector('#notice');
const similarEl = document.querySelector('#similar');
const fridgeHelp = document.querySelector('#fridge-help');
const pantryTitle = document.querySelector('#pantry-title');
const pantryList = document.querySelector('#pantry-list');
const pantryAllButton = document.querySelector('#pantry-all');
const urgentList = document.querySelector('#urgent-list');
const clearButton = document.querySelector('#clear-button');
const dishForm = document.querySelector('#dish-form');
const dishInput = document.querySelector('#dish-input');
const dishNames = document.querySelector('#dish-names');
const clearDishButton = document.querySelector('#clear-dish');
const typeFilters = document.querySelector('#type-filters');
const levelFilters = document.querySelector('#level-filters');
const mainFilters = document.querySelector('#main-filters');
const moreFilters = document.querySelector('#more-filters');
const moreTitle = document.querySelector('#more-title');
const areaSelect = document.querySelector('#area');
const clearFiltersButton = document.querySelector('#clear-filters');
const basicsEl = document.querySelector('#basics');
const resultsTitle = document.querySelector('#results-title');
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

function isLabel(id) {
  return LABELS.some((label) => label.id === id);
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
    .replace(/[׳’]/g, "'").replace(/[״”]/g, '"') // גרש וגרשיים עבריים הופכים לרגילים
    .replace(/[.:\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '') // נקודה, נקודתיים וסימני כיוון נסתרים שמגיעים מהעתקה
    .replace(/^[-–•*]\s*/, '') // מקף או עיגול בתחילת שורה של רשימה
    .replace(/\s+/g, ' ') // כמה רווחים הופכים לאחד
    .trim()
    .toLowerCase();
  // "ברוקולי קפוא" או "3 ביצים": אם השם המלא לא מוכר, מנסים בלי כמויות ומילות תיאור
  const parts = text.split(' ').filter((part) => !/^[\d/½¼¾%-]+$/.test(part));
  const withColor = parts.filter((part) => COLOR_WORDS.includes(part) || !EXTRA_WORDS.includes(part)).join(' '); // "בצל ירוק קצוץ" הוא בצל ירוק, לא בצל
  const short = parts.filter((part) => !EXTRA_WORDS.includes(part)).join(' ');
  const name = [text, `${text}s`, `${text}es`, withColor, short].find((option) => DICTIONARY.has(option)); // apple מוצא את Apples
  return name ? toHebrew(name) : null;
}

// מצרך דומה למילה לא מוכרת. undefined אם אין
function findSimilar(word) {
  const text = word.trim().toLowerCase();
  const names = [...DICTIONARY.keys()].filter((name) => name.length > 2);
  const inside = names.filter((name) => ` ${text} `.includes(` ${name} `)); // "גבינת פטה כבשים" מכיל את "גבינת פטה"
  const typo = names.filter((name) => sameStart(name, text) >= 0.6); // "עגבנייהה" כמעט כמו "עגבנייה"
  const [best] = inside.length > 0
    ? inside.sort((a, b) => b.length - a.length)
    : typo.sort((a, b) => sameStart(b, text) - sameStart(a, text));
  return best && toHebrew(best);
}

// איזה חלק מהמילה הארוכה זהה מההתחלה: 1 = אותה מילה, 0.5 = חצי ממנה
function sameStart(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  return i / Math.max(a.length, b.length);
}

// 'Eggs' ← 'ביצים'. אם אין תרגום, נשאר השם באנגלית
function toHebrew(name) {
  const key = name.trim().toLowerCase();
  return DICTIONARY.get(key)?.names[0] ?? key;
}

// "ביצים, בצל" ← ['ביצים', 'בצל']. גם שורה חדשה (\n) מפרידה בין מצרכים
function splitWords(text) {
  return text.split(/[,;\n]/).map((word) => word.trim()).filter((word) => word !== '').flatMap(splitAnd);
}

// "ביצים וחלב" ← ['ביצים', 'חלב']. מפרידים רק אם כל חלק הוא מצרך מוכר
function splitAnd(text) {
  const parts = text.split(/\s+ו(?=\S)/);
  return toFoodName(text) === null && parts.every(toFoodName) ? parts : [text];
}

// ---------- שרת ----------
// כל המתכונים ששמם מתחיל באות מסוימת. כל הפניות לשרת עוברות כאן
async function fetchMeals(letter) {
  // אם אין תשובה אחרי 15 שניות, fetch נכשלת ועוברים ל-catch
  const res = await fetch(`${API}/search.php?f=${letter}`, { signal: AbortSignal.timeout?.(15000) });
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
    name: DISH_NAMES[String(meal.strMeal).trim()] ?? meal.strMeal, // למנות מוכרות יש שם בעברית
    english: meal.strMeal,
    image: meal.strMealThumb,
    category: isText(meal.strCategory) ? meal.strCategory : 'Miscellaneous',
    area: isText(meal.strArea) ? meal.strArea : 'Unknown',
    instructions: String(meal.strInstructions ?? ''),
    video: meal.strYoutube,
    ingredients,
  };
}

// ממירה מתכון מ-recipes.js או מ-israeli.js לאותו מבנה בדיוק
function normalizeWebRecipe(recipe) {
  return {
    ...recipe,
    image: '',
    video: '',
    ingredients: recipe.ingredients.map(([name, measure]) => ({ name, measure })),
  };
}

// שם המנה בלי רווחים, סימנים והמילה Recipe, כדי ש-"Egg-Drop Soup" ו-"Egg Drop Soup Recipe" ייחשבו אותה מנה
function dishKey(name) {
  return name.toLowerCase().replace(/\brecipe\b/g, '').replace(/[\s,.!'’&()-]/g, '');
}

// מאחדת את כל המקורות לרשימה אחת, בלי מתכונים קצרים מדי. מנה שכבר יש בעברית לא נכנסת שוב מהשרת
function mergeRecipes(fromServer) {
  const inHebrew = [...ISRAELI_RECIPES, ...WEB_RECIPES].map(normalizeWebRecipe);
  const all = [...inHebrew, ...fromServer].filter((meal) => neededNames(meal).length >= MIN_FOODS);
  const dishes = all.map((meal) => dishKey(meal.english ?? meal.name));
  return all.filter((meal, i) => dishes.indexOf(dishes[i]) === i);
}

// ניסיון שני לבקשה שנכשלה. אם השרת לא ענה 15 שניות, לא מחכים לו עוד פעם
async function fetchTwice(letter) {
  try {
    return await fetchMeals(letter);
  } catch (err) {
    if (err.name === 'TimeoutError') throw err;
    return fetchMeals(letter);
  }
}

// טוענת את כל המתכונים פעם אחת. אחרי זה החיפוש והסינון עובדים על המערך, בלי לחכות לשרת
async function loadRecipes() {
  loading = true;
  error = '';
  brokenPictures = []; // אולי עכשיו התמונות ייטענו
  render();
  try {
    // כל הבקשות יוצאות יחד, וכל אחת מקבלת ניסיון שני. allSettled מחכה לכולן, גם אם אחת נכשלה
    const answers = await Promise.allSettled(LETTERS.map(fetchTwice));
    const arrived = answers.filter((answer) => answer.status === 'fulfilled').flatMap((answer) => answer.value);
    const failed = answers.find((answer) => answer.status === 'rejected');

    const fromServer = arrived.map(normalizeMeal).filter(isMeal);
    if (fromServer.length > 0) recipes = mergeRecipes([...fromServer, ...recipes]); // מה שכבר הגיע נשאר
    if (failed) throw failed.reason;
    if (fromServer.length === 0) throw new Error('הנתונים מהשרת הגיעו במבנה לא מוכר');
  } catch (err) {
    const reason = /[א-ת]/.test(err.message) ? err.message : 'אין תשובה תקינה מהשרת'; // הודעות של הדפדפן מגיעות באנגלית
    error = `לא הצלחנו לטעון את כל המתכונים (${reason}). נסו שוב. אם זה חוזר, בדקו את החיבור לאינטרנט.`;
    if (recipes.length === 0) recipes = mergeRecipes([]); // בלי השרת נשארים המתכונים בעברית
  }
  loading = false;
  loaded = true;
  render();
}

// מי שמחפש מנה, או בוחר מה בא לו כשהמקרר ריק, רוצה לראות גם מתכונים שחסר בהם הרבה
function startLimits() {
  return { now: PAGE_SIZE, near: PAGE_SIZE, far: isBrowsing() ? PAGE_SIZE : 0 };
}

// בפעם הראשונה טוענים מהשרת, ואחר כך רק מציגים שוב
function loadOrRender() {
  if (!loaded && !loading) loadRecipes();
  else render();
}

// אחרי כל שינוי במקרר או במזווה
function showRecipes() {
  onlyFavorites = false;
  dishQuery = '';
  dishForm.reset();
  limits = startLimits();
  if (homeFoods().length > 0 || isBrowsing()) loadOrRender();
  else render();
}

// ---------- התאמה למקרר ----------
// שמות כל המצרכים שיש בבית: מהמקרר ומהמזווה
function homeFoods() {
  return [...fridge.map((food) => food.name), ...pantry];
}

// האם המצרך food מתאים במקום name: אותו מצרך, או אחד מה-includes שלו במילון
function covers(food, name) {
  return food === name || (DICTIONARY.get(food)?.includes ?? []).includes(name);
}

// המצרך מהבית שמתאים למתכון: 'בצל' בשביל 'שאלוט'. undefined אם אין
function findAtHome(apiName) {
  const name = toHebrew(apiName);
  if (BASIC_NAMES.includes(name)) return name;
  const foods = homeFoods();
  if (Object.hasOwn(MIXES, name) && MIXES[name].every((part) => foods.includes(part))) return MIXES[name].join(' ו'); // קמח ואבקת אפייה במקום קמח תופח
  return foods.includes(name) ? name : foods.find((food) => covers(food, name));
}

// מצרך שהמתכון עצמו מסמן כתוספת להגשה או לקישוט, או כמשהו שאפשר להחליף במים. הוא לא נספר כחסר
function isOptional(item) {
  return /^(to serve|garnish)|לא חובה|או מים/i.test(item.measure ?? '');
}

// המצרכים מהמקרר שהמתכון משתמש בהם
function usedFoods(meal) {
  return fridge.filter((food) => meal.ingredients.some((item) => covers(food.name, toHebrew(item.name))));
}

// אלה מתוכם שצריך להציל
function urgentFoods(meal) {
  return usedFoods(meal).filter((food) => food.urgent);
}

// המצרכים שבאמת צריך: בלי מצרכי הבסיס (שמן, מלח, תבלינים) ובלי מה שלא חובה. מצרך שכתוב פעמיים נספר פעם אחת
function neededNames(meal) {
  const names = meal.ingredients.filter((item) => !isOptional(item)).map((item) => toHebrew(item.name));
  return [...new Set(names)].filter((name) => !BASIC_NAMES.includes(name));
}

function missingItems(meal) {
  return meal.ingredients.filter((item) => !isOptional(item) && !findAtHome(item.name));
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

// ממיינת: קודם מה שמציל יותר מצרכים, אחר כך מה שחסר בו הכי מעט, ואז מה שמשתמש ביותר מהמקרר.
// מחשבים כל מספר פעם אחת לכל מתכון, כי המיון משווה כל מתכון הרבה פעמים
function sortByMatch(meals) {
  return meals
    .map((meal) => ({ meal, urgent: urgentFoods(meal).length, missing: missingNames(meal).length, used: usedFoods(meal).length }))
    .sort((a, b) => b.urgent - a.urgent || a.missing - b.missing || b.used - a.used)
    .map((item) => item.meal);
}

// מחלקת את המתכונים לקבוצות: { now: [...], near: [...], far: [...] }
function splitToGroups(meals) {
  const groups = Object.fromEntries(RESULT_GROUPS.map((group) => [group.id, []]));
  meals.forEach((meal) => {
    const missing = missingNames(meal).length;
    groups[RESULT_GROUPS.find((group) => missing <= group.max).id].push(meal);
  });
  return groups;
}

// ---------- חיפוש לפי שם מנה ----------
// אותיות שנשמעות אותו דבר הופכות לאחת, ובמילה ארוכה גם הסוף יורד. כך "כובה" מוצאת "קובה", ו"סופריטה" מוצאת "סופריטו"
function soundKey(text) {
  return text.toLowerCase()
    .replace(/[-־/]/g, ' ')
    .replace(/[^a-z0-9א-ת\s]/g, '')
    .replace(/[קך]/g, 'כ').replace(/ט/g, 'ת').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ף/g, 'פ').replace(/ץ/g, 'צ')
    .replace(/וו/g, 'ו').replace(/יי/g, 'י')
    .split(/\s+/).filter((word) => !['', 'עמ', 'של'].includes(word)) // "עם" כבר הפכה ל"עמ"
    .map((word) => (word.length > 3 ? word.replace(/^ו/, '') : word)) // "ואורז" הוא אורז
    .map((word) => word.replace(/(.{2,})ות$/, '$1ה').replace(/(.{2,})ימ$/, '$1')) // "עוגות" ו"סלטים" הם עוגה וסלט
    .map((word) => word.replace(/ת$/, 'ה')) // "עוגת שוקולד" היא עוגה
    .map((word) => (word.length > 4 ? word.replace(/[האו]+$/, '') : word));
}

// אותה מילה, או מילה שמתחילה באחרת: "מפרום" ו"מפרומים". רק ממילה של 4 אותיות, כדי ש"לבן" לא ימצא "לבנה"
function sameWord(a, b) {
  return a === b || (b.length >= 4 && a.startsWith(b)) || (a.length >= 4 && b.startsWith(a));
}

// כל מילה בחיפוש צריכה להופיע באחד השמות של המנה
function matchesDish(meal, query) {
  const words = soundKey([meal.name, ...(meal.aliases ?? []), meal.english ?? '', meal.community ?? ''].join(' '));
  const wanted = soundKey(query);
  return wanted.length > 0 && wanted.every((part) => words.some((word) => sameWord(word, part)));
}

// ---------- מה מציגים ----------
// האם מסתכלים על כל המתכונים, ולא רק על מה שמתאים למקרר
function isBrowsing() {
  return dishQuery !== '' || (fridge.length === 0 && hasChoice());
}

// המתכונים לפני הסינון: המועדפים, תוצאות החיפוש לפי שם, או מה שמתאים למקרר
function allMeals() {
  if (onlyFavorites) return favorites.map((meal) => ownMeals.find((own) => own.id === meal.id) ?? meal); // התמונה של מתכון שלכם נשמרת רק ב-ownMeals
  if (dishQuery !== '') return [...ownMeals, ...recipes].filter((meal) => matchesDish(meal, dishQuery));
  if (isBrowsing()) return [...ownMeals, ...recipes];
  if (homeFoods().length === 0) return ownMeals;
  return [...ownMeals, ...recipes.filter((meal) => usedFoods(meal).length > 0 || missingNames(meal).length === 0)];
}

// מתכון עובר רק אם הוא מתאים לכל מה שנבחר
function passesFilters(meal) {
  return (dishType === 'all' || TYPES.find((type) => type.id === dishType).test(meal))
    && (level === 'all' || findLevel(meal).id === level)
    && (area === 'all' || (meal.area ?? 'Unknown') === area)
    && LABELS.filter((label) => labels.includes(label.id)).every((label) => label.test(meal));
}

// האם בחרו סוג, רמה או מטבח
function hasChoice() {
  return dishType !== 'all' || level !== 'all' || area !== 'all';
}

function hasFilters() {
  return hasChoice() || labels.length > 0;
}

// מה שבחרו, במילים: 'מרקים, מושקע, ישראלי'
function choiceText() {
  const names = [
    TYPES.find((type) => type.id === dishType)?.text,
    LEVELS.find((item) => item.id === level)?.text,
    AREA_NAMES[area] ?? (area === 'all' ? undefined : area),
  ];
  return names.filter((name) => name !== undefined).join(', ');
}

// המטבחים שאפשר לבחור. כשהמקרר ריק מציעים את כולם, גם לפני שהמתכונים נטענו
function areaChoices(all) {
  if (fridge.length > 0 || onlyFavorites || dishQuery !== '') return all.map((meal) => meal.area ?? 'Unknown');
  if (!loaded) return Object.keys(AREA_NAMES);
  return [...ownMeals, ...recipes].map((meal) => meal.area ?? 'Unknown');
}

// המצרך מהמילון שחסר בהכי הרבה מתכונים ברשימה: { name: 'חלב', count: 3 }
function mostMissing(list) {
  const names = list.flatMap(missingNames).filter((name) => DICTIONARY.has(name));
  const counts = names.reduce((sum, name) => { // { חלב: 3, קמח: 5 }
    sum[name] = (sum[name] ?? 0) + 1;
    return sum;
  }, {});
  const [name] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]); // הראשון הוא הנפוץ ביותר
  return name ? { name, count: counts[name] } : null;
}

// ההמלצה "חסר לכם רק אחד", לפי כל המתכונים שעברו את הסינון. null אם אין מה להמליץ
function findSuggestion(list) {
  if (loading || onlyFavorites || dishQuery !== '') return null;
  const oneMissing = mostMissing(list.filter((meal) => missingNames(meal).length === 1));
  if (oneMissing) {
    const target = oneMissing.count === 1 ? 'עוד מתכון אחד לפחות' : `עוד ${oneMissing.count} מתכונים לפחות`;
    return { name: oneMissing.name, title: `חסר לכם רק אחד: ${oneMissing.name}`, text: `אם תוסיפו, תוכלו להכין ${target}.` };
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
  names.forEach((name) => {
    const exists = fridge.some((food) => food.name === name);
    if (!exists) fridge = [...fridge, { name, urgent: false }];
  });

  notice = '';
  similarFoods = [...new Set(unknown.map(findSimilar).filter(Boolean))];
  if (unknown.length > 0) {
    const advice = similarFoods.length > 0 ? 'אולי התכוונתם לזה?' : 'כתבו כל מצרך בנפרד, עם פסיק ובלי כמויות.';
    notice = `לא מכירים: ${unknown.join(', ')}. ${advice}`;
  }
  if (words.length === 0) notice = 'כתבו מצרך אחד לפחות.';
  saveList(FRIDGE_KEY, fridge);
  showRecipes();
}

// לחיצה על הצעה: שאר ההצעות נשארות
function addSimilar(name) {
  const rest = similarFoods.filter((food) => food !== name);
  addFoods(name);
  similarFoods = rest;
  render();
}

function removeFood(name) {
  fridge = fridge.filter((food) => food.name !== name);
  notice = '';
  similarFoods = [];
  saveList(FRIDGE_KEY, fridge);
  showRecipes();
}

// לחיצה על מצרך במדף: מכניסה אותו למקרר, או מוציאה אם הוא כבר שם
function toggleFood(name) {
  if (fridge.some((food) => food.name === name)) removeFood(name);
  else addFoods(name);
}

// "מה תמיד יש אצלכם?": לחיצה מסמנת, ולחיצה שנייה מבטלת
function togglePantry(name) {
  savePantry(pantry.includes(name) ? pantry.filter((item) => item !== name) : [...pantry, name]);
}

function savePantry(names) {
  pantry = names;
  notice = '';
  saveList(PANTRY_KEY, pantry);
  showRecipes();
}

function hasAllStaples() {
  return STAPLES.every((name) => pantry.includes(name));
}

function searchDish(text) {
  dishQuery = text.trim();
  onlyFavorites = false;
  clearChoices();
  limits = startLimits();
  loadOrRender();
}

// מנקה את מה שבחרו לחיפוש הזה. כשר, צמחוני ושאר המאפיינים נשארים, כי הם נכונים גם לחיפוש הבא
function clearChoices() {
  dishType = 'all';
  level = 'all';
  area = 'all';
}

function clearFilters() {
  clearChoices();
  labels = [];
  saveList(LABELS_KEY, labels);
}

// אחרי בחירה של סוג, רמה או מטבח. כשהמקרר ריק מציגים את כל המתכונים שמתאימים לבחירה
function showChoice() {
  limits = startLimits();
  if (isBrowsing()) loadOrRender();
  else render();
}

// לחיצה שנייה על אותו סוג מבטלת אותו
function chooseType(id) {
  dishType = dishType === id ? 'all' : id;
  showChoice();
}

// לחיצה שנייה על אותה רמה מבטלת אותה
function chooseLevel(id) {
  level = level === id ? 'all' : id;
  showChoice();
}

function toggleLabel(id) {
  labels = labels.includes(id) ? labels.filter((item) => item !== id) : [...labels, id];
  saveList(LABELS_KEY, labels);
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
    : [...favorites, meal.category === 'Own' ? { ...meal, image: '' } : meal]; // לא שומרים את אותה תמונה פעמיים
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

// מקטינה את התמונה לרוחב 600 פיקסלים וחותכת אותה בגובה 900, כי ב-localStorage יש מקום לכ-5MB בלבד.
// מחזירה את התמונה כטקסט (data URL), שאפשר לשמור ולשים ב-src
async function readImage(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 600 / picture.width);
  const canvas = document.createElement('canvas');
  canvas.width = picture.width * scale;
  canvas.height = Math.min(900, picture.height * scale);
  const pen = canvas.getContext('2d');
  pen.fillStyle = 'white'; // ב-JPEG אין שקיפות. בלי רקע לבן, החלקים השקופים יוצאים שחורים
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, picture.height * scale); // מה שמתחת ל-900 נשאר מחוץ לתמונה
  return canvas.toDataURL('image/jpeg', 0.8);
}

// הכמות שלפני שם המצרך: "200 גרם קמח" ← "200 גרם"
function amountIn(line) {
  const parts = line.split(/\s+/);
  const last = parts.findLastIndex((part) => /[\d½¼¾]/.test(part) || UNIT_WORDS.includes(part.replace('״', '"').replace('׳', "'")));
  return parts.slice(0, last + 1).join(' ').replace(/^[-–•*]\s*/, '');
}

async function addOwnMeal() {
  if (savingOwnMeal) return;
  const lines = splitWords(ownIngredients.value);
  const words = [...new Set(lines.map((line) => toFoodName(line) ?? line))]; // כל מצרך פעם אחת
  if (ownName.value.trim() === '' || words.length === 0) {
    ownMessage = 'צריך שם ולפחות מצרך אחד.';
    render();
    return;
  }

  savingOwnMeal = true;
  const name = ownName.value.trim();
  const instructions = ownInstructions.value.trim();
  try {
    const file = ownImage.files[0];
    const meal = {
      id: `own-${Date.now()}`,
      name,
      image: file ? await readImage(file) : '',
      category: 'Own',
      area: 'Unknown',
      instructions,
      video: '',
      ingredients: words.map((word) => ({ name: word, measure: amountIn(lines.find((line) => toFoodName(line) === word) ?? '') })),
    };
    ownMeals = [...ownMeals, meal];
    const unknown = words.filter((word) => toFoodName(word) === null);
    ownMessage = saveList(OWN_KEY, ownMeals)
      ? `"${meal.name}" נוסף לרשימת המתכונים.`
      : `"${meal.name}" מוצג, אבל אין מקום לשמור אותו והוא ייעלם אחרי רענון.`;
    if (unknown.length > 0) ownMessage += ` לא מכירים: ${unknown.join(', ')}. מצרך לא מוכר נחשב חסר.`;
    if (!passesFilters(meal)) { // כדי שהמתכון החדש בטוח יופיע
      clearFilters();
      ownMessage += ' הסינון נוקה כדי להציג אותו.';
    }
    onlyFavorites = false;
    dishQuery = '';
    dishForm.reset();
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

function createStaple(name) {
  return createToggle(`pantry-${name}`, 'filter-button', name, pantry.includes(name), () => togglePantry(name));
}

function createType(type) {
  return createToggle(`type-${type.id}`, 'filter-button', type.text, dishType === type.id, () => chooseType(type.id));
}

function createLevel(option) {
  return createToggle(`level-${option.id}`, 'filter-button', option.text, level === option.id, () => chooseLevel(option.id));
}

function createLabel(label) {
  return createToggle(`filter-${label.id}`, 'filter-button', label.text, labels.includes(label.id), () => toggleLabel(label.id));
}

// ממלאת select באפשרויות שיש להן מתכון, לפי הא"ב
function fillSelect(select, values, names, selected) {
  const options = [...new Set([...values, selected])] // מה שנבחר נשאר ברשימה גם אם אין לו מתכון
    .filter((value) => value !== 'all')
    .map((value) => createOption(value, names[value] ?? value))
    .sort((a, b) => a.textContent.localeCompare(b.textContent, 'he'));
  select.replaceChildren(createOption('all', 'הכול'), ...options);
  select.value = selected;
}

// הכתובת של תמונת המתכון: תמונה מה-API או מהמשתמש, או תמונה מ-photos.js. בלי תמונה חוזר טקסט ריק
function pictureAddress(meal) {
  if (brokenPictures.includes(meal.id)) return '';
  if (isText(meal.image)) return meal.image;
  const photo = PHOTOS[meal.id];
  if (!photo) return '';
  const file = encodeURIComponent(photo.file);
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${photo.folder}/${file}/${photo.width ?? 500}px-${file}`;
}

function createPicture(meal) {
  const address = pictureAddress(meal);
  if (address === '') { // בלי תמונה מציגים אימוג'י של המנה, או את הלוגו
    const picture = makeElement('div', meal.emoji ? 'no-image emoji' : 'no-image', meal.emoji ?? '');
    picture.setAttribute('aria-hidden', 'true');
    return picture;
  }
  const img = makeElement('img', '');
  img.loading = 'lazy'; // התמונה נטענת רק כשמתקרבים אליה בגלילה
  img.alt = meal.name;
  img.src = address;
  img.addEventListener('error', () => { // התמונה לא נטענה: מציגים אימוג'י במקומה
    brokenPictures.push(meal.id);
    if (openMealId === meal.id) render(); // במתכון פתוח יורד גם שם הצלם
    else img.replaceWith(createPicture(meal)); // מחליפים רק את התמונה, בלי לצייר את כל הדף
  });
  return img;
}

// מי צילם את התמונה, ובאיזה רישיון. הרישיון דורש לכתוב את זה
function createCredit(meal) {
  const photo = PHOTOS[meal.id];
  const line = makeElement('p', 'source', 'התמונה להמחשה. צילום: ');
  const link = makeElement('a', '', photo.author);
  link.id = `photo-${meal.id}`;
  link.href = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.file)}`;
  link.target = '_blank';
  link.rel = 'noopener';
  line.append(link, ` (${photo.license}), מתוך Wikimedia Commons`);
  return line;
}

// השפה של הטקסט, כדי שקורא מסך יקרא אותו נכון
function textLanguage(text) {
  return /[א-ת]/.test(text) ? 'he' : 'en';
}

// החלק שנפתח בלחיצה על "למתכון": כמויות, הוראות הכנה וסרטון
function createRecipe(meal) {
  const recipe = makeElement('div', 'recipe');
  const list = makeElement('ul', '');
  list.append(...meal.ingredients.map((item) => {
    const food = findAtHome(item.name);
    const name = toHebrew(item.name);
    const [sign, meaning] = food ? ['✓', 'יש בבית'] : isOptional(item) ? ['○', 'אפשר גם בלי'] : ['✗', 'חסר'];
    const mark = makeElement('span', '', sign);
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', meaning); // קורא מסך אומר מילה במקום סימן
    const measure = makeElement('span', '', item.measure ?? '');
    measure.dir = 'auto'; // באנגלית משמאל לימין, ובעברית מימין לשמאל
    const line = makeElement('li', '');
    line.append(mark, ` ${name} `, measure);
    if (food && food !== name) line.append(` (יש לכם ${food})`); // מצרך דומה, או מצרך שכולל אותו
    return line;
  }));

  const have = meal.ingredients.length - missingItems(meal).length;
  recipe.append(makeElement('p', 'have', `יש לכם ${have} מתוך ${meal.ingredients.length} מצרכים`));
  if (meal.ingredients.some((item) => isOptional(item) && !findAtHome(item.name))) recipe.append(makeElement('p', 'missing', '○ מצרך שאפשר גם בלעדיו. הוא לא נספר כחסר.'));

  const instructions = makeElement('p', 'instructions', meal.instructions || 'אין הוראות הכנה.');
  instructions.dir = 'auto'; // אנגלית משמאל לימין, עברית מימין לשמאל
  instructions.lang = textLanguage(instructions.textContent);
  recipe.append(list, instructions);
  if (PHOTOS[meal.id] && pictureAddress(meal) !== '') recipe.append(createCredit(meal));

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

// שורה אחת קצרה על המתכון: רמת קושי, זמן אם הוא ידוע, העדה, ועד שני מאפיינים
function mealFacts(meal) {
  const texts = LABELS.filter((label) => label.test(meal)).map((label) => label.text);
  return [findLevel(meal).text, timeText(meal), meal.community, ...texts.slice(0, 2)].filter(isText).join(' · ');
}

// מאיפה המתכון. למתכון מהרשת יש קישור לעמוד המקורי
function createSource(meal) {
  const line = makeElement('p', 'source', 'מקור: ');
  if (meal.category === 'Own') {
    line.append('המתכון שלי');
  } else if (!isText(meal.link) || !meal.link.startsWith('https://')) { // רק קישור רגיל
    line.append('TheMealDB, באנגלית');
  } else {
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

  const title = makeElement('h4', '', meal.name);
  title.id = `title-${meal.id}`;
  title.dir = 'auto';
  title.lang = textLanguage(meal.name);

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

// קבוצת תוצאות: כותרת, כרטיסים, וכפתור אם יש עוד
function createGroup(group, meals) {
  const section = makeElement('div', 'group');
  section.id = `group-${group.id}`;
  const shown = shownMeals(group, meals);
  if (shown.length > 0) section.append(makeElement('h3', '', `${group.title} (${meals.length})`));
  if (group.id === 'now' && meals.length === 0) {
    section.append(makeElement('h3', '', group.title));
    section.append(makeElement('p', '', 'אין עדיין מתכון שיש לכם בו הכול. הוסיפו מצרך, או סמנו למעלה מה תמיד יש אצלכם.'));
  }

  const cards = makeElement('div', 'cards');
  cards.append(...shown.map(createCard));
  section.append(cards);

  if (shown.length < meals.length) {
    const text = shown.length === 0 ? `להציג גם ${countText(meals.length)}, עם 3 מצרכים חסרים ויותר` : 'להציג עוד מתכונים';
    section.append(createButton(`more-${group.id}`, 'show-more', text, () => showMore(group.id, shown.length)));
  }
  return section;
}

// המתכונים שמוצגים מתוך קבוצה. המועדפים והמתכונים שלכם מוצגים תמיד
function shownMeals(group, meals) {
  return meals.filter((meal, i) => onlyFavorites || i < limits[group.id] || meal.category === 'Own');
}

function showMore(groupId, firstNew) {
  limits[groupId] += PAGE_SIZE;
  render();
  // המקלדת ממשיכה מהמתכון החדש הראשון
  document.querySelector(`#group-${groupId} .cards`).children[firstNew].querySelector('.open').focus({ preventScroll: true });
}

// "מתכון אחד" או "5 מתכונים"
function countText(number) {
  return number === 1 ? 'מתכון אחד' : `${number} מתכונים`;
}

// all = לפני הסינון, groups = אחרי הסינון, מחולקים לקבוצות
function statusText(all, groups) {
  const found = groups.now.length + groups.near.length + groups.far.length;
  if (loading) return 'טוען מתכונים...';
  if (onlyFavorites && favorites.length === 0) return 'עוד אין מועדפים. לחצו על ☆ במתכון שאהבתם.';
  if (found === 0 && all.length > 0) return `לא נמצאו מתכונים שעוברים את הסינון שבחרתם. בלי הסינון יש ${all.length}.`;
  if (onlyFavorites) return `מועדפים שמוצגים: ${found}`;
  if (dishQuery !== '' && found === 0) return `לא נמצאו מתכונים בשם "${dishQuery}". נסו שם קצר יותר או מילה אחת.`;
  if (dishQuery !== '') return `לחיפוש "${dishQuery}" נמצאו: ${countText(found)}`;
  if (isBrowsing()) return `${choiceText()}: ${countText(found)}. סמנו מה יש במקרר כדי לראות מה חסר לכם.`;
  if (homeFoods().length === 0 && found > 0) return 'אלה המתכונים שהוספתם. לחצו על מצרך כדי לקבל עוד.';
  if (homeFoods().length === 0) return 'המקרר ריק. לחצו על מצרך אחד לפחות, או בחרו מה בא לכם.';
  if (found === 0) return 'לא נמצאו מתכונים עם המצרכים האלה. נסו להוסיף מצרך אחר.';
  if (groups.now.length + groups.near.length === 0) return 'בכל המתכונים שנמצאו חסרים 3 מצרכים ויותר. נסו להוסיף מצרך.';
  const now = groups.now.length > 0 ? `אפשר להכין עכשיו: ${countText(groups.now.length)}. ` : '';
  const near = groups.near.length > 0 ? `חסר מצרך אחד או שניים: ${countText(groups.near.length)}.` : '';
  return (now + near).trim();
}

// השורה שליד המקרר: כמה מתכונים אפשר להכין עכשיו
function goResultsText(groups) {
  if (loading) return 'טוען מתכונים...';
  if (isBrowsing() || onlyFavorites) return 'לתוצאות ↓';
  if (error !== '') return 'לא כל המתכונים נטענו. לפרטים ↓';
  if (groups.now.length > 0) return `אפשר להכין עכשיו ${countText(groups.now.length)} ↓`;
  if (groups.near.length > 0) return `חסר מצרך או שניים: ${countText(groups.near.length)} ↓`;
  return 'עוד אין מתכון קרוב. הוסיפו מצרך';
}

function rescuedText() {
  if (rescued.length === 0 || homeFoods().length === 0) return '';
  const last = rescued[rescued.length - 1];
  const total = rescued.length === 1 ? 'מצרך אחד' : `${rescued.length} מצרכים`;
  return `הצלתם מהפח ${total}! האחרון: ${last}.`;
}

// הפונקציה היחידה שמציגה מידע בדף. קוראים לה אחרי כל שינוי ב-state.
// היא מחשבת מה להציג, ושלוש הפונקציות שאחריה בונות כל אחת חלק אחד בדף
function render() {
  const focused = document.activeElement; // איפה המשתמש עומד עכשיו
  const focusedArea = focused?.closest('section, header');

  const all = allMeals(); // לפני הסינון
  const found = sortByMatch(all.filter(passesFilters)); // אחרי הסינון
  const groups = splitToGroups(found);

  renderFridge(groups);
  renderFilters(all);
  renderResults(all, found, groups);

  // הכפתורים נבנו מחדש, אז מחזירים את הפוקוס למי שעובד עם המקלדת.
  // אם הכפתור שנלחץ נעלם, הפוקוס עובר לכותרת של אותו אזור
  if (!focusedArea) return;
  const same = focused.isConnected ? focused : document.getElementById(focused.id);
  same?.focus({ preventScroll: true });
  if (document.activeElement !== same || same.closest('[hidden]')) focusedArea.querySelector('h1, h2').focus({ preventScroll: true });
}

function renderFridge(groups) {
  // 16 מצרכים קבועים, ואחריהם מה שהוסיפו בכתיבה
  const extraFoods = fridge.map((food) => food.name).filter((name) => !SHELF_FOODS.includes(name));
  shelves.replaceChildren(...[...SHELF_FOODS, ...extraFoods].map(createFood));
  shelves.classList.toggle('all', showAllFoods);
  moreFoodsButton.textContent = showAllFoods ? 'פחות מצרכים' : 'עוד מצרכים';
  moreFoodsButton.setAttribute('aria-expanded', String(showAllFoods));

  setText(noticeEl, notice);
  similarEl.replaceChildren(...similarFoods.map((name) => createButton(`similar-${name}`, '', `להוסיף ${name}`, () => addSimilar(name))));
  foodNames.replaceChildren(...FOODS.map((food) => createOption(food.names[0], '')));

  pantryList.replaceChildren(...STAPLES.map(createStaple));
  pantryTitle.textContent = pantry.length > 0 ? `מה תמיד יש אצלכם? (סימנתם ${pantry.length})` : 'מה תמיד יש אצלכם?';
  pantryAllButton.textContent = hasAllStaples() ? 'לבטל את כל הסימונים' : 'לסמן הכול';
  urgentList.replaceChildren(...fridge.map(createUrgent));
  fridgeHelp.hidden = fridge.length === 0;
  goResults.hidden = homeFoods().length === 0;
  setText(goResults, goResultsText(groups));
  basicsEl.textContent = BASIC_NAMES.join(', ');
  favoritesButton.textContent = onlyFavorites ? 'לכל המתכונים' : `★ מועדפים (${favorites.length})`;
  document.body.classList.toggle('connected', fridge.length > 0); // הכבל בציור מתחבר לצלחת
}

function renderFilters(all) {
  const mainLabels = LABELS.filter((label) => label.main);
  const moreLabels = LABELS.filter((label) => !label.main);
  const hiddenCount = moreLabels.filter((label) => labels.includes(label.id)).length;

  dishNames.replaceChildren(...[...ISRAELI_RECIPES, ...WEB_RECIPES].map((recipe) => createOption(recipe.name, '')));
  clearDishButton.hidden = dishQuery === '';
  typeFilters.replaceChildren(...TYPES.filter((type) => type.id !== 'own' || ownMeals.length > 0).map(createType));
  levelFilters.replaceChildren(...LEVELS.map(createLevel));
  mainFilters.replaceChildren(...mainLabels.map(createLabel));
  moreFilters.replaceChildren(...moreLabels.map(createLabel));
  moreTitle.textContent = hiddenCount > 0 ? `עוד (${hiddenCount})` : 'עוד';
  fillSelect(areaSelect, areaChoices(all), AREA_NAMES, area);
  clearFiltersButton.hidden = !hasFilters();
}

function renderResults(all, found, groups) {
  const showError = error !== '' && !loading && !onlyFavorites;
  resultsTitle.textContent = onlyFavorites ? 'המועדפים שלי' : 'מה אפשר לבשל';
  setText(statusEl, showError ? `${error} ${statusText(all, groups)}` : statusText(all, groups));
  statusEl.className = showError ? 'error' : '';
  retryButton.hidden = !showError;

  const close = [...groups.now, ...groups.near]; // מה שאפשר להכין, או כמעט
  summaryEl.textContent = close.length > 0 && !loading ? `התאמה ממוצעת: ${averageMatch(close)}%` : '';
  setText(rescuedEl, rescuedText());
  setText(ownMessageEl, ownMessage);

  // חסר לכם רק אחד
  const suggestion = findSuggestion(found);
  suggestionEl.hidden = suggestion === null;
  suggestionTitle.textContent = suggestion?.title ?? '';
  suggestionText.textContent = suggestion?.text ?? '';
  suggestionButton.textContent = suggestion ? `יש לי ${suggestion.name}` : '';
  suggestionButton.value = suggestion?.name ?? '';

  // בזמן הטעינה מראים שישה כרטיסים אפורים, ואחריה את הקבוצות
  if (loading && !onlyFavorites) {
    const skeletons = makeElement('div', 'cards');
    skeletons.append(...Array.from({ length: 6 }, createSkeleton));
    results.replaceChildren(skeletons);
    return;
  }
  const showEmptyNow = !isBrowsing() && !onlyFavorites && homeFoods().length > 0 && found.length > 0; // להסביר למה אין מה להכין עכשיו
  const visible = RESULT_GROUPS.filter((group) => groups[group.id].length > 0 || (group.id === 'now' && showEmptyNow));
  results.replaceChildren(...visible.map((group) => createGroup(group, groups[group.id])));
}

// ---------- אירועים ----------
searchForm.addEventListener('submit', (event) => {
  event.preventDefault(); // בלי זה הדפדפן יטען את הדף מחדש
  addFoods(searchInput.value);
  searchForm.reset(); // מנקה את השדה
});

// רשימה שהודבקה בשורות: שדה של שורה אחת מוחק את מעברי השורה, אז שמים פסיק במקומם
searchInput.addEventListener('paste', (event) => {
  const text = event.clipboardData.getData('text').trim();
  if (!text.includes('\n')) return;
  event.preventDefault();
  searchInput.setRangeText(text.replace(/\s*\n\s*/g, ', '), searchInput.selectionStart, searchInput.selectionEnd, 'end');
});

moreFoodsButton.addEventListener('click', () => {
  showAllFoods = !showAllFoods;
  render();
});

clearButton.addEventListener('click', () => {
  fridge = [];
  notice = '';
  similarFoods = [];
  saveList(FRIDGE_KEY, fridge);
  showRecipes();
});

suggestionButton.addEventListener('click', (event) => {
  if (event.detail > 1) return; // לחיצה כפולה לא תוסיף גם את ההצעה הבאה
  addFoods(suggestionButton.value);
});

retryButton.addEventListener('click', loadRecipes);

pantryAllButton.addEventListener('click', () => savePantry(hasAllStaples() ? [] : [...STAPLES]));

dishForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (dishInput.value.trim() !== '') searchDish(dishInput.value);
});

clearDishButton.addEventListener('click', showRecipes);

areaSelect.addEventListener('change', () => {
  area = areaSelect.value;
  showChoice();
});

clearFiltersButton.addEventListener('click', () => {
  clearFilters();
  showChoice();
});

favoritesButton.addEventListener('click', () => {
  onlyFavorites = !onlyFavorites;
  dishQuery = '';
  dishForm.reset();
  clearChoices();
  render();
  if (onlyFavorites) resultsTitle.scrollIntoView(); // המועדפים נמצאים מתחת למקרר
});

ownForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addOwnMeal();
});

// הפעם הראשונה: המקרר השמור, ואם יש בו מצרכים גם המתכונים
showRecipes();

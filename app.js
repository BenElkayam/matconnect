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

// הסינון המהיר. כדי להוסיף כפתור מוסיפים כאן שורה
const QUICK_FILTERS = [
  { id: 'half-hour', text: "עד 30 דק'", test: (meal) => estimateMinutes(meal) <= 30 },
  { id: 'hour', text: 'עד שעה', test: (meal) => estimateMinutes(meal) <= 60 },
  { id: 'protein', text: 'הרבה חלבון', test: isHighProtein },
  { id: 'low-fat', text: 'מעט שומן', test: isLowFat },
  { id: 'light', text: 'קל יחסית', test: isLight },
];

// ---------- state: כל מה שמשתנה באפליקציה ----------
let recipes = []; // כל המתכונים מהשרת. נטענים פעם אחת
let fridge = loadFridge(); // המצרכים שיש בבית: [{ name: 'ביצים', urgent: false }]
let ownMeals = loadList(OWN_KEY, isMeal); // מתכונים שהמשתמש הוסיף
let favorites = loadList(FAVORITES_KEY, isMeal); // המתכונים המועדפים
let rescued = loadList(RESCUED_KEY, isText); // שמות המצרכים שהצלנו מהפח
let loading = false;
let error = '';
let notice = ''; // הודעה ליד טופס המצרכים
let ownMessage = ''; // הודעה ליד טופס המתכון שלי
let category = 'all'; // סוג המנה שנבחר
let area = 'all'; // המטבח שנבחר
let quickFilters = []; // ה-id של כפתורי הסינון הלחוצים
let onlyFavorites = false;
let openMealId = null; // המתכון שפתוח עכשיו
let savingOwnMeal = false; // כדי שלחיצה כפולה לא תשמור פעמיים

// ---------- האלמנטים בדף ----------
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const foodNames = document.querySelector('#food-names');
const noticeEl = document.querySelector('#notice');
const fridgeList = document.querySelector('#fridge-list');
const clearButton = document.querySelector('#clear-button');
const fridgeHelp = document.querySelector('#fridge-help');
const favoritesButton = document.querySelector('#favorites-button');
const quickFiltersEl = document.querySelector('#quick-filters');
const categorySelect = document.querySelector('#category');
const areaSelect = document.querySelector('#area');
const clearFiltersButton = document.querySelector('#clear-filters');
const basicsEl = document.querySelector('#basics');
const statusEl = document.querySelector('#status');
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
  const isEnglish = /^[a-z][a-z -]+$/.test(text); // מילה באנגלית מתקבלת גם אם היא לא במילון
  return DICTIONARY.has(text) || isEnglish ? toHebrew(text) : null;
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
    instructions: meal.strInstructions,
    video: meal.strYoutube,
    ingredients,
  };
}

// טוענת את כל המתכונים פעם אחת. אחרי זה החיפוש והסינון עובדים על המערך, בלי לחכות לשרת
async function loadRecipes() {
  if (loading || recipes.length > 0 || fridge.length === 0) {
    render();
    return;
  }

  loading = true;
  error = '';
  render();
  try {
    const lists = await Promise.all(LETTERS.map(fetchMeals)); // כל הבקשות יוצאות יחד
    recipes = lists.flat().map(normalizeMeal).filter(isMeal);
    if (recipes.length === 0) throw new Error('הנתונים מהשרת הגיעו במבנה לא מוכר');
  } catch (err) {
    error = `לא הצלחנו לטעון מתכונים (${err.message}). בדקו שיש חיבור לאינטרנט ולחצו שוב על "מצאו לי מתכונים".`;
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
// ב-API אין זמן, קלוריות או מספר מנות. לכן אלה הערכות בלבד, וכך הן גם מוצגות

// מחברת את כל הזמנים שכתובים בהוראות, ומוסיפה 10 דקות להכנות. Infinity = אין זמן בהוראות
function estimateMinutes(meal) {
  const text = (meal.instructions ?? '')
    .replace(/half an hour/gi, '30 minutes')
    .replace(/\b(an|one) hour/gi, '1 hour')
    .replace(/(a few|several) hours/gi, '3 hours')
    .replace(/overnight/gi, '8 hours')
    .replace(/(\d+) ?(1\/2|½)/g, '$1.5') // "1 1/2 hours" הופך ל-"1.5 hours"
    .replace(/(1\/2|½)/g, '0.5');
  // "20 minutes", "1-2 hrs", "10 to 15 mins". בטווח לוקחים את המספר הגבוה
  const times = [...text.matchAll(/([\d.]+)(?:\s*(?:-|–|to|or)\s*([\d.]+))?\s*(min|hour|hr)/gi)];
  if (times.length === 0) return Infinity;
  return times.reduce((sum, [, from, to, unit]) => {
    return sum + Number(to ?? from) * (unit.toLowerCase() === 'min' ? 1 : 60);
  }, 10);
}

function timeText(meal) {
  const minutes = estimateMinutes(meal);
  if (minutes === Infinity) return 'זמן לא ידוע';
  if (minutes <= 30) return "עד 30 דק'";
  if (minutes <= 60) return 'עד שעה';
  if (minutes <= 120) return 'שעה עד שעתיים';
  return 'יותר משעתיים';
}

// כמה גרם בערך יש בכמות: "500g" ← 500, "2 tbs" ← 30, "1/2 cup" ← 100. null אם אין מספר.
// pieceGrams = כמה שוקלת חתיכה אחת, כשכתוב רק "2"
function toGrams(measure, pieceGrams = 100) {
  const text = String(measure ?? '').toLowerCase()
    .replace('½', ' 1/2').replace('¼', ' 1/4').replace('¾', ' 3/4');
  const metric = text.match(/([\d.]+)\s*(kg|g|gr|grams?|ml)\b/); // משקל כתוב תמיד עדיף: "3 rashers (100g)"
  if (metric) return Number(metric[1]) * (metric[2] === 'kg' ? 1000 : 1);

  const fraction = text.match(/(\d+\s+)?(\d+)\/(\d+)/); // "1 1/2" או "1/2"
  const whole = text.match(/[\d.]+/);
  if (!whole) return null;
  const amount = fraction ? Number(fraction[1] ?? 0) + fraction[2] / fraction[3] : Number(whole[0]);
  const unit = GRAMS_PER_UNIT.find(([pattern]) => pattern.test(text));
  return amount * (unit ? unit[1] : pieceGrams);
}

// כמה גרם יש במתכון ממצרכים של רשימה אחת. כמות שלא כתובה נחשבת 50 גרם
function gramsFrom(meal, names) {
  return meal.ingredients
    .filter((item) => names.includes(toHebrew(item.name)))
    .reduce((sum, item) => {
      const pieceGrams = toHebrew(item.name) === 'ביצים' ? 50 : 100;
      return sum + (toGrams(item.measure, pieceGrams) ?? 50);
    }, 0);
}

function isHighProtein(meal) {
  return meal.category !== 'Dessert' && gramsFrom(meal, PROTEIN_FOODS) >= 400;
}

function isLowFat(meal) {
  const isFried = /deep.?(fat|fry|fried)/i.test(meal.instructions ?? '');
  const hasFattyCut = meal.ingredients.some((item) => /thigh|leg|wing|drumstick/i.test(item.name)); // עוף עם עור
  return !isFried && !hasFattyCut && gramsFrom(meal, FATTY_FOODS) <= 30; // שתי כפות לכל המתכון
}

function isLight(meal) {
  return isLowFat(meal) && meal.category !== 'Dessert' && gramsFrom(meal, SUGAR_AND_STARCH) <= 250;
}

// ---------- מה מציגים ----------
// כל המתכונים שמתאימים למקרר, לפני הסינון
function allMeals() {
  return onlyFavorites ? favorites : [...ownMeals, ...recipes.filter((meal) => usedFoods(meal).length > 0)];
}

function passesFilters(meal) {
  return (category === 'all' || meal.category === category)
    && (area === 'all' || (meal.area ?? 'Unknown') === area)
    && QUICK_FILTERS.filter((filter) => quickFilters.includes(filter.id)).every((filter) => filter.test(meal));
}

function hasFilters() {
  return category !== 'all' || area !== 'all' || quickFilters.length > 0;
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
    const target = oneMissing.count === 1 ? 'לעוד מתכון אחד' : `לעוד ${oneMissing.count} מתכונים`;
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

  notice = unknown.length > 0 ? `לא מכירים: ${unknown.join(', ')}. כתבו כל מצרך בנפרד, עם פסיק ובלי כמויות, או נסו באנגלית.` : '';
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

function clearFilters() {
  category = 'all';
  area = 'all';
  quickFilters = [];
}

function toggleQuickFilter(id) {
  quickFilters = quickFilters.includes(id)
    ? quickFilters.filter((item) => item !== id)
    : [...quickFilters, id];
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
      ingredients: words.map((word) => ({ name: toFoodName(word) ?? word, measure: '' })),
    };
    ownMeals = [...ownMeals, meal];
    ownMessage = saveList(OWN_KEY, ownMeals)
      ? `"${meal.name}" נוסף לרשימת המתכונים.`
      : `"${meal.name}" מוצג, אבל אין מקום לשמור אותו והוא ייעלם אחרי רענון.`;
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

function createButton(className, text, onClick) {
  const button = makeElement('button', className, text);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function createOption(value, text) {
  const option = makeElement('option', '', text);
  option.value = value;
  return option;
}

function createChip(food) {
  const chip = makeElement('li', food.urgent ? 'chip urgent' : 'chip', food.name);
  const urgentButton = createButton('chip-urgent', food.urgent ? '✓ הצל אותי' : 'הצל אותי', () => toggleUrgent(food.name));
  urgentButton.id = `urgent-${food.name}`;
  urgentButton.setAttribute('aria-label', `הצל אותי: ${food.name}`);
  urgentButton.setAttribute('aria-pressed', String(food.urgent));

  const button = createButton('chip-remove', '×', () => removeFood(food.name));
  button.setAttribute('aria-label', `להוציא ${food.name} מהמקרר`);
  chip.append(urgentButton, button);
  return chip;
}

function createQuickFilter(filter) {
  const button = createButton('quick-filter', filter.text, () => toggleQuickFilter(filter.id));
  button.id = `filter-${filter.id}`;
  button.setAttribute('aria-pressed', String(quickFilters.includes(filter.id)));
  return button;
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
  if (!meal.image) return makeElement('div', 'no-image');
  const img = makeElement('img', '');
  img.src = meal.image;
  img.alt = meal.name;
  img.loading = 'lazy';
  return img;
}

// השפה של הטקסט, כדי שקורא מסך יקרא אותו נכון
function mealLanguage(meal) {
  return meal.category === 'Own' ? 'he' : 'en';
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
    const line = makeElement('li', '');
    line.append(mark, ` ${toHebrew(item.name)} ${item.measure ?? ''}`);
    return line;
  }));

  const instructions = makeElement('p', 'instructions', meal.instructions || 'אין הוראות הכנה.');
  instructions.dir = 'auto'; // אנגלית משמאל לימין, עברית מימין לשמאל
  instructions.lang = mealLanguage(meal);
  recipe.append(list, instructions);

  if (isText(meal.video) && meal.video.startsWith('https://')) { // רק קישור רגיל
    const link = makeElement('a', '', 'סרטון הכנה ב-YouTube');
    link.href = meal.video;
    link.target = '_blank';
    link.rel = 'noopener';
    recipe.append(link);
  }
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

function createCard(meal) {
  const card = makeElement('article', 'card');
  const body = makeElement('div', 'card-body');
  const missing = missingNames(meal);
  const total = meal.ingredients.length;
  const have = total - missingItems(meal).length;

  const title = makeElement('h3', '', meal.name);
  title.dir = 'auto';
  title.lang = mealLanguage(meal);

  // בכרטיס מראים עד 5 חסרים. הרשימה המלאה מופיעה כשפותחים את המתכון
  const more = missing.length > 5 ? ` ועוד ${missing.length - 5}` : '';
  const missingText = missing.length === 0
    ? 'יש לכם הכול, אפשר להתחיל לבשל!'
    : `חסר: ${missing.slice(0, 5).join(', ')}${more}`;

  const areaName = AREA_NAMES[meal.area] ?? meal.area;
  const labels = [CATEGORY_NAMES[meal.category] ?? meal.category];
  if (areaName && meal.area !== 'Unknown') labels.push(areaName);

  // הערכות: זמן, ואם מתאים גם תזונה
  const estimates = [timeText(meal)];
  if (isHighProtein(meal)) estimates.push('הרבה חלבון');
  if (isLight(meal)) estimates.push('קל יחסית');
  else if (isLowFat(meal)) estimates.push('מעט שומן');

  const actions = makeElement('div', 'card-actions');
  const isOpen = openMealId === meal.id;
  const openButton = createButton('open', isOpen ? 'לסגור' : 'למתכון', () => {
    openMealId = isOpen ? null : meal.id;
    render();
  });
  openButton.id = `open-${meal.id}`; // ה-id עוזר ל-render להחזיר את הפוקוס
  openButton.setAttribute('aria-expanded', String(isOpen));

  const favButton = createButton('fav', isFavorite(meal.id) ? '★ במועדפים' : '☆ למועדפים', () => toggleFavorite(meal));
  favButton.id = `fav-${meal.id}`;
  favButton.setAttribute('aria-pressed', String(isFavorite(meal.id)));
  actions.append(openButton, favButton);

  const urgent = urgentFoods(meal);
  if (urgent.length > 0) {
    actions.append(createButton('cooked', 'בישלתי!', () => cookMeal(meal)));
  }

  if (meal.category === 'Own') {
    actions.append(createButton('remove', 'מחיקה', () => removeOwnMeal(meal.id)));
  }

  body.append(
    makeElement('p', 'category', labels.join(' · ')),
    title,
    makeElement('p', 'have', `יש לכם ${have} מתוך ${total} מצרכים`),
    makeElement('p', 'missing', missingText),
    makeElement('p', 'estimates', `הערכה: ${estimates.join(' · ')}`),
    actions
  );
  if (urgent.length > 0) {
    title.after(makeElement('p', 'rescues', `מציל: ${urgent.map((food) => food.name).join(', ')}`));
  }
  if (isOpen) body.append(createRecipe(meal));

  const badge = makeElement('div', 'badge', `${matchPercent(meal)}%`);
  badge.setAttribute('aria-hidden', 'true'); // אותו מידע כתוב במילים בגוף הכרטיס
  card.append(createPicture(meal), badge, body);
  return card;
}

// all = לפני הסינון, found = אחרי הסינון, shown = מה שמוצג
function statusText(all, found, shown) {
  if (loading) return 'טוען מתכונים...';
  if (error && !onlyFavorites) return error;
  if (onlyFavorites && favorites.length === 0) return 'עוד אין מועדפים. לחצו על ☆ במתכון שאהבתם.';
  if (found.length === 0 && all.length > 0) return `יש ${all.length} מתכונים, אבל אף אחד מהם לא עובר את הסינון שבחרתם.`;
  if (onlyFavorites) return `מועדפים שמוצגים: ${shown.length}`;
  if (fridge.length === 0) return 'המקרר ריק. הוסיפו מצרך אחד לפחות כדי לקבל מתכונים.';
  if (found.length === 0) return 'לא נמצאו מתכונים עם המצרכים האלה. נסו להוסיף מצרך אחר.';
  if (found.length === 1) return 'נמצא מתכון אחד';
  if (found.length === shown.length) return `נמצאו ${found.length} מתכונים`;
  return `נמצאו ${found.length} מתכונים. מוצגים ${shown.length} שהכי מתאימים למקרר שלכם`;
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
  const focusedArea = focused?.closest('.fridge, main');

  // מה מציגים: כל המתאימים למקרר, אחרי הסינון, ומהם הראשונים (מתכון שלכם מוצג תמיד)
  const all = allMeals();
  const found = all.filter(passesFilters).sort(byMatch);
  const shown = found.filter((meal, i) => onlyFavorites || i < MAX_MEALS || meal.category === 'Own');

  // המקרר
  fridgeList.replaceChildren(...fridge.map(createChip));
  fridgeHelp.hidden = fridge.length === 0;
  document.body.classList.toggle('connected', fridge.length > 0); // המזלג בלוגו מתחבר
  setText(noticeEl, notice);
  foodNames.replaceChildren(...FOODS.map((food) => createOption(food.names[0], '')));

  // הסינון
  quickFiltersEl.replaceChildren(...QUICK_FILTERS.map(createQuickFilter));
  fillSelect(categorySelect, [...all.map((meal) => meal.category), category].filter((value) => value !== 'all'), CATEGORY_NAMES, category);
  fillSelect(areaSelect, [...all.map((meal) => meal.area ?? 'Unknown'), area].filter((value) => value !== 'all'), AREA_NAMES, area);
  clearFiltersButton.hidden = !hasFilters();

  // המועדפים, הסטטוס והסיכום
  favoritesButton.textContent = onlyFavorites ? 'חזרה לכל המתכונים' : `★ מועדפים: ${favorites.length}`;
  setText(statusEl, statusText(all, found, shown));
  statusEl.className = error && !onlyFavorites ? 'error' : '';
  summaryEl.textContent = shown.length > 0 ? `התאמה ממוצעת למקרר: ${averageMatch(shown)}%` : '';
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
  results.replaceChildren(...(loading && !onlyFavorites ? Array.from({ length: 6 }, createSkeleton) : shown.map(createCard)));

  // הכפתורים נבנו מחדש, אז מחזירים את הפוקוס למי שעובד עם המקלדת.
  // אם הכפתור שנלחץ נעלם, הפוקוס עובר לכותרת של אותו אזור
  if (!focusedArea) return;
  const isGone = !focused.isConnected || focused.closest('[hidden]') !== null;
  const next = isGone ? document.getElementById(focused.id) ?? focusedArea.querySelector('h2') : focused;
  const target = next.closest('[hidden]') ? focusedArea.querySelector('h2') : next;
  target.focus({ preventScroll: true });
}

// ---------- אירועים ----------
searchForm.addEventListener('submit', (event) => {
  event.preventDefault(); // בלי זה הדפדפן יטען את הדף מחדש
  addFoods(searchInput.value);
  searchInput.value = '';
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

suggestionButton.addEventListener('click', () => {
  addFoods(suggestionButton.value);
});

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

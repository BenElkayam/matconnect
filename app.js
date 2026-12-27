const API = 'https://www.themealdb.com/api/json/v1/1';
const MAX_MEALS = 12; // כמה מתכונים מציגים
const CHECK_MEALS = 24; // כמה מתכונים בודקים לפני שבוחרים את המתאימים ביותר
const URGENT_POINTS = 100; // מצרך שעומד להתקלקל שווה יותר מכל המצרכים הרגילים יחד
const FRIDGE_KEY = 'matconnect:ingredients';
const FAVORITES_KEY = 'matconnect:favorites';
const OWN_KEY = 'matconnect:own-meals';
const RESCUED_KEY = 'matconnect:rescued';

// כל השמות של מצרכי הבסיס, כמו מלח ושמן
const BASIC_FOODS = FOODS.filter((food) => food.basic);
const BASIC_NAMES = BASIC_FOODS.flatMap(allNames);

// ---------- state: כל מה שמשתנה באפליקציה ----------
let fridge = loadFridge(); // המצרכים שיש בבית: [{ name, api, also, urgent }]
let meals = []; // המתכונים שהגיעו מהשרת
let ownMeals = loadList(OWN_KEY, isMeal); // מתכונים שהמשתמש הוסיף
let favorites = loadList(FAVORITES_KEY, isMeal); // המתכונים המועדפים
let rescued = loadList(RESCUED_KEY, isText); // שמות המצרכים שהצלנו מהפח
let foundCount = 0; // כמה מתכונים נמצאו בסך הכול
let loading = false;
let error = '';
let notice = ''; // הודעה ליד טופס המצרכים
let ownMessage = ''; // הודעה ליד טופס המתכון שלי
let category = 'all';
let onlyFavorites = false;
let openMealId = null; // המתכון שפתוח עכשיו
let searchNumber = 0; // המספר של החיפוש האחרון
const cache = {}; // תשובות שכבר הגיעו מהשרת, כדי לא לבקש אותן שוב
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
const categorySelect = document.querySelector('#category');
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
  return isText(item?.name) && Array.isArray(item.api) && item.api.every(isText);
}

function isMeal(item) {
  return isText(item?.id) && isText(item.name) && isText(item.category)
    && Array.isArray(item.ingredients) && item.ingredients.length > 0
    && item.ingredients.every((food) => isText(food?.name));
}

// המקרר השמור, עם השמות המעודכנים מהמילון. מהשמירה לוקחים רק את השם ואת הסימון "הצל אותי"
function loadFridge() {
  return loadList(FRIDGE_KEY, isFood)
    .map((food) => ({ ...(toFood(food.name) ?? { name: food.name, api: food.api }), urgent: food.urgent === true }))
    .filter((food, i, list) => list.findIndex((item) => item.name === food.name) === i); // בלי כפילויות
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
// מקבלת מילה, ומחזירה מצרך מהמילון. null אם המילה לא מוכרת
function toFood(word) {
  const text = word
    .replace(/[׳’]/g, "'") // גרש עברי הופך לגרש רגיל
    .replace(/[.\u200e\u200f]/g, '') // נקודה וסימני כיוון נסתרים שמגיעים מהעתקה
    .replace(/\s+/g, ' ') // כמה רווחים הופכים לאחד
    .trim()
    .toLowerCase();
  const food = findFood(text);
  if (food) return { name: food.names[0], api: food.api, also: food.also };

  // מילה באנגלית שלא במילון: שולחים אותה ל-API כמו שהיא
  const isEnglish = /^[a-z][a-z -]+$/.test(text);
  return isEnglish ? { name: text, api: [text] } : null;
}

// השם בעברית של מצרך מה-API. אם אין תרגום, נשאר השם באנגלית
function toHebrew(apiName) {
  return findFood(apiName)?.names[0] ?? apiName;
}

// המצרך הראשון במילון שזה אחד השמות שלו, בעברית או באנגלית
function findFood(name) {
  return FOODS.find((food) => hasName(allNames(food), name));
}

function allNames(food) {
  return [...food.names, ...food.api, ...(food.also ?? [])]; // לא לכל מצרך יש also
}

// האם השם מופיע ברשימה, בלי להתחשב באותיות גדולות וקטנות
function hasName(list, name) {
  return list.some((item) => item.toLowerCase() === name.toLowerCase());
}

// "ביצים, בצל" ← ['ביצים', 'בצל']
function splitWords(text) {
  return text.split(/[,;]/).map((word) => word.trim()).filter((word) => word !== '');
}

// ---------- שרת ----------
// כל הפניות לשרת עוברות כאן
async function fetchMeals(path) {
  if (cache[path]) return cache[path];

  // אם אין תשובה אחרי 15 שניות, fetch נכשלת ועוברים ל-catch
  const res = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`השרת החזיר שגיאה ${res.status}`);
  }
  const data = await res.json();
  cache[path] = Array.isArray(data?.meals) ? data.meals.filter(Boolean) : []; // כשאין תוצאות ה-API מחזיר null
  return cache[path];
}

// כל ה-id של המתכונים שיש בהם המצרך, בלי כפילויות
async function fetchMealIds(food) {
  const lists = await Promise.all(
    food.api.map((name) => fetchMeals(`filter.php?i=${encodeURIComponent(name)}`))
  );
  const ids = lists.flat().map((meal) => meal.idMeal);
  return [...new Set(ids)];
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
    instructions: meal.strInstructions,
    video: meal.strYoutube,
    ingredients,
  };
}

async function loadMeals() {
  searchNumber += 1;
  const mySearch = searchNumber; // זוכרים איזה חיפוש אנחנו
  category = 'all';
  error = '';
  loading = fridge.length > 0;
  if (fridge.length === 0) meals = [];
  render(); // אם הטעינה תיכשל, המתכונים הקודמים יחזרו למסך עם הודעת השגיאה
  if (fridge.length === 0) return;

  try {
    // 1. לכל מצרך: באילו מתכונים הוא נמצא
    const idLists = await Promise.all(fridge.map(fetchMealIds));

    // 2. נותנים לכל מתכון נקודות: אחת לכל מצרך שלנו, ויותר למצרך שצריך להציל
    // { 53219: 3, 52807: 11 }
    const points = idLists.reduce((sum, ids, i) => {
      const value = fridge[i].urgent ? URGENT_POINTS : 1;
      ids.forEach((id) => { sum[id] = (sum[id] ?? 0) + value; });
      return sum;
    }, {});

    // 3. מביאים את הפרטים של המתכונים עם הכי הרבה נקודות, ושל אלה שכבר מוצגים ועדיין מתאימים
    const ids = Object.keys(points).sort((a, b) => points[b] - points[a]);
    const shownIds = meals.map((meal) => meal.id).filter((id) => points[id]);
    const checkIds = [...new Set([...shownIds, ...ids.slice(0, CHECK_MEALS)])];
    if (mySearch !== searchNumber) return; // בינתיים התחיל חיפוש חדש, ורק הוא קובע
    const details = await Promise.all(
      checkIds.map((id) => fetchMeals(`lookup.php?i=${id}`))
    );

    if (mySearch !== searchNumber) return;
    // 4. עכשיו ידוע מה חסר בכל מתכון, אז משאירים את המתאימים ביותר
    const checked = details.flat().map(normalizeMeal).filter(isMeal);
    if (ids.length > 0 && checked.length === 0) {
      throw new Error('הנתונים מהשרת הגיעו במבנה לא מוכר');
    }
    meals = checked.sort(byMatch).slice(0, MAX_MEALS);
    foundCount = ids.length;
  } catch (err) {
    if (mySearch !== searchNumber) return;
    error = `לא הצלחנו לטעון מתכונים (${err.message}). בדקו שיש חיבור לאינטרנט ולחצו שוב על "מצאו לי מתכונים".`;
  }
  loading = false;
  render();
}

// ---------- חישובים ----------
function isSameFood(food, name) {
  return hasName([food.name, ...food.api, ...(food.also ?? [])], name);
}

function isAtHome(name) {
  return hasName(BASIC_NAMES, name) || fridge.some((food) => isSameFood(food, name));
}

function missingItems(meal) {
  return meal.ingredients.filter((item) => !isAtHome(item.name));
}

// שמות המצרכים שחסרים, בעברית. Set מוריד כפילויות
function missingNames(meal) {
  return [...new Set(missingItems(meal).map((item) => toHebrew(item.name)))];
}

// המצרכים שצריך להציל והמתכון משתמש בהם
function urgentFoods(meal) {
  return fridge.filter((food) => food.urgent && meal.ingredients.some((item) => isSameFood(food, item.name)));
}

function matchPercent(meal) {
  const have = meal.ingredients.length - missingItems(meal).length;
  return Math.round((have / meal.ingredients.length) * 100);
}

function averageMatch(list) {
  const total = list.reduce((sum, meal) => sum + matchPercent(meal), 0);
  return Math.round(total / list.length);
}

// סדר המתכונים: קודם אלה שמצילים יותר מצרכים, ואז לפי אחוז ההתאמה
function byMatch(a, b) {
  return urgentFoods(b).length - urgentFoods(a).length || matchPercent(b) - matchPercent(a);
}

// המצרך מהמילון שחסר בהכי הרבה מתכונים ברשימה: { name: 'חלב', count: 3 }
function mostMissing(list) {
  const counts = list.flatMap(missingNames).filter(findFood).reduce((sum, name) => {
    return { ...sum, [name]: (sum[name] ?? 0) + 1 };
  }, {});
  const [name] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  return name ? { name, count: counts[name] } : null;
}

// ההמלצה "חסר לכם רק אחד", לפי המתכונים שנטענו בלבד. null אם אין מה להמליץ
function findSuggestion() {
  if (loading || onlyFavorites || category !== 'all') return null;
  const oneMissing = mostMissing(meals.filter((meal) => missingNames(meal).length === 1));
  if (oneMissing) {
    const target = oneMissing.count === 1 ? 'למתכון אחד' : `ל-${oneMissing.count} מתכונים`;
    return { name: oneMissing.name, title: 'חסר לכם רק אחד', text: `עם ${oneMissing.name} יהיה לכם הכול ${target} מהרשימה.` };
  }
  const common = mostMissing(meals);
  if (!common || common.count === 1) return null;
  return { name: common.name, title: `הכי כדאי להוסיף: ${common.name}`, text: `זה מה שחסר ב-${common.count} מתוך ${meals.length} המתכונים מהרשת שמוצגים כאן.` };
}

// כל המתכונים שאפשר להציג, לפני הסינון
function allMeals() {
  return onlyFavorites ? favorites : [...ownMeals, ...meals];
}

// אחרי הסינון, לפי הסדר של byMatch
function visibleMeals() {
  return allMeals()
    .filter((meal) => category === 'all' || meal.category === category)
    .sort(byMatch);
}

// ---------- פעולות של המשתמש ----------
function addFoods(text) {
  const words = splitWords(text);
  const unknown = words.filter((word) => toFood(word) === null);
  const foods = words.map(toFood).filter((food) => food !== null);

  // מוסיפים כל מצרך רק אם הוא עוד לא במקרר
  fridge = foods.reduce((list, food) => {
    return list.some((item) => item.name === food.name) ? list : [...list, food];
  }, fridge);

  notice = unknown.length > 0 ? `לא מכירים: ${unknown.join(', ')}. כתבו כל מצרך בנפרד, עם פסיק ובלי כמויות, או נסו באנגלית.` : '';
  onlyFavorites = false; // חיפוש חדש מציג את כל המתכונים
  saveList(FRIDGE_KEY, fridge);
  loadMeals();
}

function removeFood(name) {
  fridge = fridge.filter((food) => food.name !== name);
  notice = '';
  saveList(FRIDGE_KEY, fridge);
  loadMeals();
}

// "הצל אותי": מסמנים שהמצרך עומד להתקלקל, או מבטלים את הסימון
function toggleUrgent(name) {
  fridge = fridge.map((food) => (food.name === name ? { ...food, urgent: !food.urgent } : food));
  notice = '';
  saveList(FRIDGE_KEY, fridge);
  loadMeals();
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
      instructions: ownInstructions.value.trim(),
      video: '',
      ingredients: words.map((word) => ({ name: toFood(word)?.name ?? word, measure: '' })),
    };
    ownMeals = [...ownMeals, meal];
    ownMessage = saveList(OWN_KEY, ownMeals)
      ? `"${meal.name}" נוסף לרשימת המתכונים.`
      : `"${meal.name}" מוצג, אבל אין מקום לשמור אותו והוא ייעלם אחרי רענון.`;
    category = 'all';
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
  urgentButton.setAttribute('aria-pressed', String(food.urgent === true));

  const button = createButton('chip-remove', '×', () => removeFood(food.name));
  button.setAttribute('aria-label', `להוציא ${food.name} מהמקרר`);
  chip.append(urgentButton, button);
  return chip;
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
    makeElement('p', 'category', CATEGORY_NAMES[meal.category] ?? meal.category),
    title,
    makeElement('p', 'have', `יש לכם ${have} מתוך ${total} מצרכים`),
    makeElement('p', 'missing', missingText),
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

function statusText(list) {
  if (loading) return 'טוען מתכונים...';
  if (error) return error;
  if (onlyFavorites && favorites.length === 0) return 'עוד אין מועדפים. לחצו על ☆ במתכון שאהבתם.';
  if (onlyFavorites) return `מועדפים שמוצגים: ${list.length}`;
  if (fridge.length === 0) return 'המקרר ריק. הוסיפו מצרך אחד לפחות כדי לקבל מתכונים.';
  if (meals.length === 0) return 'לא נמצאו מתכונים עם המצרכים האלה. נסו להוסיף מצרך אחר.';
  if (foundCount === 1) return 'נמצא ברשת מתכון אחד שמתאים למקרר שלכם';
  return `נמצאו ברשת ${foundCount} מתכונים. מוצגים ${list.length} שמתאימים למקרר שלכם`;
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

  // סוגי המנות שיש להם מתכון. אם הסוג שנבחר נעלם, חוזרים ל"הכול"
  const categories = [...new Set(allMeals().map((meal) => meal.category))];
  if (!categories.includes(category)) category = 'all';
  const showSkeletons = loading && !onlyFavorites;
  const list = showSkeletons ? [] : visibleMeals();

  // המקרר
  fridgeList.replaceChildren(...fridge.map(createChip));
  fridgeHelp.hidden = fridge.length === 0;
  document.body.classList.toggle('connected', fridge.length > 0); // המזלג בלוגו מתחבר
  setText(noticeEl, notice);
  foodNames.replaceChildren(...FOODS.map((food) => createOption(food.names[0], '')));

  // הסינון
  categorySelect.replaceChildren(
    createOption('all', 'הכול'),
    ...categories.map((name) => createOption(name, CATEGORY_NAMES[name] ?? name))
  );
  categorySelect.value = category;

  // המועדפים, הסטטוס והסיכום
  favoritesButton.textContent = onlyFavorites ? 'חזרה לכל המתכונים' : `★ מועדפים: ${favorites.length}`;
  setText(statusEl, statusText(list));
  statusEl.className = error ? 'error' : '';
  summaryEl.textContent = list.length > 0 ? `התאמה ממוצעת למקרר: ${averageMatch(list)}%` : '';
  setText(rescuedEl, rescuedText());
  setText(ownMessageEl, ownMessage);

  // חסר לכם רק אחד
  const suggestion = findSuggestion();
  suggestionEl.hidden = suggestion === null;
  suggestionTitle.textContent = suggestion?.title ?? '';
  suggestionText.textContent = suggestion?.text ?? '';
  suggestionButton.textContent = suggestion ? `יש לי ${suggestion.name}` : '';

  // הכרטיסים. בזמן טעינה מראים שישה כרטיסים אפורים במקומם
  results.replaceChildren(...(showSkeletons ? Array.from({ length: 6 }, createSkeleton) : list.map(createCard)));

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
  loadMeals();
});

categorySelect.addEventListener('change', () => {
  category = categorySelect.value;
  render();
});

suggestionButton.addEventListener('click', () => {
  addFoods(findSuggestion().name);
});

favoritesButton.addEventListener('click', () => {
  onlyFavorites = !onlyFavorites;
  category = 'all';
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
  loadMeals();
});

// טקסט שלא משתנה, ולכן נכתב פעם אחת ולא ב-render
document.querySelector('#basics').textContent = BASIC_FOODS.map((food) => food.names[0]).join(', ');
loadMeals();

const API = 'https://www.themealdb.com/api/json/v1/1';
const MAX_MEALS = 12;
const FRIDGE_KEY = 'matconnect:ingredients';
const FAVORITES_KEY = 'matconnect:favorites';
const OWN_KEY = 'matconnect:own-meals';

// ---------- state: כל מה שמשתנה באפליקציה ----------
let fridge = loadFridge(); // המצרכים שיש בבית: [{ name, api }]
let meals = []; // המתכונים שהגיעו מהשרת
let ownMeals = loadList(OWN_KEY, isMeal); // מתכונים שהמשתמש הוסיף
let favorites = loadList(FAVORITES_KEY, isMeal); // המתכונים המועדפים
let foundCount = 0; // כמה מתכונים נמצאו בסך הכול
let loading = false;
let error = '';
let notice = ''; // הודעה ליד טופס המצרכים
let ownMessage = ''; // הודעה ליד טופס המתכון שלי
let category = 'all';
let onlyFavorites = false;
let openMealId = null; // המתכון שפתוח עכשיו
let searchNumber = 0; // המספר של החיפוש האחרון
let savingOwnMeal = false; // כדי שלחיצה כפולה לא תשמור פעמיים

// ---------- האלמנטים בדף ----------
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const foodNames = document.querySelector('#food-names');
const noticeEl = document.querySelector('#notice');
const fridgeList = document.querySelector('#fridge-list');
const clearButton = document.querySelector('#clear-button');
const favoritesButton = document.querySelector('#favorites-button');
const categorySelect = document.querySelector('#category');
const statusEl = document.querySelector('#status');
const summaryEl = document.querySelector('#summary');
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

// המקרר השמור, עם השמות המעודכנים מהמילון
function loadFridge() {
  return loadList(FRIDGE_KEY, isFood).map((food) => toFood(food.name) ?? food);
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
  const food = FOODS.find((item) => item.names.includes(text) || hasName(item.api, text));
  if (food) return { name: food.names[0], api: food.api };

  // מילה באנגלית שלא במילון: שולחים אותה ל-API כמו שהיא
  const isEnglish = /^[a-z][a-z -]+$/.test(text);
  return isEnglish ? { name: text, api: [text] } : null;
}

// השם בעברית של מצרך מה-API. אם אין תרגום, נשאר השם באנגלית
function toHebrew(apiName) {
  const food = FOODS.find((item) => hasName(item.api, apiName));
  return food ? food.names[0] : apiName;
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
  // אם אין תשובה אחרי 15 שניות, fetch נכשלת ועוברים ל-catch
  const res = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`השרת החזיר שגיאה ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data?.meals) ? data.meals.filter(Boolean) : []; // כשאין תוצאות ה-API מחזיר null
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
  meals = [];
  foundCount = 0;
  category = 'all';
  error = '';
  loading = fridge.length > 0;
  render();
  if (fridge.length === 0) return;

  try {
    // 1. לכל מצרך: באילו מתכונים הוא נמצא
    const idLists = await Promise.all(fridge.map(fetchMealIds));

    // 2. סופרים בכמה רשימות כל מתכון הופיע: { 53219: 3, 52807: 1 }
    const counts = idLists.flat().reduce((sum, id) => {
      return { ...sum, [id]: (sum[id] ?? 0) + 1 };
    }, {});

    // 3. בוחרים את המתכונים עם הכי הרבה מצרכים שלנו, ומביאים את הפרטים שלהם
    const ids = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    if (mySearch !== searchNumber) return; // בינתיים התחיל חיפוש חדש, ורק הוא קובע
    const details = await Promise.all(
      ids.slice(0, MAX_MEALS).map((id) => fetchMeals(`lookup.php?i=${id}`))
    );

    if (mySearch !== searchNumber) return;
    meals = details.flat().map(normalizeMeal).filter(isMeal);
    foundCount = ids.length;
    if (ids.length > 0 && meals.length === 0) {
      throw new Error('הנתונים מהשרת הגיעו במבנה לא מוכר');
    }
  } catch (err) {
    if (mySearch !== searchNumber) return;
    error = `לא הצלחנו לטעון מתכונים (${err.message}). בדקו שיש חיבור לאינטרנט ולחצו שוב על "מצאו לי מתכונים".`;
  }
  loading = false;
  render();
}

// ---------- חישובים ----------
function isAtHome(name) {
  return hasName(BASICS, name) || fridge.some((food) => food.name === name || hasName(food.api, name));
}

function missingItems(meal) {
  return meal.ingredients.filter((item) => !isAtHome(item.name));
}

function matchPercent(meal) {
  const have = meal.ingredients.length - missingItems(meal).length;
  return Math.round((have / meal.ingredients.length) * 100);
}

function averageMatch(list) {
  const total = list.reduce((sum, meal) => sum + matchPercent(meal), 0);
  return Math.round(total / list.length);
}

// כל המתכונים שאפשר להציג, לפני הסינון
function allMeals() {
  return onlyFavorites ? favorites : [...ownMeals, ...meals];
}

// אחרי הסינון, מההתאמה הגבוהה לנמוכה
function visibleMeals() {
  return allMeals()
    .filter((meal) => category === 'all' || meal.category === category)
    .sort((a, b) => matchPercent(b) - matchPercent(a));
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
  const chip = makeElement('li', 'chip', food.name);
  const button = createButton('chip-remove', '×', () => removeFood(food.name));
  button.setAttribute('aria-label', `להוציא ${food.name} מהמקרר`);
  chip.append(button);
  return chip;
}

function createPicture(meal) {
  if (!meal.image) return makeElement('div', 'no-image', '🍽️');
  const img = makeElement('img', '');
  img.src = meal.image;
  img.alt = meal.name;
  img.loading = 'lazy';
  return img;
}

// החלק שנפתח בלחיצה על "למתכון": כמויות, הוראות הכנה וסרטון
function createRecipe(meal) {
  const recipe = makeElement('div', 'recipe');
  const list = makeElement('ul', '');
  list.append(...meal.ingredients.map((item) => {
    const mark = isAtHome(item.name) ? '✓' : '✗';
    return makeElement('li', '', `${mark} ${toHebrew(item.name)} ${item.measure ?? ''}`);
  }));

  const instructions = makeElement('p', 'instructions', meal.instructions || 'אין הוראות הכנה.');
  instructions.dir = 'auto'; // אנגלית משמאל לימין, עברית מימין לשמאל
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

function createCard(meal) {
  const card = makeElement('article', 'card');
  const body = makeElement('div', 'card-body');
  const missing = missingItems(meal);
  const total = meal.ingredients.length;

  const title = makeElement('h3', '', meal.name);
  title.dir = 'auto';

  const bar = makeElement('progress', '');
  bar.max = 100;
  bar.value = matchPercent(meal);
  bar.setAttribute('aria-label', 'כמה מהמצרכים יש בבית');

  const missingText = missing.length === 0
    ? 'יש לכם הכול, אפשר להתחיל לבשל!'
    : `חסר: ${[...new Set(missing.map((item) => toHebrew(item.name)))].join(', ')}`; // Set מוריד כפילויות

  const actions = makeElement('div', 'card-actions');
  const isOpen = openMealId === meal.id;
  const openButton = createButton('open', isOpen ? 'לסגור' : 'למתכון', () => {
    openMealId = isOpen ? null : meal.id;
    render();
  });
  openButton.id = `open-${meal.id}`; // ה-id עוזר ל-render להחזיר את הפוקוס
  openButton.setAttribute('aria-expanded', String(isOpen));

  const favButton = createButton('fav', isFavorite(meal.id) ? '⭐ במועדפים' : '☆ למועדפים', () => toggleFavorite(meal));
  favButton.id = `fav-${meal.id}`;
  favButton.setAttribute('aria-pressed', String(isFavorite(meal.id)));
  actions.append(openButton, favButton);

  if (meal.category === 'Own') {
    actions.append(createButton('remove', 'מחיקה', () => removeOwnMeal(meal.id)));
  }

  body.append(
    makeElement('p', 'category', CATEGORY_NAMES[meal.category] ?? meal.category),
    title,
    bar,
    makeElement('p', 'have', `יש לכם ${total - missing.length} מתוך ${total} מצרכים`),
    makeElement('p', 'missing', missingText),
    actions
  );
  if (isOpen) body.append(createRecipe(meal));

  card.append(createPicture(meal), body);
  return card;
}

function statusText(list) {
  if (loading) return 'טוען מתכונים...';
  if (error) return error;
  if (onlyFavorites && favorites.length === 0) return 'עוד אין מועדפים. לחצו על ☆ במתכון שאהבתם.';
  if (onlyFavorites) return `מועדפים שמוצגים: ${list.length}`;
  if (fridge.length === 0) return 'המקרר ריק. הוסיפו מצרך אחד לפחות כדי לקבל מתכונים.';
  if (meals.length === 0) return 'לא נמצאו מתכונים עם המצרכים האלה. נסו להוסיף מצרך אחר.';
  return `נמצאו ${foundCount} מתכונים. מוצגים ${list.length}, עם הכי הרבה מצרכים מהמקרר`;
}

// הפונקציה היחידה שמציגה מידע בדף. קוראים לה אחרי כל שינוי ב-state
function render() {
  const focusedId = document.activeElement?.id; // איפה המשתמש עומד עכשיו

  // סוגי המנות שיש להם מתכון. אם הסוג שנבחר נעלם, חוזרים ל"הכול"
  const categories = [...new Set(allMeals().map((meal) => meal.category))];
  if (!categories.includes(category)) category = 'all';
  const list = visibleMeals();

  // המקרר
  fridgeList.replaceChildren(...fridge.map(createChip));
  clearButton.hidden = fridge.length === 0;
  noticeEl.textContent = notice;
  foodNames.replaceChildren(...FOODS.map((food) => createOption(food.names[0], '')));

  // הסינון
  categorySelect.replaceChildren(
    createOption('all', 'הכול'),
    ...categories.map((name) => createOption(name, CATEGORY_NAMES[name] ?? name))
  );
  categorySelect.value = category;

  // המועדפים, הסטטוס והסיכום
  favoritesButton.textContent = onlyFavorites ? 'חזרה לכל המתכונים' : `⭐ מועדפים: ${favorites.length}`;
  favoritesButton.setAttribute('aria-pressed', String(onlyFavorites));
  statusEl.textContent = statusText(list);
  statusEl.className = error ? 'error' : '';
  summaryEl.textContent = list.length > 0 ? `התאמה ממוצעת למקרר: ${averageMatch(list)}%` : '';
  ownMessageEl.textContent = ownMessage;

  // הכרטיסים
  results.replaceChildren(...list.map(createCard));

  // הכפתורים נבנו מחדש, אז מחזירים את הפוקוס למי שעובד עם המקלדת
  if (focusedId) document.getElementById(focusedId)?.focus();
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
  loadMeals();
});

loadMeals();

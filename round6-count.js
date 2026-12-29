(async () => { try {
  const server = (await Promise.all(LETTERS.map(fetchTwice))).flat().map(normalizeMeal).filter(isMeal);
  const merge = (he, min) => { const all = [...he.map(normalizeWebRecipe), ...server].filter((m) => neededNames(m).length >= min); const d = all.map((m) => dishKey(m.english ?? m.name)); return all.filter((m, i) => d.indexOf(d[i]) === i); };
  const a = merge(OLD, 0), b = merge([...ISRAELI_RECIPES, ...WEB_RECIPES], MIN_FOODS);
  const sum = (l) => ({ total: l.length, ...Object.fromEntries(TYPES.map((t) => [t.id, l.filter(t.test).length])), none: l.filter((m) => !TYPES.some((t) => t.test(m))).length, easy: l.filter((m) => findLevel(m).id === 'easy').length, medium: l.filter((m) => findLevel(m).id === 'medium').length, hard: l.filter((m) => findLevel(m).id === 'hard').length, israeli: l.filter((m) => m.area === 'Israeli').length });
  const show = (extra) => { const out = document.createElement('p'); out.dir = 'ltr'; out.textContent = JSON.stringify({ server: server.length, apiFew: server.filter((m) => neededNames(m).length < 3).length, before: sum(a), after: sum(b), gone: a.filter((m) => !names.has(m.id)).length, came: b.filter((m) => !a.some((x) => x.id === m.id)).length, untyped: b.filter((m) => !TYPES.some((t) => t.test(m))).map((m) => m.name + ' ' + m.category), ...extra }); document.body.replaceChildren(out); };
  const names = new Set(b.map((m) => m.id)); show({ step: 'COUNTED' });
  const news = b.filter((m) => !OLD.some((o) => o.id === m.id) && PHOTOS[m.id]); const bad = [];
  const load = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); setTimeout(() => ok(false), 8000); i.src = u; });
  await Promise.all([0, 1, 2, 3].map(async (k) => { for (const m of news.filter((x, i) => i % 4 === k)) { let ok = false; for (let t = 0; t < 3 && !ok; t += 1) { ok = await load(m.image); if (!ok) await new Promise((r) => setTimeout(r, 1000)); } if (!ok) bad.push(m.id); } }));
  show({ newPhotos: news.length, bad, step: 'PHOTOSDONE' });
} catch (e) { document.body.textContent = 'COUNTED error ' + e.stack; } })();

const $ = s => document.querySelector(s);
let type = 'flight', token = localStorage.getItem('token');
async function api(path, method = 'GET', data) {
  const r = await fetch('/api/' + path, { method, headers: token ? {Authorization:'Bearer ' + token} : {}, body: data && JSON.stringify(data) });
  const json = await r.json();
  if (!r.ok) { $('#msg').textContent = json.error; throw new Error(json.error); }
  return json;
}
const cities = {'Стамбул':['Hagia Sophia','Sultan Ahmed Mosque'],'Дубай':['Burj Khalifa','Palm Jumeirah'],'Сочи':['Sochi','Rosa Khutor Alpine Resort'],'Париж':['Eiffel Tower','Louvre'],'Рим':['Colosseum','Trevi Fountain'],'Барселона':['Sagrada Família','Park Güell'],'Бали':['Tanah Lot','Ubud'],'Токио':['Mount Fuji','Sensō-ji'],'Пхукет':['Phi Phi Islands','Phuket Province'],'Казань':['Kazan Kremlin','Qolşärif Mosque'],'Тбилиси':['Tbilisi','Narikala'],'Ереван':['Yerevan','Mount Ararat']};
const cache = {};
const get = (host, q) => cache[host + q] ||= fetch(`https://${host}/w/api.php?action=query&format=json&formatversion=2&origin=*&${q}`).then(r => r.json()).then(d => d.query?.pages || []).catch(() => []);
const landmark = t => get('en.wikipedia.org', 'prop=pageimages&piprop=thumbnail&pithumbsize=1280&redirects=1&titles=' + encodeURIComponent(t)).then(p => p[0]?.thumbnail?.source);
const home = (o) => get('commons.wikimedia.org', 'generator=search&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url&iiurlwidth=800&gsrsearch=' + encodeURIComponent((o.partner === 'booking' ? 'hotel room bed interior' : 'apartment living room interior') + ' filetype:bitmap')).then(p => p[o.id % (p.length || 1)]?.imageinfo?.[0].thumburl);
const paint = (el, url) => url.then(u => u && (el.style.backgroundImage = `url("${u}")`));
function cards(box, list, saved) {
  box.textContent = list.length ? '' : saved ? 'Пока пусто. Добавьте вариант из поиска.' : 'Ничего не найдено. Попробуйте другой город.';
  for (const o of list) {
    const el = document.createElement('article'); el.className = 'card';
    el.innerHTML = `<div class="photo"></div><div class="info"><b>${o.city}</b><span class="price">${o.price.toLocaleString('ru')} ₽</span><p>${o.title}</p><button>${saved ? 'Убрать' : 'В избранное'}</button><a class="go" href="#offer/${o.id}">Подробнее</a></div>`;
    paint(el.querySelector('.photo'), photo(o));
    el.querySelector('button').onclick = async () => {
      if (!token) return location.hash = 'auth';
      await api('favorites/' + o.id, saved ? 'DELETE' : 'POST');
      saved ? route() : $('#msg').textContent = 'Добавлено в избранное';
    };
    box.append(el);
  }
}
async function search() {
  const q = new URLSearchParams(new FormData($('#find'))); q.set('type', type);
  cards($('#results'), await api('search?' + q));
}
async function route() {
  const [page, id] = (location.hash.slice(1) || 'search').split('/');
  if (page === 'favorites' && !token) return location.hash = 'auth';
  document.querySelectorAll('section').forEach(s => s.classList.toggle('show', s.id === page));
  $('#msg').textContent = ''; $('#account').textContent = token ? 'Выйти' : 'Войти';
  window.scrollTo(0, 0);
  if (page === 'offer') return detail(id);
  if (page === 'favorites') cards($('#saved'), await api('favorites'), true);
}
$('#find').onsubmit = e => { e.preventDefault(); search(); };
document.querySelectorAll('[data-type]').forEach(b => b.onclick = () => {
  type = b.dataset.type;
  document.querySelectorAll('[data-type]').forEach(x => x.classList.toggle('on', x === b));
  search();
});
let mode = 'login';
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
  mode = b.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
  const reg = mode === 'register';
  $('[name=name]').hidden = !reg;
  $('#title').textContent = reg ? 'Начнём путешествие' : 'С возвращением';
  $('#enter').textContent = reg ? 'Создать аккаунт' : 'Войти';
});
$('#eye').onchange = e => $('[name=password]').type = e.target.checked ? 'text' : 'password';
$('#login').onsubmit = async e => {
  e.preventDefault();
  const r = await api('auth/' + mode, 'POST', Object.fromEntries(new FormData(e.target)));
  localStorage.setItem('token', token = r.token); location.hash = 'search';
};
$('#account').onclick = async e => {
  if (!token) return;
  e.preventDefault(); await api('auth/logout', 'POST').catch(() => {});
  token = null; localStorage.removeItem('token'); location.hash = 'search'; route();
};
const photo = o => o.type === 'stay' ? home(o) : landmark(cities[o.city][o.type === 'tour' ? 1 : 0]);
const origins = {'Москва':['MOW',55.75,37.62],'Санкт-Петербург':['LED',59.94,30.31],'Казань':['KZN',55.8,49.11],'Екатеринбург':['SVX',56.84,60.6],'Новосибирск':['OVB',55.03,82.92],'Нижний Новгород':['GOJ',56.33,44],'Самара':['KUF',53.2,50.15],'Ростов-на-Дону':['ROV',47.23,39.72],'Краснодар':['KRR',45.04,38.98],'Уфа':['UFA',54.74,55.97],'Красноярск':['KJA',56.01,92.87],'Владивосток':['VVO',43.12,131.89],'Сочи':['AER',43.59,39.72]};
const schengen = 'Нужна шенгенская виза: биометрический загранпаспорт, анкета, фото, страховка от 30 000 €, брони билетов и жилья. Подавайте заранее: ожидание может занять несколько недель. На границе снимают биометрию (EES).';
// [широта, долгота, документы, пересадка]
const info = {
'Стамбул':[41.01,28.98,'Виза не нужна до 60 дней. Загранпаспорт, действующий ещё не менее 120–150 дней после въезда.'],
'Дубай':[25.2,55.27,'Виза не нужна до 90 дней за 180. Загранпаспорт на 6 месяцев и более, желательна страховка.'],
'Сочи':[43.59,39.72,'Достаточно паспорта РФ.'],'Казань':[55.8,49.11,'Достаточно паспорта РФ.'],
'Париж':[48.86,2.35,schengen,'Стамбул'],'Рим':[41.9,12.5,schengen,'Стамбул'],'Барселона':[41.39,2.17,schengen,'Стамбул'],
'Бали':[-8.65,115.22,'Загранпаспорт на 6 месяцев и более, обратный билет. Виза по прибытии (около 35 $, 30 дней): проверьте действующие правила.'],
'Токио':[35.68,139.69,'Нужна японская виза, оформляется заранее через визовый центр.','Пекин'],
'Пхукет':[7.89,98.4,'Без визы до 30 дней. Загранпаспорт на 6 месяцев и более, обратный билет, онлайн-карта прибытия TDAC.'],
'Тбилиси':[41.72,44.79,'Без визы до года. Загранпаспорт и медицинская страховка.'],
'Ереван':[40.18,44.51,'Без визы. При прилёте самолётом подойдёт паспорт РФ или загранпаспорт.']};
const hubs = {'Стамбул':[41.01,28.98],'Пекин':[39.9,116.4]};
const km = (a, b) => { const r = x => x * Math.PI / 180; const h = Math.sin(r(b[0]-a[0])/2)**2 + Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2; return 12742 * Math.asin(Math.sqrt(h)); };
let map;
async function detail(id) {
  const o = await api('offer/' + id), [lat, lon, docs, hub] = info[o.city];
  $('#oname').textContent = o.city; $('#osub').textContent = `${o.title}, ${o.price.toLocaleString('ru')} ₽`;
  $('#cover').style.backgroundImage = ''; paint($('#cover'), photo(o));
  const about = {flight:`Перелёт в город ${o.city}. Проверьте багаж, время стыковки и аэропорт прилёта.`, stay:`Жильё в городе ${o.city}. Уточните адрес, время заселения, депозит и условия отмены.`, tour:`${o.title}: направление ${o.city}. Уточните, входят ли перелёт, отель, трансфер и страховка.`}[o.type];
  $('#detail').innerHTML = `<div class="block"><h2>Описание</h2><p>${about}</p></div><div class="block"><h2>Документы для граждан РФ</h2><p>${docs}</p><p class="note">По данным на декабрь 2026. Перед покупкой проверьте на сайте МИД или консульства.</p></div>
  <div class="block"><h2>Как добраться</h2><form id="way"><input name="from" list="ru" placeholder="Ваш город" required><datalist id="ru">${Object.keys(origins).map(c => `<option value="${c}">`).join('')}</datalist><input name="date" type="date" min="${new Date().toISOString().slice(0,10)}"><button>Показать путь</button></form><p id="path">Выберите город из списка и дату поездки.</p><div id="map"></div></div>
  <a class="go" id="buy" target="_blank" href="/go/${o.id}">Смотреть у партнёра</a>`;
  map?.remove(); map = null;
  if (window.L) { map = L.map('map').setView([lat, lon], 4); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© OpenStreetMap'}).addTo(map); L.circleMarker([lat, lon]).addTo(map).bindTooltip(o.city, {permanent:true}); }
  $('#way').onsubmit = e => {
    e.preventDefault();
    const { from, date } = Object.fromEntries(new FormData(e.target)), start = origins[from.trim()];
    if (!start) return $('#path').textContent = 'Такого города пока нет в списке. Выберите ближайший крупный.';
    $('#buy').href = `/go/${o.id}?from=${start[0]}&date=${date}`;
    if (from.trim() === o.city) return $('#path').textContent = 'Вы уже в этом городе.';
    const points = [[start[1], start[2]], ...(hub ? [hubs[hub]] : []), [lat, lon]];
    const dist = points.slice(1).reduce((sum, p, i) => sum + km(points[i], p), 0);
    $('#path').textContent = `${from} → ${hub ? hub + ' (пересадка) → ' : ''}${o.city}: около ${Math.round(dist/100)*100} км, в полёте примерно ${Math.round(dist/750 + (hub ? 1 : .5))} ч${hub ? ' без учёта ожидания' : ''}. Маршрут ориентировочный.`;
    if (map) { map.eachLayer(l => l instanceof L.Polyline && !(l instanceof L.CircleMarker) && l.remove()); const line = L.polyline(points, {color:'#FF5C39', dashArray:'8 8', weight:3}).addTo(map); map.fitBounds(line.getBounds(), {padding:[30,30]}); }
  };
}
$('#splash').onclick = e => e.currentTarget.remove();
onhashchange = route; route(); search();

$('[name=sort]').onchange = search;
paint($('.hero'), landmark('Santorini'));

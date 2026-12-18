import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { db } from './db.js';

const sha = s => createHash('sha256').update(s).digest('hex');
const hash = (p, salt = randomBytes(16).toString('hex')) => salt + ':' + scryptSync(p, salt, 64).toString('hex');
const check = (p, stored) => timingSafeEqual(Buffer.from(hash(p, stored.split(':')[0])), Buffer.from(stored));
const send = (res, code, data) => { res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(data)); };
const pub = u => ({ id:u.id, name:u.name, email:u.email, role:u.role });

function session(res, code, user) {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), user.id, Date.now() + 7*864e5);
  send(res, code, { token, user: pub(user) });
}
async function body(req) {
  let s = '';
  for await (const c of req) { s += c; if (s.length > 1e4) throw new Error('big'); }
  return JSON.parse(s || '{}');
}
const iata = {'Стамбул':'IST','Дубай':'DXB','Сочи':'AER','Париж':'PAR','Рим':'ROM','Барселона':'BCN','Бали':'DPS','Токио':'TYO','Пхукет':'HKT','Казань':'KZN','Тбилиси':'TBS','Ереван':'EVN'};
function partnerUrl(o, q) {
  const city = encodeURIComponent(o.city);
  const date = /^\d{4}-\d\d-\d\d$/.test(q.get('date')) && !isNaN(Date.parse(q.get('date'))) ? q.get('date') : '';
  const from = /^[A-Z]{3}$/.test(q.get('from')) ? q.get('from') : 'MOW';
  if (o.partner === 'aviasales') return date ? `https://www.aviasales.ru/search/${from}${date.slice(8)}${date.slice(5,7)}${iata[o.city]}1` : `https://www.aviasales.ru/?origin_iata=${from}&destination_iata=${iata[o.city]}`;
  if (o.partner === 'booking') {
    const out = date && new Date(Date.parse(date) + 7*864e5).toISOString().slice(0,10);
    return `https://www.booking.com/searchresults.html?ss=${city}` + (date ? `&checkin=${date}&checkout=${out}` : '');
  }
  if (o.partner === 'avito') return `https://www.avito.ru/all/kvartiry/sdam/posutochno?q=${city}`;
  return 'https://level.travel/';
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method;
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const user = db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?').get(sha(token), Date.now());

    if (m === 'POST' && (p === '/api/auth/register' || p === '/api/auth/login')) {
      const b = await body(req);
      const email = String(b.email || '').trim().toLowerCase(), pass = String(b.password || '');
      const found = db.prepare('SELECT * FROM users WHERE email=?').get(email);
      if (p.endsWith('login'))
        return found && check(pass, found.pass_hash) ? session(res, 200, found) : send(res, 401, {error:'Неверная почта или пароль'});
      const name = String(b.name || '').trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email) || pass.length < 8) return send(res, 400, {error:'Укажите имя, почту и пароль от 8 символов'});
      if (found) return send(res, 409, {error:'Эта почта уже зарегистрирована'});
      db.prepare('INSERT INTO users(email,name,pass_hash) VALUES(?,?,?)').run(email, name, hash(pass));
      return session(res, 201, db.prepare('SELECT * FROM users WHERE email=?').get(email));
    }
    if (p === '/api/search') {
      const dir = url.searchParams.get('sort') === 'desc' ? 'DESC' : 'ASC';
      const city = (url.searchParams.get('city') || '').trim();
      const rows = db.prepare(`SELECT * FROM offers WHERE type=? ORDER BY price ${dir}`).all(url.searchParams.get('type') || 'flight');
      return send(res, 200, rows.filter(o => o.city.toLowerCase().startsWith(city.toLowerCase())));
    }
    if (p.startsWith('/api/offer/')) {
      const o = db.prepare('SELECT * FROM offers WHERE id=?').get(Number(p.slice(11)));
      return o ? send(res, 200, o) : send(res, 404, {error:'Не найдено'});
    }
    if (p.startsWith('/go/')) {
      const o = db.prepare('SELECT * FROM offers WHERE id=?').get(Number(p.slice(4)));
      if (!o) return send(res, 404, {error:'Не найдено'});
      db.prepare('INSERT INTO clicks(offer_id) VALUES(?)').run(o.id);
      res.writeHead(302, { Location: partnerUrl(o, url.searchParams) }); return res.end();
    }
    if (p.startsWith('/api/')) {
      if (!user) return send(res, 401, {error:'Войдите в аккаунт'});
      if (p === '/api/auth/me') return send(res, 200, pub(user));
      if (p === '/api/auth/logout' && m === 'POST') { db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token)); return send(res, 200, {}); }
      if (p === '/api/favorites') return send(res, 200, db.prepare('SELECT o.* FROM offers o JOIN favorites f ON f.offer_id=o.id WHERE f.user_id=?').all(user.id));
      const fav = p.match(/^\/api\/favorites\/(\d+)$/);
      if (fav && (m === 'POST' || m === 'DELETE')) {
        if (!db.prepare('SELECT 1 FROM offers WHERE id=?').get(Number(fav[1]))) return send(res, 404, {error:'Не найдено'});
        const sql = m === 'POST' ? 'INSERT OR IGNORE INTO favorites VALUES(?,?)' : 'DELETE FROM favorites WHERE user_id=? AND offer_id=?';
        db.prepare(sql).run(user.id, Number(fav[1])); return send(res, 200, {});
      }
      if (p === '/api/admin/stats') {
        if (user.role !== 'admin') return send(res, 403, {error:'Нет доступа'});
        return send(res, 200, db.prepare('SELECT o.title,o.city,COUNT(*) clicks FROM clicks c JOIN offers o ON o.id=c.offer_id GROUP BY o.id ORDER BY clicks DESC').all());
      }
      return send(res, 404, {error:'Не найдено'});
    }
    if (/^\/img\/[a-z]+\.jpg$/.test(p)) {
      const img = await readFile(new URL('./public' + p, import.meta.url)).catch(() => null);
      res.writeHead(img ? 200 : 404, {'Content-Type':'image/jpeg'}); return res.end(img);
    }
    const files = {'/':['index.html','text/html'], '/style.css':['style.css','text/css'], '/app.js':['app.js','text/javascript']};
    if (!files[p]) return send(res, 404, {error:'Не найдено'});
    res.writeHead(200, {'Content-Type': files[p][1] + '; charset=utf-8'});
    res.end(await readFile(new URL('./public/' + files[p][0], import.meta.url)));
  } catch { send(res, 400, {error:'Некорректный запрос'}); }
}).listen(3000, () => console.log('http://localhost:3000'));

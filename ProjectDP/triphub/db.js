import { DatabaseSync } from 'node:sqlite';
export const db = new DatabaseSync('triphub.db');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,pass_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'user');
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY,type TEXT,city TEXT,title TEXT,price INTEGER,partner TEXT);
CREATE TABLE IF NOT EXISTS favorites(user_id INTEGER REFERENCES users(id),offer_id INTEGER REFERENCES offers(id),UNIQUE(user_id,offer_id));
CREATE TABLE IF NOT EXISTS clicks(id INTEGER PRIMARY KEY,offer_id INTEGER REFERENCES offers(id),created_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
{
  const has = db.prepare('SELECT 1 FROM offers WHERE city=?');
  const add = db.prepare('INSERT INTO offers(type,city,title,price,partner) VALUES(?,?,?,?,?)');
  for (const [city, k] of [['Стамбул',1],['Дубай',1.5],['Сочи',0.6],['Париж',1.8],['Рим',1.7],['Барселона',1.9],['Бали',2.4],['Токио',2.8],['Пхукет',2.1],['Казань',0.5],['Тбилиси',0.8],['Ереван',0.75]]) {
    if (has.get(city)) continue;
    for (const [type,title,price,partner] of [
      ['flight','Прямой рейс',18000,'aviasales'],['flight','С пересадкой',13000,'aviasales'],
      ['stay','Квартира в центре, ночь',4500,'avito'],['stay','Отель 4★, ночь',8000,'booking'],
      ['tour','Тур на 7 дней',72000,'level'],['tour','Выходные, 3 дня',39000,'level']])
      add.run(type, city, title, Math.round(price*k), partner);
  }
}
db.exec("UPDATE offers SET title='Рейс с пересадкой, удобная стыковка' WHERE title='Прямой рейс' AND city IN ('Париж','Рим','Барселона','Токио')");

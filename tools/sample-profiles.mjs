import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const WINDOWS_EPOCH_OFFSET = 11_644_473_600_000;
const chromeTime = (ms) => (BigInt(ms) + BigInt(WINDOWS_EPOCH_OFFSET)) * 1000n;
const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const link = (name, url) => ({ type: 'url', name, url, date_added: String(chromeTime(Date.now())) });
const folder = (name, children) => ({ type: 'folder', name, children, date_added: String(chromeTime(Date.now())) });

function database(file, statements, rows) {
  const db = new DatabaseSync(file);
  for (const statement of statements) db.exec(statement);
  for (const [statement, ...values] of rows) db.prepare(statement).run(...values);
  db.close();
}

function writeProfile(at, label) {
  mkdirSync(at, { recursive: true });
  const site = `https://${label.toLowerCase()}.example`;
  writeFileSync(join(at, 'Bookmarks'), JSON.stringify({
    version: 1,
    roots: {
      bookmark_bar: folder('Bookmarks bar', [link(`${label} start`, `${site}/start`), folder('Wölkchen ☁', [link(`${label} deep`, `${site}/deep`), folder('Empty', [])]), link('Settings', 'chrome://settings/')]),
      other: folder('Other bookmarks', [link(`${label} other`, `${site}/other`)]),
      synced: folder('Mobile bookmarks', []),
    },
  }));
  database(join(at, 'History'), ['CREATE TABLE urls(id INTEGER PRIMARY KEY AUTOINCREMENT,url LONGVARCHAR,title LONGVARCHAR,visit_count INTEGER DEFAULT 0 NOT NULL,typed_count INTEGER DEFAULT 0 NOT NULL,last_visit_time INTEGER NOT NULL,hidden INTEGER DEFAULT 0 NOT NULL)'], [
    ['INSERT INTO urls(url,title,visit_count,typed_count,last_visit_time,hidden) VALUES(?,?,?,?,?,?)', `${site}/visited`, `${label} visited page`, 3, 1, chromeTime(Date.now() - 3_600_000), 0],
    ['INSERT INTO urls(url,title,visit_count,typed_count,last_visit_time,hidden) VALUES(?,?,?,?,?,?)', `${site}/frame`, `${label} hidden frame`, 1, 0, chromeTime(Date.now() - 3_600_000), 1],
  ]);
  database(join(at, 'Web Data'), ['CREATE TABLE keywords(id INTEGER PRIMARY KEY,short_name VARCHAR NOT NULL,keyword VARCHAR NOT NULL,favicon_url VARCHAR NOT NULL,url VARCHAR NOT NULL,safe_for_autoreplace INTEGER,prepopulate_id INTEGER DEFAULT 0)'], [
    ['INSERT INTO keywords(short_name,keyword,favicon_url,url,safe_for_autoreplace,prepopulate_id) VALUES(?,?,?,?,?,?)', `${label} search`, label.toLowerCase(), '', `${site}/find?q={searchTerms}`, 0, 0],
    ['INSERT INTO keywords(short_name,keyword,favicon_url,url,safe_for_autoreplace,prepopulate_id) VALUES(?,?,?,?,?,?)', 'Built in', 'builtin', '', '{google:baseURL}search?q={searchTerms}', 0, 1],
  ]);
  database(join(at, 'Favicons'), [
    'CREATE TABLE icon_mapping(id INTEGER PRIMARY KEY,page_url LONGVARCHAR NOT NULL,icon_id INTEGER,page_url_type INTEGER DEFAULT 0)',
    'CREATE TABLE favicons(id INTEGER PRIMARY KEY,url LONGVARCHAR NOT NULL,icon_type INTEGER DEFAULT 1)',
    'CREATE TABLE favicon_bitmaps(id INTEGER PRIMARY KEY,icon_id INTEGER NOT NULL,last_updated INTEGER DEFAULT 0,image_data BLOB,width INTEGER DEFAULT 0,height INTEGER DEFAULT 0,last_requested INTEGER DEFAULT 0)',
  ], [
    ['INSERT INTO favicons(id,url) VALUES(1,?)', `${site}/icon.png`],
    ['INSERT INTO icon_mapping(page_url,icon_id) VALUES(?,1)', `${site}/start`],
    ['INSERT INTO favicon_bitmaps(icon_id,image_data,width,height) VALUES(1,?,16,16)', DOT],
  ]);
}

export function writeSampleProfiles(settings) {
  for (const [label, path, profiles] of [['Chrome', 'google-chrome', { Default: 'Home', 'Profile 1': 'Work' }], ['Edge', 'microsoft-edge', { Default: 'Profile 1' }], ['Brave', 'BraveSoftware/Brave-Browser', { Default: 'Personal' }]]) {
    const at = join(settings, path);
    for (const name of Object.keys(profiles)) writeProfile(join(at, name), name === 'Default' ? label : `${label}Two`);
    writeFileSync(join(at, 'Local State'), JSON.stringify({ profile: { info_cache: Object.fromEntries(Object.entries(profiles).map(([key, name]) => [key, { name }])) } }));
  }
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCells, readPasswords, writePasswords } from '../../chromium-ui/src/lib/password-files.ts';

test('a file from a Chromium browser is read in full', () => {
  const file = 'name,url,username,password,note\r\nexample.com,https://example.com/login,sam,one two,\r\nother,https://other.example/,,"a,b ""c""",hello\r\n';
  assert.deepEqual(readPasswords(file), [
    ['https://example.com/login', 'sam', 'one two'],
    ['https://other.example/', '', 'a,b "c"'],
  ]);
});

test('files from Firefox, Safari and Bitwarden are understood', () => {
  assert.deepEqual(readPasswords('"url","username","password","httpRealm"\n"https://a.example","sam","x",\n'), [['https://a.example', 'sam', 'x']]);
  assert.deepEqual(readPasswords('Title,URL,Username,Password,Notes,OTPAuth\nA,https://a.example/,sam,x,,\n'), [['https://a.example/', 'sam', 'x']]);
  assert.deepEqual(readPasswords('folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n,,login,A,,,0,https://a.example,sam,x,\n'), [['https://a.example', 'sam', 'x']]);
});

test('quotes, line breaks, empty lines and a byte order mark survive', () => {
  assert.deepEqual(readCells('a,"two\nlines"\n\n"",b'), [['a', 'two\nlines'], ['', 'b']]);
  assert.deepEqual(readPasswords('\uFEFFurl,username,password\nhttps://a.example,sam,"line\nbreak"'), [['https://a.example', 'sam', 'line\nbreak']]);
});

test('rows without a password are left out and other files are refused', () => {
  assert.deepEqual(readPasswords('url,username,password\nhttps://a.example,sam,\n'), []);
  assert.equal(readPasswords('one,two\n1,2\n'), null);
  assert.equal(readPasswords(''), null);
});

test('what Kite writes can be read again', () => {
  const rows = [['a.example', 'https://a.example/', 'sam, "the" man', ' p,"\n '], ['b.example', 'https://b.example/', '', 'x']];
  assert.deepEqual(readPasswords(writePasswords(rows)), rows.map(([, ...rest]) => rest));
});

export type PasswordRow = [address: string, username: string, password: string];

const HEADINGS = {
  address: ['url', 'website', 'login_uri', 'web site', 'urls', 'hostname', 'origin'],
  username: ['username', 'login_username', 'user', 'login', 'login name', 'email'],
  password: ['password', 'login_password', 'pass'],
};

export function readCells(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); if (row.some((value) => value !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (letter === '"' && cell === '') quoted = true;
    else if (letter === ',') endCell();
    else if (letter === '\n') endRow();
    else if (letter !== '\r') cell += letter;
  }
  endRow();
  return rows;
}

export function readPasswords(text: string): PasswordRow[] | null {
  const [head, ...rows] = readCells(text.replace(/^\uFEFF/, ''));
  if (!head) return null;
  const names = head.map((name) => name.trim().toLowerCase());
  const columnOf = (wanted: string[]) => wanted.map((name) => names.indexOf(name)).find((index) => index >= 0) ?? -1;
  const address = columnOf(HEADINGS.address);
  const username = columnOf(HEADINGS.username);
  const password = columnOf(HEADINGS.password);
  if (address < 0 || password < 0) return null;
  return rows
    .map((row): PasswordRow => [(row[address] ?? '').trim(), username < 0 ? '' : row[username] ?? '', row[password] ?? ''])
    .filter(([, , secret]) => secret !== '');
}

const quote = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export function writePasswords(rows: string[][]): string {
  return [['name', 'url', 'username', 'password'], ...rows].map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

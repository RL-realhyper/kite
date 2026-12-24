import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [crashFile, namesFile] = process.argv.slice(2);
const starts = [];
const names = [];
for (const line of gunzipSync(readFileSync(namesFile)).toString('utf8').split('\n')) {
  const parts = line.match(/^([0-9a-f]+) \w (.+)$/);
  if (!parts) continue;
  starts.push(parseInt(parts[1], 16));
  names.push(parts[2]);
}

function nameOf(address) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= address) low = middle;
    else high = middle - 1;
  }
  return starts[low] <= address ? names[low] : '?';
}

let shown = 0;
for (const line of readFileSync(crashFile, 'utf8').split('\n')) {
  const start = line.match(/Cmdline: (\S+)/);
  if (start) {
    console.log(`\n${start[1]}`);
    shown = 0;
  }
  const frame = line.match(/#(\d+) pc ([0-9a-f]+) .*libchrome\.so/);
  if (frame && shown++ < 14) console.log(`#${frame[1]} ${nameOf(parseInt(frame[2], 16)).slice(0, 220)}`);
}

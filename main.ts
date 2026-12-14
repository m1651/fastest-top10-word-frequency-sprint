const { readFileSync, writeFileSync, readdirSync } = require('node:fs');

// Fastest top-10 word frequency.
//
// The input is guaranteed to contain only lowercase letters a-z and
// whitespace (space, tab, LF, CR), so any byte >= 97 is a letter and
// every other byte is a separator.
//
// Strategy: one pass over the raw bytes, no per-token string allocation.
//   * Nested loops skip whitespace, then scan a word while computing
//     its FNV-1a hash.
//   * Counting uses a custom open-addressing hash table over typed
//     arrays (multiplicative slot selection, linear probing). A slot
//     stores the count plus the offset/length of the word's first
//     occurrence in the input buffer; equality is always verified by
//     comparing the actual bytes (Buffer.compare/memcmp for long
//     words), so words that merely share a hash are never merged and
//     words like "constructor" need no special casing.
//   * Distinct slots are remembered in insertion order, so the final
//     top-10 scan touches distinct words only, not the whole table.
//   * The top 10 are kept sorted (count descending, word ascending);
//     lexicographic comparison reads bytes straight from the buffer,
//     with a first-byte shortcut for the common tie case.

let inputPath;
let outputPath;
try {
  const names = readdirSync('/input');
  let name = names[0];
  for (let i = 0; i < names.length; i++) {
    if (names[i].endsWith('.in')) { name = names[i]; break; }
  }
  inputPath = '/input/' + name;
  outputPath = '/output/' + name.slice(0, -3) + '.out';
} catch {
  // Local testing fallback: node main.ts <input> <output>
  inputPath = process.argv[2];
  outputPath = process.argv[3];
}

const buf = readFileSync(inputPath);
const n = buf.length;

// Hash table sized for the expected scale (tens of thousands of
// distinct words), smaller for small inputs, grown on demand.
let cap = 1024;
while (cap < 131072 && cap < n) cap <<= 1;
let mask = cap - 1;
let shift = 32 - (31 - Math.clz32(cap));
let growAt = (cap * 3) / 4;
let counts = new Int32Array(cap);   // 0 = empty slot
let starts = new Int32Array(cap);   // offset of first occurrence
let lens = new Int32Array(cap);     // word length
let distinct = new Int32Array(cap); // occupied slots, insertion order
let distinctCount = 0;

function grow() {
  const oldCounts = counts, oldStarts = starts, oldLens = lens;
  const oldDistinct = distinct, oldCount = distinctCount;
  cap <<= 1;
  mask = cap - 1;
  shift = 32 - (31 - Math.clz32(cap));
  growAt = (cap * 3) / 4;
  counts = new Int32Array(cap);
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  distinct = new Int32Array(cap);
  distinctCount = 0;
  for (let d = 0; d < oldCount; d++) {
    const s = oldDistinct[d];
    const st = oldStarts[s], ln = oldLens[s];
    let h = -375076303; // FNV offset basis
    for (let i = 0; i < ln; i++) h = Math.imul(h ^ buf[st + i], 16777619);
    let slot = Math.imul(h, 2654435761) >>> shift;
    while (counts[slot] !== 0) slot = (slot + 1) & mask;
    counts[slot] = oldCounts[s];
    starts[slot] = st;
    lens[slot] = ln;
    distinct[distinctCount++] = slot;
  }
}

let i = 0;
while (i < n) {
  while (i < n && buf[i] < 97) i++;
  if (i >= n) break;
  const start = i;
  let h = -375076303; // FNV offset basis
  while (i < n) {
    const c = buf[i];
    if (c < 97) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;
  let slot = Math.imul(h, 2654435761) >>> shift;
  for (;;) {
    const cnt = counts[slot];
    if (cnt === 0) {
      counts[slot] = 1;
      starts[slot] = start;
      lens[slot] = len;
      distinct[distinctCount++] = slot;
      if (distinctCount > growAt) grow();
      break;
    }
    if (lens[slot] === len) {
      const st = starts[slot];
      let eq = true;
      if (len > 32) {
        eq = buf.compare(buf, st, st + len, start, start + len) === 0;
      } else {
        for (let j = 0; j < len; j++) {
          if (buf[st + j] !== buf[start + j]) { eq = false; break; }
        }
      }
      if (eq) { counts[slot] = cnt + 1; break; }
    }
    slot = (slot + 1) & mask;
  }
}

// Lexicographic compare of the words in two slots: negative if a < b.
function lexCompare(a, b) {
  const la = lens[a], lb = lens[b];
  const sa = starts[a], sb = starts[b];
  const m = la < lb ? la : lb;
  if (m > 32) return buf.compare(buf, sb, sb + lb, sa, sa + la);
  for (let j = 0; j < m; j++) {
    const d = buf[sa + j] - buf[sb + j];
    if (d !== 0) return d;
  }
  return la - lb;
}

// Keep the best 10 slots sorted by count desc, then word asc.
const top = [];
for (let d = 0; d < distinctCount; d++) {
  const slot = distinct[d];
  const cnt = counts[slot];
  if (top.length === 10) {
    const last = top[9];
    const lastCnt = counts[last];
    if (cnt < lastCnt) continue;
    if (cnt === lastCnt) {
      const d0 = buf[starts[slot]] - buf[starts[last]];
      if (d0 > 0) continue;
      if (d0 === 0 && lexCompare(slot, last) > 0) continue;
    }
  }
  let pos = top.length;
  while (pos > 0) {
    const other = top[pos - 1];
    const oc = counts[other];
    if (oc > cnt) break;
    if (oc === cnt && lexCompare(other, slot) < 0) break;
    pos--;
  }
  top.splice(pos, 0, slot);
  if (top.length > 10) top.length = 10;
}

let out = '';
for (let k = 0; k < top.length; k++) {
  const slot = top[k];
  out += buf.toString('latin1', starts[slot], starts[slot] + lens[slot]) + ' ' + counts[slot] + '\n';
}
if (outputPath) writeFileSync(outputPath, out);
else process.stdout.write(out);

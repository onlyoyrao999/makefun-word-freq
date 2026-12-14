// Top-10 word frequency: read the only file in /input, write /output/<id>.out.
//
// Approach: one pass over the raw bytes. Words of up to 11 letters are packed
// exactly into a base-27 number (27^11 < 2^53, digits 1..26, so the length is
// implied by the magnitude) and counted in a custom open-addressing hash
// table keyed by that packed code: no string is allocated per occurrence.
// A rolling hash is computed while scanning and stored per slot so the table
// can grow by rehashing. Longer words (rare, but up to 3000 letters) go to a
// Map keyed by the word itself, where V8's native string hashing beats a
// byte-by-byte comparison in JS. The top 10 are then selected in one pass
// over the distinct words, comparing tied words byte-by-byte in the buffer,
// so nothing is fully sorted and no word strings are materialised except the
// final answer lines.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const name = readdirSync('/input').find((f) => f.endsWith('.in'));
const buf = readFileSync('/input/' + name);
const n = buf.length;

// Hash table over packed codes, in parallel typed arrays. The initial
// capacity is sized from the input length (distinct words are at most one
// per ~9 bytes in the densest tests, far fewer in prose) to avoid most
// grow-and-rehash rounds without allocating an oversized table.
let cap = 1 << 15;
while (cap < n / 24 && cap < (1 << 17)) cap *= 2;
let mask = cap - 1;
let size = 0;
let codes = new Float64Array(cap); // packed word (exact identity for len <= 11)
let counts = new Int32Array(cap); // 0 marks an empty slot
let starts = new Int32Array(cap); // offset of first occurrence in buf
let lens = new Int32Array(cap);
let hashes = new Int32Array(cap);
let occ = new Int32Array(cap); // occupied slot indices, for the final scan

function grow() {
  const oc = codes, oct = counts, os = starts, ol = lens, oh = hashes;
  cap *= 2;
  mask = cap - 1;
  codes = new Float64Array(cap);
  counts = new Int32Array(cap);
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  hashes = new Int32Array(cap);
  occ = new Int32Array(cap);
  let o = 0;
  for (let k = 0; k < oc.length; k++) {
    if (!oct[k]) continue;
    let idx = oh[k] & mask;
    while (counts[idx]) idx = (idx + 1) & mask;
    codes[idx] = oc[k];
    counts[idx] = oct[k];
    starts[idx] = os[k];
    lens[idx] = ol[k];
    hashes[idx] = oh[k];
    occ[o++] = idx;
  }
}

const longWords = new Map(); // word -> [start, len, count]

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; } // whitespace
  const s = i;
  let code = 0;
  let len = 0;
  let h = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    if (len < 11) {
      code = code * 27 + (c - 96);
      h = Math.imul(h ^ c, 0x9e3779b1);
    }
    len++;
    i++;
  }
  if (len > 11) {
    const w = buf.toString('latin1', s, i);
    const e = longWords.get(w);
    if (e) e[2]++;
    else longWords.set(w, [s, len, 1]);
    continue;
  }
  // No final mix: the last imul by an odd constant already spreads the
  // low bits that select the slot, and skipping it measured faster.
  let idx = h & mask;
  for (;;) {
    if (!counts[idx]) {
      codes[idx] = code;
      counts[idx] = 1;
      starts[idx] = s;
      lens[idx] = len;
      hashes[idx] = h;
      occ[size++] = idx;
      if (size * 10 > cap * 7) grow();
      break;
    }
    if (codes[idx] === code) { counts[idx]++; break; }
    idx = (idx + 1) & mask;
  }
}

// Select the top 10: count descending, then word ascending in byte order
// (a word that is a prefix of another comes first).
const tc = new Int32Array(10);
const ts = new Int32Array(10);
const tl = new Int32Array(10);
let tn = 0;

function cmpWord(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d) return d;
  }
  return l1 - l2;
}

function consider(s, l, c) {
  if (tn === 10) {
    if (c < tc[9]) return;
    if (c === tc[9] && cmpWord(s, l, ts[9], tl[9]) >= 0) return;
  }
  let j = (tn < 10 ? tn++ : 9) - 1;
  while (j >= 0 && (tc[j] < c || (tc[j] === c && cmpWord(ts[j], tl[j], s, l) > 0))) {
    tc[j + 1] = tc[j];
    ts[j + 1] = ts[j];
    tl[j + 1] = tl[j];
    j--;
  }
  tc[j + 1] = c;
  ts[j + 1] = s;
  tl[j + 1] = l;
}

// Two passes over the distinct words. The first finds the 10th-highest
// count; the second only word-compares candidates at or above that
// threshold, instead of comparing every low-count word that happens to
// tie with an early, still-low 10th place.
const topC = new Int32Array(10);
let cn = 0;
function feedCount(c) {
  if (cn === 10 && c <= topC[9]) return;
  let j = (cn < 10 ? cn++ : 9) - 1;
  while (j >= 0 && topC[j] < c) { topC[j + 1] = topC[j]; j--; }
  topC[j + 1] = c;
}
for (let k = 0; k < size; k++) feedCount(counts[occ[k]]);
for (const e of longWords.values()) feedCount(e[2]);

const thresh = cn === 10 ? topC[9] : 0;
let above = 0;
for (let k = 0; k < cn; k++) if (topC[k] > thresh) above++;
const needEq = 10 - above; // places filled by the smallest words at thresh

// The smallest needEq words among those with count === thresh, kept sorted.
const ec = new Int32Array(10);
const es = new Int32Array(10);
const el = new Int32Array(10);
let en = 0;
function considerEq(s, l, c) {
  if (en === needEq && cmpWord(s, l, es[en - 1], el[en - 1]) >= 0) return;
  let j = (en < needEq ? en++ : needEq - 1) - 1;
  while (j >= 0 && cmpWord(es[j], el[j], s, l) > 0) {
    es[j + 1] = es[j];
    el[j + 1] = el[j];
    ec[j + 1] = ec[j];
    j--;
  }
  es[j + 1] = s;
  el[j + 1] = l;
  ec[j + 1] = c;
}

function route(s, l, c) {
  if (c > thresh) consider(s, l, c);
  else if (c === thresh && needEq > 0) considerEq(s, l, c);
}
for (let k = 0; k < size; k++) {
  const idx = occ[k];
  route(starts[idx], lens[idx], counts[idx]);
}
for (const e of longWords.values()) route(e[0], e[1], e[2]);
for (let k = 0; k < en; k++) consider(es[k], el[k], ec[k]);

let out = '';
for (let k = 0; k < tn; k++) {
  out += buf.toString('latin1', ts[k], ts[k] + tl[k]) + ' ' + tc[k] + '\n';
}
writeFileSync('/output/' + name.slice(0, -3) + '.out', out);

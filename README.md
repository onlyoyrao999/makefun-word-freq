# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/onlyoyrao999/makefun-word-freq/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/onlyoyrao999/makefun-word-freq/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty: read the only file in `/input`, write the ten
most frequent lowercase words to `/output/<id>.out` as `<word> <count>`,
ordered by count descending, then word ascending in byte order. Run as
`node main.ts` (Node 22, standard library only).

## Approach

One pass over the raw bytes. Words of up to 11 letters are packed exactly
into a base-27 number (27^11 < 2^53, digits 1..26, so the length is implied
by the magnitude) and counted in a custom open-addressing hash table in
parallel typed arrays, keyed by that packed code — no string is allocated
per occurrence. A rolling hash computed during the scan is stored per slot
so the table can grow by rehashing; its initial capacity is sized from the
input length. Longer words (up to 3000 letters) go to a `Map` keyed by the
word itself, where V8's native string hashing beats a byte-by-byte
comparison in JS.

The top 10 are selected in two passes over the distinct words: the first
finds the 10th-highest count, the second only word-compares candidates at
or above that threshold (tied words are compared byte-by-byte in the input
buffer, prefix first), so nothing is fully sorted and no word strings are
materialised except the final answer lines.

## License

MIT — see [LICENSE](LICENSE).

# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/m1651/fastest-top10-word-frequency-sprint/rank.svg)](https://make.fun/leaderboard)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/m1651/fastest-top10-word-frequency-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Reads lowercase ASCII words (a-z, separated by whitespace) from
`/input/<id>.in` and writes the 10 most frequent words to
`/output/<id>.out`, one per line as `<word> <count>`, sorted by count
descending then word lexicographically ascending. Fewer than 10
distinct words are all written.

## Approach

One pass over the raw input bytes with no per-token string allocation:

- Nested loops skip whitespace, then scan a word while computing its
  FNV-1a hash (any byte >= 97 is a letter; everything else separates).
- Counting uses a custom open-addressing hash table over typed arrays
  (multiplicative slot selection, linear probing, grows at 75% load).
  A slot stores the count plus the offset/length of the word's first
  occurrence in the input buffer, and equality is always verified
  against the actual bytes (`Buffer.compare` memcmp for long words),
  so hash-colliding words are never merged.
- Distinct slots are remembered in insertion order, so selecting the
  top 10 touches distinct words only. The best 10 are kept sorted by
  count descending, then word ascending, comparing bytes directly in
  the buffer with a first-byte shortcut for ties.

## Run

```sh
node main.ts            # grading mode: /input/<id>.in -> /output/<id>.out
node main.ts in.txt out.txt   # local testing fallback
```

Node.js standard library only, no dependencies.

## Complexity

O(n) expected time in the input size (one byte scan plus expected
O(1) hash-table work per word, and O(d) top-10 selection over d
distinct words). O(d) extra memory for the hash table, bounded by a
small constant factor over the distinct-word count.

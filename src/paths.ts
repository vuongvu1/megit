// Display-only path helpers. Pure and DOM-free, so vitest imports them in node.

// Last segment: the repo or folder name. Splits on either separator so a Windows
// path doesn't come back whole.
export const base = (p: string) => p.split(/[/\\]/).filter(Boolean).pop() ?? p

// A name in two halves so CSS can shorten the middle: the head shrinks, the tail
// never does. Repo names share prefixes far more often than endings. Six characters
// is the most that still leaves the head some room in a tab at its minimum width.
// Splits by code point, so an emoji is never cut in half.
export const splitName = (name: string): [head: string, tail: string] => {
  const c = [...name]
  return c.length > 8 ? [c.slice(0, -6).join(''), c.slice(-6).join('')] : ['', name]
}

// The home prefix is the longest thing every path in the picker shares and the
// least informative. The separator is part of the test on purpose: /Users/vu must
// not shorten /Users/vuong, which merely starts with it.
export const tilde = (p: string, home: string) =>
  home && (p === home || p.startsWith(home + '/') || p.startsWith(home + '\\'))
    ? '~' + p.slice(home.length)
    : p

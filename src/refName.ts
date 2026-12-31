// git check-ref-format's rules, run as you type so a bad branch or tag name is
// caught in the dialog instead of coming back from git as an error toast. The
// server still runs the real check (newRefName in server/index.ts); this only has to agree with it.
// Returns why the name is refused, or null when git would take it.
export function refNameError(name: string): string | null {
  if (!name) return 'Enter a name'
  if (name.startsWith('-')) return 'Can\'t start with "-"'
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(name)) return 'No spaces or ~ ^ : ? * [ \\'
  if (name.includes('..')) return 'No ".."'
  if (name.includes('@{')) return 'No "@{"'
  if (name.startsWith('/') || name.endsWith('/') || name.includes('//')) return 'No empty part between "/"'
  if (name.endsWith('.')) return 'Can\'t end with "."'
  for (const part of name.split('/')) {
    if (part.startsWith('.')) return 'No part may start with "."'
    if (part.endsWith('.lock')) return 'No part may end with ".lock"'
  }
  return null
}

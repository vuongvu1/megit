import { describe, it, expect } from 'vitest'
import { addFooter, crumbs } from './dirPick'

const home = '/Users/me'
const dir = { path: '/Users/me/WORKSPACE', isRepo: false, empty: false }
const open = ['/Users/me/WORKSPACE/megit']

describe('addFooter', () => {
  it('is disabled with a hint until a repo is selected', () => {
    expect(addFooter({ selected: null, dir, open, home })).toEqual({ target: null, label: 'Add project', hint: 'Choose a Git repository to add.' })
    expect(addFooter({ selected: null, dir: { ...dir, empty: true }, open, home }).hint).toBe('This folder is empty.')
  })

  it('adds a selected repo, showing its path', () => {
    expect(addFooter({ selected: '/Users/me/WORKSPACE/vstack', dir, open, home }))
      .toEqual({ target: '/Users/me/WORKSPACE/vstack', label: 'Add project', hint: '~/WORKSPACE/vstack' })
  })

  it('offers "Go to tab" for a repo that is already open', () => {
    expect(addFooter({ selected: '/Users/me/WORKSPACE/megit', dir, open, home }))
      .toMatchObject({ target: '/Users/me/WORKSPACE/megit', label: 'Go to tab' })
  })

  it('falls back to the current folder when it is itself a repo', () => {
    const here = { path: '/Users/me/WORKSPACE/megit', isRepo: true, empty: false }
    expect(addFooter({ selected: null, dir: here, open: [], home }))
      .toEqual({ target: here.path, label: 'Add project', hint: '~/WORKSPACE/megit' })
    expect(addFooter({ selected: null, dir: here, open, home }).label).toBe('Go to tab')
    // a selection inside it still wins
    expect(addFooter({ selected: '/Users/me/WORKSPACE/megit/sub', dir: here, open, home }).target).toBe('/Users/me/WORKSPACE/megit/sub')
  })

  it('shows an error in place of the hint, without losing the target', () => {
    expect(addFooter({ selected: '/Users/me/x', dir, open, home, error: 'not a git repository' }))
      .toMatchObject({ target: '/Users/me/x', hint: 'not a git repository' })
  })
})

describe('crumbs', () => {
  it('starts at ~ under home', () => {
    expect(crumbs('/Users/me/WORKSPACE/personal', home)).toEqual([
      { name: '~', path: '/Users/me' },
      { name: 'WORKSPACE', path: '/Users/me/WORKSPACE' },
      { name: 'personal', path: '/Users/me/WORKSPACE/personal' },
    ])
    expect(crumbs(home, home)).toEqual([{ name: '~', path: home }])
  })

  it('starts at the root outside home, and not at a lookalike of home', () => {
    expect(crumbs('/Users/meow/x', home)).toEqual([
      { name: '/', path: '/' },
      { name: 'Users', path: '/Users' },
      { name: 'meow', path: '/Users/meow' },
      { name: 'x', path: '/Users/meow/x' },
    ])
    expect(crumbs('/', home)).toEqual([{ name: '/', path: '/' }])
  })

  it('keeps a Windows drive', () => {
    expect(crumbs('D:\\code\\app', 'C:\\Users\\me')).toEqual([
      { name: 'D:\\', path: 'D:\\' },
      { name: 'code', path: 'D:\\code' },
      { name: 'app', path: 'D:\\code\\app' },
    ])
    expect(crumbs('C:\\Users\\me\\src', 'C:\\Users\\me').map(c => c.name)).toEqual(['~', 'src'])
  })
})

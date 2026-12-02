import en from '../../messages/en.json'
import bn from '../../messages/bn.json'

type Tree = { [key: string]: string | Tree }

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out[path] = value
    else Object.assign(out, flatten(value, path))
  }
  return out
}

/** Names of the ICU arguments in a message: `{year}`, `{count, plural, ...}`. */
function placeholders(message: string): string[] {
  return [...message.matchAll(/\{\s*([A-Za-z0-9_]+)/g)].map((m) => m[1] as string).sort()
}

const flatEn = flatten(en)
const flatBn = flatten(bn)

describe('messages', () => {
  it('have the same keys in en and bn', () => {
    expect(Object.keys(flatBn).sort()).toEqual(Object.keys(flatEn).sort())
  })

  it('have the same placeholders in every message', () => {
    for (const [key, message] of Object.entries(flatEn)) {
      expect(placeholders(flatBn[key] ?? ''), key).toEqual(placeholders(message))
    }
  })

  it('have no empty messages', () => {
    for (const [key, message] of [...Object.entries(flatEn), ...Object.entries(flatBn)]) {
      expect(message.trim(), key).not.toBe('')
    }
  })
})

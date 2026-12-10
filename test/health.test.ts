import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

describe('health', () => {
  it('répond ok', async () => {
    const res = await exports.default.fetch(new Request('http://localhost/api/health'))
    expect(res.status).toBe(200)
  })
})

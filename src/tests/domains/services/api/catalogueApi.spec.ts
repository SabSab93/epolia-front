import { afterEach, expect, it, vi } from 'vitest'
import { getOfferCandidates } from '@/domains/services/api/catalogueApi'

afterEach(() => vi.unstubAllGlobals())

it('rejects recommendations returned for a different education offer', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json({ offerId: 'old', candidates: [] })),
  )

  await expect(getOfferCandidates('selected')).rejects.toThrow()
})

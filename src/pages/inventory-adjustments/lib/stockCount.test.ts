import { describe, it, expect, beforeEach } from 'vitest'
import {
  buildCountPayload, clearDraft, countStatus, formatQty, loadDraft, parseCount, saveDraft, summarize,
  type CountRow,
} from './stockCount'

const row = (id: string, system: number, cost = 1): CountRow => ({
  productId: id, name: id, sku: null, category: null, unit: null, cost, system,
})

describe('stock count helpers', () => {
  it('parses counts with a comma or a dot, and rejects junk and negatives', () => {
    expect(parseCount('60')).toBe(60)
    expect(parseCount('60,5')).toBe(60.5)
    expect(parseCount(' 2.25 ')).toBe(2.25)
    expect(parseCount('')).toBeNull()
    expect(parseCount('abc')).toBeNull()
    expect(parseCount('-1')).toBeNull()
    expect(parseCount('.')).toBeNull()
  })

  it('classifies the user example: system 61, counted 60 is one short', () => {
    expect(countStatus(61, 60)).toBe('short')
    expect(countStatus(61, 62)).toBe('over')
    expect(countStatus(61, 61)).toBe('match')
    expect(countStatus(61, null)).toBe('pending')
  })

  it('formats quantities the Spanish way without trailing zeros', () => {
    expect(formatQty(61)).toBe('61')
    expect(formatQty(2.5)).toBe('2,5')
    expect(formatQty(10.321)).toBe('10,321')
  })

  it('summarises progress, differences and their cost value', () => {
    const rows = [row('a', 61, 2), row('b', 10, 1), row('c', 5, 3), row('d', 0)]
    const s = summarize(rows, { a: '60', b: '12', c: '5' })
    expect(s).toMatchObject({ total: 4, counted: 3, matches: 1, differences: 2, unitsShort: 1, unitsOver: 2 })
    // a: -1 × 2 = -2 ; b: +2 × 1 = +2 → net 0
    expect(s.valueImpact).toBeCloseTo(0)
  })

  it('sends only products whose count differs, as absolute final quantities', () => {
    const rows = [row('a', 61), row('b', 10), row('c', 5)]
    const body = buildCountPayload('br1', '  Conteo físico ', '', rows, { a: '60', b: '10', c: '' })
    expect(body).toEqual({
      branch: 'br1', adjustment_type: 'COUNT_CORRECTION', reason: 'Conteo físico', notes: null,
      details: [{ product: 'a', quantity_after: 60 }],
    })
  })

  describe('draft', () => {
    beforeEach(() => localStorage.clear())

    it('survives a reload per branch and drops empty entries', () => {
      saveDraft('br1', { a: '60', b: '' })
      expect(loadDraft('br1').draft).toEqual({ a: '60' })
      expect(loadDraft('br1').savedAt).not.toBeNull()
      expect(loadDraft('br2').draft).toEqual({})
    })

    it('is removed when emptied or cleared', () => {
      saveDraft('br1', { a: '60' })
      saveDraft('br1', { a: '' })
      expect(loadDraft('br1').savedAt).toBeNull()
      saveDraft('br1', { a: '1' })
      clearDraft('br1')
      expect(loadDraft('br1').draft).toEqual({})
    })
  })
})

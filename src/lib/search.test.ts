import { describe, it, expect } from 'vitest'
import { matchesSearch } from './search'

describe('matchesSearch', () => {
  it('matches any field, ignoring case and accents', () => {
    expect(matchesSearch('caramelos', 'Chupeta fresa', null, 'Caramelos')).toBe(true)
    expect(matchesSearch('chucherias', 'Oreo', 'Chucherías')).toBe(true)
    expect(matchesSearch('ATÚN', 'Atun en lata')).toBe(true)
    expect(matchesSearch('arroz', 'Harina', 'SKU1', 'Granos')).toBe(false)
  })

  it('treats an empty term as no filter', () => {
    expect(matchesSearch('  ', 'Lo que sea')).toBe(true)
  })
})

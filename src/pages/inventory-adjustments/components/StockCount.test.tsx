import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { client } from '../../../client/client.gen'
import StockCount from './StockCount'

const products = [
  { id: 'p-arroz', name: 'Arroz 1kg', sku: null, cost_price_usd: '0.90', selling_price_usd: '1.50', category: null, measurement_unit: null },
  { id: 'p-atun', name: 'Atún en lata', sku: 'AT1', cost_price_usd: '1.10', selling_price_usd: '2.60', category: null, measurement_unit: null },
  { id: 'p-viejo', name: 'Producto borrado', sku: null, cost_price_usd: '1', selling_price_usd: '2', category: null, measurement_unit: null },
]
// The stock list only holds active products: 'p-viejo' must not be counted.
const stock = [{ product_id: 'p-arroz', stock: '61' }, { product_id: 'p-atun', stock: '10' }]

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function setup() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const request = input as Request
    const url = new URL(request.url)
    if (request.method === 'POST' && url.pathname === '/v1/adjustments/') return json({ id: 'a1', seq_number: 7 }, 201)
    if (url.pathname === '/v1/product/') return json(products)
    if (url.pathname === '/v1/product-branch-stock/') return json(stock)
    return json([])
  })
  client.setConfig({ baseUrl: 'http://localhost', fetch: fetchMock })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><StockCount branchId="b1" branchName="Barinitas" /></MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

const row = (name: string) => screen.getByText(name, { selector: 'label' }).closest('li')!

describe('StockCount', () => {
  beforeEach(() => localStorage.clear())

  it('asks the stock of the selected branch and lists only active products', async () => {
    const fetchMock = setup()
    await screen.findByText('Arroz 1kg', { selector: 'label' })
    const stockCall = fetchMock.mock.calls.map(([i]) => new URL((i as Request).url)).find((u) => u.pathname === '/v1/product-branch-stock/')!
    expect(stockCall.searchParams.get('branch_id')).toBe('b1')
    expect(screen.queryByText('Producto borrado')).toBeNull()
  })

  it('shows system vs counted with the difference as you type (61 in system, 60 on the shelf)', async () => {
    setup()
    await screen.findByText('Arroz 1kg', { selector: 'label' })
    await userEvent.type(screen.getByLabelText('Arroz 1kg'), '60')
    expect(within(row('Arroz 1kg')).getByText('Faltan 1')).toBeInTheDocument()
    expect(within(row('Arroz 1kg')).getByText('−$0.90')).toBeInTheDocument()

    await userEvent.click(within(row('Atún en lata')).getByRole('button', { name: /Igual al sistema/ }))
    expect(within(row('Atún en lata')).getByText('Cuadra')).toBeInTheDocument()
    expect(screen.getByText(/2/, { selector: 'strong' })).toBeInTheDocument()
  })

  it('reviews only the differences and saves them as a count correction', async () => {
    const fetchMock = setup()
    await screen.findByText('Arroz 1kg', { selector: 'label' })
    await userEvent.type(screen.getByLabelText('Arroz 1kg'), '60')
    await userEvent.type(screen.getByLabelText('Atún en lata'), '10')

    await userEvent.click(screen.getByRole('button', { name: /Revisar ajuste \(1\)/ }))
    expect(await screen.findByText('Revisa antes de guardar')).toBeInTheDocument()
    expect(screen.getByText('Se ajustará el stock de este producto', { exact: false })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Guardar ajuste de 1 producto/ }))
    expect(await screen.findByText('Ajuste guardado')).toBeInTheDocument()

    const post = fetchMock.mock.calls.map(([i]) => i as Request).find((r) => r.method === 'POST')!
    expect(await post.json()).toEqual({
      branch: 'b1', adjustment_type: 'COUNT_CORRECTION', reason: 'Conteo físico de inventario', notes: null,
      details: [{ product: 'p-arroz', quantity_after: 60 }],
    })
    expect(localStorage.getItem('rack:stock-count:b1')).toBeNull()
  })

  it('keeps an unsaved count across a reload', async () => {
    setup()
    await screen.findByText('Arroz 1kg', { selector: 'label' })
    await userEvent.type(screen.getByLabelText('Arroz 1kg'), '58')
    await waitFor(() => expect(localStorage.getItem('rack:stock-count:b1')).toContain('58'))
  })

  it('filters to products not yet counted', async () => {
    setup()
    await screen.findByText('Arroz 1kg', { selector: 'label' })
    await userEvent.type(screen.getByLabelText('Arroz 1kg'), '61')
    await userEvent.click(screen.getByRole('button', { name: /Sin contar/ }))
    expect(screen.queryByText('Arroz 1kg', { selector: 'label' })).toBeNull()
    expect(screen.getByText('Atún en lata', { selector: 'label' })).toBeInTheDocument()
  })
})

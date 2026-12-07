import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Field, Input, Select } from '../src/renderer/src/components/ui'

test('Field wires its label to exactly its own control', () => {
  const html = renderToStaticMarkup(
    createElement(Field, { label: 'Target', hint: 'hint' }, createElement(Input, { value: '192.168.1.0/24', onChange: () => {} }))
  )
  const labels = html.match(/<label/g) ?? []
  const inputs = html.match(/<input/g) ?? []
  expect(labels.length).toBe(1)
  expect(inputs.length).toBe(1)
  expect(html).toMatch(/<label[^>]*>[\s\S]*<span[^>]*>Target<\/span>[\s\S]*<input[^>]*>[\s\S]*<\/label>/)
})

test('Select renders a usable native control inside its label', () => {
  const html = renderToStaticMarkup(
    createElement(Field, { label: 'Interval' }, createElement(Select, { value: '30', onChange: () => {} }, createElement('option', { value: '30' }, 'Every 30 minutes')))
  )
  expect(html).toMatch(/<select[^>]*>[\s\S]*Every 30 minutes[\s\S]*<\/select>/)
  expect(html).not.toMatch(/pointer-events-none(?![^"]*opacity)/)
})

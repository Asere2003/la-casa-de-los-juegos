import { describe, expect, it } from 'vitest'
import { validateContact } from '../validateContact'

const valid = { nombre: ' Ana ', email: ' ana@example.com ', asunto: 'otro', mensaje: '  <b>Hola</b>\n' }

describe('validateContact', () => {
  it('normaliza campos breves y conserva el contenido del mensaje', () => {
    expect(validateContact(valid)).toEqual({ nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: valid.mensaje })
  })

  it.each(['pedido', 'devolucion', 'producto', 'otro'])('acepta el asunto %s', asunto => {
    expect(validateContact({ ...valid, asunto })).not.toBeNull()
  })

  it('rechaza valores no textuales y cuerpos que no son objetos', () => {
    expect(validateContact(null)).toBeNull()
    expect(validateContact([])).toBeNull()
    expect(validateContact({ ...valid, nombre: 1 })).toBeNull()
  })
})

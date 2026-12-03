// Ejecutar EXCLUSIVAMENTE contra Supabase Desarrollo después de la migración.
// Requiere CONTACT_RATE_LIMIT_TEST_DEV_URL y CONTACT_RATE_LIMIT_TEST_DEV_SERVICE_KEY.
// Nunca imprimir los valores de entorno ni ejecutar contra Producción.
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'

if (process.env.CONTACT_RATE_LIMIT_RUN_INTEGRATION !== 'development') {
  throw new Error('Falta la confirmación explícita de entorno de Desarrollo')
}
const url = process.env.CONTACT_RATE_LIMIT_TEST_DEV_URL
const key = process.env.CONTACT_RATE_LIMIT_TEST_DEV_SERVICE_KEY
const expectedProjectRef = process.env.CONTACT_RATE_LIMIT_TEST_DEV_PROJECT_REF
if (!url || !key || !expectedProjectRef || new URL(url).hostname !== `${expectedProjectRef}.supabase.co`) {
  throw new Error('Configuración de Desarrollo ausente o URL de proyecto distinta')
}

const db = createClient(url, key)
const hash = randomBytes(32).toString('hex')
const results = await Promise.all(Array.from({ length: 8 }, () =>
  db.rpc('reserve_contact_quota', { p_ip_hash: hash })
))
for (const result of results) assert.equal(result.error, null)
const allowed = results.filter(result => result.data?.[0]?.allowed === true).length
assert.equal(allowed, 3, 'La RPC debe reservar exactamente tres plazas concurrentes')
console.log('Concurrencia: exactamente tres reservas permitidas')
// La limpieza horaria eliminará estos registros de prueba en 24 horas.

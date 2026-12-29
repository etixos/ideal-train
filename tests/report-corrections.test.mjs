// Run with Node 24 or newer. Resolve the same extensionless TypeScript imports as Vite.
import { registerHooks } from 'node:module';
registerHooks({resolve(name, context, next) {
  return next(name.startsWith('.') && !name.endsWith('.ts') ? name + '.ts' : name, context)
}})
const { SAMPLE_DAYS } = await import('../src/platforms/reportsDay.ts')
const { ticketsFor } = await import('../src/platforms/reports/tickets.ts')
const { applyFix, twinOf } = await import('../src/platforms/reports/fixes.ts')
import assert from 'node:assert/strict'
import test from 'node:test'
const { sums } = await import('../src/platforms/reports/model.ts')
const day = SAMPLE_DAYS['2026-12-18']
const tickets = ticketsFor(day)
const charge = tickets.find(t => t.kind === 'error' && twinOf(day,t))
const refund = twinOf(day,charge)
const pair = {what:'payment', paidWith:'Cancel With Refund', why:'Matched same-day refund'}
for (const undo of [charge, refund]) {
  test('Cancel pair and undo from ' + undo.kind, () => {
    const before = structuredClone(day)
    const fixed = applyFix(day, String(charge.no), pair)
    assert.equal(fixed.fixes[charge.no].with, String(refund.no))
    assert.equal(fixed.fixes[refund.no].with, String(charge.no))
    assert.equal(sums(fixed).short, sums(day).short)
    const restored = applyFix(fixed, String(undo.no), null)
    assert.deepEqual(restored.fixes, day.fixes)
    assert.deepEqual(sums(restored), sums(day))
    assert.deepEqual(restored.chargeList.map(c=>c.state), day.chargeList.map(c=>c.state))
    assert.deepEqual(day, before)
  })
}
test('Replace a cash refund without duplicating it, then undo', () => {
  const ticket = tickets.find(t => t.paid === 'Cash' && t.total > 0)
  const key = String(ticket.no)
  const first = applyFix(day, key, {what:'refund', why:'First'})
  const second = applyFix(first, key, {what:'refund', why:'Corrected note'})
  assert.equal(second.payments.length, day.payments.length + 1)
  assert.equal(second.payments.find(p=>p.id === 'fix-' + key).note, 'Corrected note')
  assert.deepEqual(sums(first),sums(second))
  const undone = applyFix(second, key, null)
  assert.deepEqual(undone.payments,day.payments)
  assert.deepEqual(sums(undone),sums(day))
})
test('Replace a partial void with a full void and restore the original day', () => {
  const ticket = tickets.find(t => t.paid === 'Cash' && t.lines.length > 1 && t.lines.every(l => l.dept && l.amount > 0))
  const key = String(ticket.no)
  const partial = applyFix(day, key, {what:'void', lines:[0], why:'One line'})
  const whole = {what:'void', why:'Entire sale'}
  const changed = applyFix(partial, key, whole)
  assert.notDeepEqual(partial.departments,day.departments)
  assert.deepEqual(sums(changed),sums(applyFix(day,key,whole)))
  const restored = applyFix(changed,key,null)
  assert.deepEqual(restored.departments,day.departments)
  assert.deepEqual(sums(restored),sums(day))
})

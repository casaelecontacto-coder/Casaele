/**
 * Tests: course information for the level pages — batches and site-wide prices.
 * Anyone can read; only admins can add, change or delete; bad input is refused.
 */
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import express from 'express'

const mocks = vi.hoisted(() => ({
  batchFind: vi.fn(),
  batchCreate: vi.fn(),
  batchUpdate: vi.fn(),
  batchDelete: vi.fn(),
  settingsFind: vi.fn(),
  settingsUpdate: vi.fn(),
  admin: { allow: true }
}))

vi.mock('../models/CourseInfo.js', () => ({
  SUB_LEVELS: ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1.1', 'B1.2', 'B2.1', 'B2.2', 'B2.3', 'C1.1', 'C1.2', 'C1.3'],
  BATCH_TYPES: ['Weekday', 'Weekend'],
  BATCH_STATUSES: ['Coming soon', 'Enrolling now', 'Full', 'In progress'],
  SETTINGS_DEFAULTS: { priceWeekday: 15999, priceWeekend: 17499, foundingPriceWeekday: 13999, foundingPriceWeekend: 15499, foundingOfferEnd: null, referralDiscount: 500, bookingDiscount: 1000, waitlistDiscount: 600, deleWaitlistDiscount: 999, delePriceA2: 4999, delePriceB1: 4299, delePriceB2: 4999, deleEarlyBirdDiscount: 400, deleStudyPartnerDiscount: 200 },
  CourseBatch: { find: mocks.batchFind, create: mocks.batchCreate, findByIdAndUpdate: mocks.batchUpdate, findByIdAndDelete: mocks.batchDelete },
  CourseSettings: { findOne: mocks.settingsFind, findOneAndUpdate: mocks.settingsUpdate }
}))
vi.mock('../middleware/superAdminAuth.js', () => ({
  verifyAdminAccess: (req, res, next) => (mocks.admin.allow ? next() : res.status(403).json({ message: 'Access denied' }))
}))

const { default: router } = await import('../routes/courseInfoRoutes.js')
const app = express()
app.set('isDbConnected', true)
app.use(express.json())
app.use('/api/course-info', router)
const server = app.listen(0)
const base = `http://127.0.0.1:${server.address().port}/api/course-info`
afterAll(() => server.close())

const lean = (v) => ({ lean: () => Promise.resolve(v) })
const send = (path, method, body) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, body: await r.json() }))
const ID = '64b7f0c2a1b2c3d4e5f60718'
const batch = (over = {}) => ({ subLevel: 'A1.1', batchType: 'Weekday', status: 'Enrolling now', startDate: '2027-01-12', endDate: '2027-03-20', days: ' Mon, Wed, Fri ', timeIst: '7:00 to 9:00 pm', applyBy: '2027-01-05', ...over })

beforeEach(() => {
  Object.values(mocks).forEach((m) => typeof m === 'function' && m.mockReset())
  mocks.admin.allow = true
})

describe('GET /api/course-info', () => {
  it('returns default prices when none are saved, and batches in level then date order', async () => {
    mocks.settingsFind.mockReturnValue(lean(null))
    mocks.batchFind.mockReturnValue(lean([
      { _id: 'b3', subLevel: 'A1.2', batchType: 'Weekday', status: 'Coming soon', startDate: new Date('2027-01-01') },
      { _id: 'b2', subLevel: 'A1.1', batchType: 'Weekend', status: 'Coming soon', startDate: new Date('2027-02-06') },
      { _id: 'b1', subLevel: 'A1.1', batchType: 'Weekday', status: 'Enrolling now', startDate: new Date('2027-01-12'), applyBy: new Date('2027-01-05') },
    ]))
    const { status, body } = await send('', 'GET')
    expect(status).toBe(200)
    expect(body.settings.priceWeekday).toBe(15999)
    expect(body.settings.foundingOfferEnd).toBe('')
    expect(body.settings.delePriceB1).toBe(4299)
    expect(body.settings.delePriceB2).toBe(4999)
    expect(body.batches.map((b) => b.id)).toEqual(['b1', 'b2', 'b3'])
    expect(body.batches[0].startDate).toBe('2027-01-12')
    expect(body.batches[0].applyBy).toBe('2027-01-05')
    expect(body.batches[0].endDate).toBe('')
  })
})

describe('batches', () => {
  it('creates a batch with trimmed text and real dates', async () => {
    mocks.batchCreate.mockImplementation((v) => Promise.resolve({ _id: ID, ...v }))
    const { status, body } = await send('/batches', 'POST', { ...batch(), isAdmin: true })
    expect(status).toBe(201)
    const saved = mocks.batchCreate.mock.calls[0][0]
    expect(saved).not.toHaveProperty('isAdmin')
    expect(saved.days).toBe('Mon, Wed, Fri')
    expect(saved.startDate.toISOString()).toBe('2027-01-12T00:00:00.000Z')
    expect(body.id).toBe(ID)
    expect(body.endDate).toBe('2027-03-20')
  })

  it('allows dates to be left empty (a batch that is coming soon)', async () => {
    mocks.batchCreate.mockImplementation((v) => Promise.resolve({ _id: ID, ...v }))
    const { status } = await send('/batches', 'POST', batch({ status: 'Coming soon', startDate: '', endDate: '', applyBy: '' }))
    expect(status).toBe(201)
    expect(mocks.batchCreate.mock.calls[0][0].startDate).toBeNull()
  })

  it.each([
    ['an unknown level', { subLevel: 'D1.1' }],
    ['an unknown batch type', { batchType: 'Evening' }],
    ['an unknown status', { status: 'Open' }],
    ['a date that is not a date', { startDate: '12 Jan 2027' }],
    ['an end date before the start', { endDate: '2027-01-01' }],
  ])('refuses %s', async (_, over) => {
    const { status } = await send('/batches', 'POST', batch(over))
    expect(status).toBe(400)
    expect(mocks.batchCreate).not.toHaveBeenCalled()
  })

  it('updates and deletes a batch by id', async () => {
    mocks.batchUpdate.mockImplementation((id, upd) => lean({ _id: id, ...upd.$set }))
    const up = await send(`/batches/${ID}`, 'PUT', batch({ status: 'Full' }))
    expect(up.status).toBe(200)
    expect(up.body.status).toBe('Full')
    mocks.batchDelete.mockReturnValue(lean({ _id: ID }))
    const del = await send(`/batches/${ID}`, 'DELETE')
    expect(del.status).toBe(200)
  })

  it('answers 404 for a batch that does not exist', async () => {
    mocks.batchDelete.mockReturnValue(lean(null))
    expect((await send(`/batches/${ID}`, 'DELETE')).status).toBe(404)
    expect((await send('/batches/not-an-id', 'DELETE')).status).toBe(404)
  })

  it('refuses anyone who is not an admin', async () => {
    mocks.admin.allow = false
    expect((await send('/batches', 'POST', batch())).status).toBe(403)
    expect((await send(`/batches/${ID}`, 'DELETE')).status).toBe(403)
    expect(mocks.batchCreate).not.toHaveBeenCalled()
    expect(mocks.batchDelete).not.toHaveBeenCalled()
  })
})

describe('PUT /api/course-info/settings', () => {
  const prices = { priceWeekday: '15999', priceWeekend: 17499, foundingPriceWeekday: 13999, foundingPriceWeekend: 15499, foundingOfferEnd: '2027-01-31', referralDiscount: 500 }

  it('saves the six prices', async () => {
    mocks.settingsUpdate.mockImplementation((q, upd) => lean({ key: 'main', ...upd.$set }))
    const { status, body } = await send('/settings', 'PUT', prices)
    expect(status).toBe(200)
    expect(mocks.settingsUpdate.mock.calls[0][1].$set.priceWeekday).toBe(15999)
    expect(body.foundingOfferEnd).toBe('2027-01-31')
  })

  it('saves the DELE prices and offers too', async () => {
    mocks.settingsUpdate.mockImplementation((q, upd) => lean({ key: 'main', ...upd.$set }))
    const { status, body } = await send('/settings', 'PUT', { ...prices, delePriceA2: 4999, delePriceB1: '4299', delePriceB2: 4999, deleEarlyBirdDiscount: 400, deleStudyPartnerDiscount: 200, deleWaitlistDiscount: 999, bookingDiscount: 1000 })
    expect(status).toBe(200)
    expect(body.delePriceB1).toBe(4299)
    expect(body.bookingDiscount).toBe(1000)
  })

  it('keeps the saved value of a field the form did not send', async () => {
    mocks.settingsUpdate.mockImplementation((q, upd) => lean({ key: 'main', ...upd.$set }))
    await send('/settings', 'PUT', prices)
    expect('delePriceB1' in mocks.settingsUpdate.mock.calls[0][1].$set).toBe(false)
  })

  it('refuses a price that is not a number', async () => {
    const { status } = await send('/settings', 'PUT', { ...prices, priceWeekend: 'lots' })
    expect(status).toBe(400)
    expect(mocks.settingsUpdate).not.toHaveBeenCalled()
  })

  it('refuses anyone who is not an admin', async () => {
    mocks.admin.allow = false
    expect((await send('/settings', 'PUT', prices)).status).toBe(403)
  })
})

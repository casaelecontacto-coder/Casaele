/**
 * Tests: course information (the "Populated from backend" dates on course pages).
 * Public read always lists every sub-level; only admins can save, and only known fields.
 */
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import express from 'express'

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  findOneAndUpdate: vi.fn(),
  admin: { allow: true }
}))

vi.mock('../models/CourseInfo.js', () => ({
  COURSE_INFO_LEVELS: ['A1.1', 'A1.2', 'A2.1', 'A2.2'],
  COURSE_INFO_FIELDS: ['published', 'updated', 'registrationDates', 'reviewPeriod', 'admissionResults', 'startEndDates', 'timings'],
  default: { find: mocks.find, findOneAndUpdate: mocks.findOneAndUpdate }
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
const put = (level, body) =>
  fetch(`${base}/${encodeURIComponent(level)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, body: await r.json() }))

beforeEach(() => {
  mocks.find.mockReset()
  mocks.findOneAndUpdate.mockReset()
  mocks.admin.allow = true
})

describe('GET /api/course-info', () => {
  it('lists all four sub-levels in order, with empty values for anything not saved', async () => {
    mocks.find.mockReturnValue(lean([{ level: 'A1.2', registrationDates: '1–20 January 2027', updatedAt: '2026-12-12T00:00:00.000Z' }]))
    const res = await fetch(base).then((r) => r.json())
    expect(res.map((r) => r.level)).toEqual(['A1.1', 'A1.2', 'A2.1', 'A2.2'])
    expect(res[0].registrationDates).toBe('')
    expect(res[1].registrationDates).toBe('1–20 January 2027')
    expect(res[1].savedAt).toBe('2026-12-12T00:00:00.000Z')
  })
})

describe('PUT /api/course-info/:level', () => {
  it('saves only the known fields, trimmed', async () => {
    mocks.findOneAndUpdate.mockImplementation((q, upd) => lean({ level: q.level, ...upd.$set }))
    const { status, body } = await put('A1.1', { published: '  10 December 2026 ', startEndDates: 'Weekday: 2 Feb – 10 Apr 2027', timings: ' Mon, Wed, Fri · 7–9 pm IST ', isAdmin: true })
    expect(status).toBe(200)
    const [query, update, opts] = mocks.findOneAndUpdate.mock.calls[0]
    expect(query).toEqual({ level: 'A1.1' })
    expect(update.$set).not.toHaveProperty('isAdmin')
    expect(update.$set.published).toBe('10 December 2026')
    expect(update.$set.updated).toBe('')
    expect(update.$set.timings).toBe('Mon, Wed, Fri · 7–9 pm IST')
    expect(opts.upsert).toBe(true)
    expect(body.startEndDates).toBe('Weekday: 2 Feb – 10 Apr 2027')
  })

  it('rejects an unknown level', async () => {
    const { status } = await put('B9.9', { published: 'x' })
    expect(status).toBe(400)
    expect(mocks.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it('refuses anyone who is not an admin', async () => {
    mocks.admin.allow = false
    const { status } = await put('A1.1', { published: 'x' })
    expect(status).toBe(403)
    expect(mocks.findOneAndUpdate).not.toHaveBeenCalled()
  })
})

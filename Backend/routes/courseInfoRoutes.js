import express from 'express'
import mongoose from 'mongoose'
import {
  CourseBatch, CourseSettings,
  SUB_LEVELS, BATCH_TYPES, BATCH_STATUSES, SETTINGS_DEFAULTS,
} from '../models/CourseInfo.js'
import { verifyAdminAccess } from '../middleware/superAdminAuth.js'

const router = express.Router()

const dbReady = (req, res) => {
  if (req.app.get('isDbConnected')) return true
  res.status(503).json({ message: 'Service Unavailable: MongoDB not connected' })
  return false
}

// "2027-01-12" (from a date input) or an ISO string -> Date at UTC midnight; "" -> null; bad -> undefined
function toDate(v) {
  if (v === null || v === undefined || v === '') return null
  const s = String(v).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined
  const d = new Date(s + 'T00:00:00.000Z')
  return isNaN(d) ? undefined : d
}
const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
const text = (v, max = 80) => String(v ?? '').trim().slice(0, max)

const pickBatch = (b) => ({
  id: String(b._id),
  subLevel: b.subLevel,
  batchType: b.batchType,
  status: b.status,
  startDate: ymd(b.startDate),
  endDate: ymd(b.endDate),
  days: b.days || '',
  timeIst: b.timeIst || '',
  applyBy: ymd(b.applyBy),
  updatedAt: b.updatedAt || null,
})
const pickSettings = (s) => {
  const out = {}
  Object.keys(SETTINGS_DEFAULTS).forEach((k) => {
    const v = s && s[k] !== undefined && s[k] !== null ? s[k] : SETTINGS_DEFAULTS[k]
    out[k] = k === 'foundingOfferEnd' ? ymd(v) : v
  })
  out.updatedAt = (s && s.updatedAt) || null
  return out
}

// Validates a batch body; returns { value } or { error }
function readBatch(body = {}) {
  const value = {
    subLevel: text(body.subLevel, 10),
    batchType: text(body.batchType, 10),
    status: text(body.status, 20),
    days: text(body.days),
    timeIst: text(body.timeIst),
  }
  if (!SUB_LEVELS.includes(value.subLevel)) return { error: 'Unknown level' }
  if (!BATCH_TYPES.includes(value.batchType)) return { error: 'Batch type must be Weekday or Weekend' }
  if (!BATCH_STATUSES.includes(value.status)) return { error: 'Unknown status' }
  for (const k of ['startDate', 'endDate', 'applyBy']) {
    const d = toDate(body[k])
    if (d === undefined) return { error: `${k} must be a date (YYYY-MM-DD)` }
    value[k] = d
  }
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    return { error: 'The end date is before the start date' }
  }
  return { value }
}

// Public: prices and every batch, sorted by level then start date.
// The level pages decide which batches to show.
router.get('/', async (req, res) => {
  try {
    if (!dbReady(req, res)) return
    const [settings, batches] = await Promise.all([
      CourseSettings.findOne({ key: 'main' }).lean(),
      CourseBatch.find({}).lean(),
    ])
    const order = (b) => SUB_LEVELS.indexOf(b.subLevel)
    batches.sort((a, b) => order(a) - order(b) || (a.startDate || 0) - (b.startDate || 0))
    res.json({ settings: pickSettings(settings), batches: batches.map(pickBatch) })
  } catch (error) {
    console.error('Error fetching course info:', error)
    res.status(500).json({ message: 'Failed to fetch course information' })
  }
})

// Admin: site-wide prices
router.put('/settings', verifyAdminAccess, async (req, res) => {
  try {
    if (!dbReady(req, res)) return
    const body = req.body || {}
    const update = {}
    for (const k of Object.keys(SETTINGS_DEFAULTS)) {
      if (!(k in body)) continue // a field the form didn't send keeps its saved value
      if (k === 'foundingOfferEnd') {
        const d = toDate(body[k])
        if (d === undefined) return res.status(400).json({ message: 'Founding offer end must be a date (YYYY-MM-DD)' })
        update[k] = d
      } else {
        const n = Number(body[k])
        if (body[k] === '' || body[k] === null || !Number.isFinite(n) || n < 0) {
          return res.status(400).json({ message: `${k} must be a number` })
        }
        update[k] = Math.round(n)
      }
    }
    const doc = await CourseSettings.findOneAndUpdate(
      { key: 'main' }, { $set: update, $setOnInsert: { key: 'main' } },
      { new: true, upsert: true, runValidators: true }
    ).lean()
    res.json(pickSettings(doc))
  } catch (error) {
    console.error('Error saving course settings:', error)
    res.status(500).json({ message: 'Failed to save prices' })
  }
})

// Admin: batches
router.post('/batches', verifyAdminAccess, async (req, res) => {
  try {
    if (!dbReady(req, res)) return
    const { value, error } = readBatch(req.body)
    if (error) return res.status(400).json({ message: error })
    const doc = await CourseBatch.create(value)
    res.status(201).json(pickBatch(doc.toObject ? doc.toObject() : doc))
  } catch (error) {
    console.error('Error creating batch:', error)
    res.status(500).json({ message: 'Failed to create batch' })
  }
})

router.put('/batches/:id', verifyAdminAccess, async (req, res) => {
  try {
    if (!dbReady(req, res)) return
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Batch not found' })
    const { value, error } = readBatch(req.body)
    if (error) return res.status(400).json({ message: error })
    const doc = await CourseBatch.findByIdAndUpdate(req.params.id, { $set: value }, { new: true, runValidators: true }).lean()
    if (!doc) return res.status(404).json({ message: 'Batch not found' })
    res.json(pickBatch(doc))
  } catch (error) {
    console.error('Error saving batch:', error)
    res.status(500).json({ message: 'Failed to save batch' })
  }
})

router.delete('/batches/:id', verifyAdminAccess, async (req, res) => {
  try {
    if (!dbReady(req, res)) return
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Batch not found' })
    const doc = await CourseBatch.findByIdAndDelete(req.params.id).lean()
    if (!doc) return res.status(404).json({ message: 'Batch not found' })
    res.json({ ok: true })
  } catch (error) {
    console.error('Error deleting batch:', error)
    res.status(500).json({ message: 'Failed to delete batch' })
  }
})

export default router

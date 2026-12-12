import express from 'express'
import CourseInfo, { COURSE_INFO_LEVELS, COURSE_INFO_FIELDS } from '../models/CourseInfo.js'
import { verifyAdminAccess } from '../middleware/superAdminAuth.js'

const router = express.Router()

const pick = (doc) => {
  const out = { level: doc.level }
  COURSE_INFO_FIELDS.forEach((f) => { out[f] = doc[f] || '' })
  if (doc.updatedAt) out.savedAt = doc.updatedAt
  return out
}

// Public: every sub-level, always in A1.1 → A2.2 order, with empty values
// for anything not filled in yet (the course pages show a placeholder).
router.get('/', async (req, res) => {
  try {
    if (!req.app.get('isDbConnected')) {
      return res.status(503).json({ message: 'Service Unavailable: MongoDB not connected' })
    }
    const docs = await CourseInfo.find({}).lean()
    const byLevel = Object.fromEntries(docs.map((d) => [d.level, d]))
    res.json(COURSE_INFO_LEVELS.map((level) => pick(byLevel[level] || { level })))
  } catch (error) {
    console.error('Error fetching course info:', error)
    res.status(500).json({ message: 'Failed to fetch course information' })
  }
})

// Admin: save one sub-level's details (creates the record the first time)
router.put('/:level', verifyAdminAccess, async (req, res) => {
  try {
    const level = String(req.params.level || '')
    if (!COURSE_INFO_LEVELS.includes(level)) {
      return res.status(400).json({ message: 'Unknown level' })
    }
    const body = req.body || {}
    const update = {}
    COURSE_INFO_FIELDS.forEach((f) => { update[f] = String(body[f] ?? '').trim().slice(0, 300) })
    const doc = await CourseInfo.findOneAndUpdate(
      { level },
      { $set: update, $setOnInsert: { level } },
      { new: true, upsert: true, runValidators: true }
    ).lean()
    res.json(pick(doc))
  } catch (error) {
    console.error('Error saving course info:', error)
    res.status(500).json({ message: 'Failed to save course information' })
  }
})

export default router

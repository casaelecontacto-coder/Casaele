import crypto from 'crypto'
import express from 'express'
import mongoose from 'mongoose'
import ChapterComment from '../models/ChapterComment.js'
import Material from '../models/Material.js'
import { auth } from '../config/firebaseAdmin.js'
import { verifyVerifiedAdmin } from '../middleware/auth.js'

const router = express.Router()

const MAX_TEXT = 2000
const MAX_NAME = 60
// Posting limit per user: at most this many comments in this window.
const RATE_LIMIT_COUNT = 5
const RATE_LIMIT_WINDOW_MS = 60 * 1000
// Guests (no account) get a tighter limit, counted per IP.
const GUEST_RATE_LIMIT_COUNT = 3

// Public lists only show approved comments. `$ne: false` also matches comments
// from before approval existed, which have no `approved` field.
const VISIBLE = { approved: { $ne: false } }

// The client IP, hashed so it is never stored as-is. On Render the real
// client address is the last entry the proxy appended to X-Forwarded-For.
function ipHashOf(req) {
  const fwd = (req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean)
  const ip = fwd[fwd.length - 1] || req.socket?.remoteAddress || ''
  const salt = process.env.COMMENT_IP_SALT || process.env.JWT_SECRET || 'casaele-comments'
  return crypto.createHash('sha256').update(salt + '|' + ip).digest('hex').slice(0, 32)
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Verifies a Bearer token if there is one. Returns the decoded token, or null
// for "not logged in" (missing/invalid token) — used where login is optional.
async function optionalUser(req) {
  const [scheme, token] = (req.headers.authorization || '').split(' ')
  if (scheme !== 'Bearer' || !token || !auth) return null
  try {
    return await auth.verifyIdToken(token)
  } catch {
    return null
  }
}

// Same admin definition as verifyVerifiedAdmin (super admin email, or a
// verified Admin document), but as a yes/no instead of a 403.
async function isAdminUser(decoded) {
  const email = (decoded?.email || '').trim().toLowerCase()
  if (!email) return false
  const superAdmin = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase()
  if (superAdmin && email === superAdmin) return true

  const { getCachedAdmin, setCachedAdmin } = await import('../middleware/adminCache.js')
  let admin = getCachedAdmin(email)
  if (admin === null || admin === undefined) {
    const Admin = (await import('../models/Admin.js')).default
    admin = await Admin.findOne({ email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') }, verified: true })
    setCachedAdmin(email, admin || false)
  }
  return !!admin
}

async function findMaterial(idOrSlug) {
  if (!idOrSlug || typeof idOrSlug !== 'string') return null
  if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
    const byId = await Material.findById(idOrSlug).select('_id')
    if (byId) return byId
  }
  return Material.findOne({ slug: idOrSlug }).select('_id')
}

function displayName(decoded) {
  const raw = decoded.name || (decoded.email ? decoded.email.split('@')[0] : '') || 'Learner'
  return raw.trim().slice(0, MAX_NAME) || 'Learner'
}

const httpsOrEmpty = (url) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : '')

const toPublic = (c, viewerUid) => ({
  _id: c._id,
  parent: c.parent || null,
  name: c.name,
  photoUrl: c.photoUrl || '',
  replyToName: c.replyToName || '',
  text: c.text,
  pinned: !!c.pinned,
  isTeam: !!c.isTeam,
  pending: c.approved === false,
  createdAt: c.createdAt,
  mine: !!viewerUid && c.uid === viewerUid,
})

// GET /api/chapter-comments?material=<id or slug>
// Public: approved comments only. If a valid Bearer token is sent, each comment
// carries `mine`, the viewer also sees their own comments still waiting for
// approval, and admins see every waiting comment (so they can approve or reply
// from the chapter itself).
router.get('/', async (req, res) => {
  try {
    const material = await findMaterial(req.query.material)
    if (!material) return res.status(404).json({ message: 'Chapter not found' })

    const viewer = await optionalUser(req)
    const canModerate = viewer ? await isAdminUser(viewer) : false
    const filter = { material: material._id }
    if (!canModerate) {
      filter.$or = viewer ? [VISIBLE, { uid: viewer.uid }] : [VISIBLE]
    }
    const comments = await ChapterComment.find(filter).sort({ createdAt: 1 })
    res.json({
      comments: comments.map((c) => toPublic(c, viewer?.uid)),
      canModerate,
    })
  } catch (e) {
    console.error('Error fetching chapter comments:', e)
    res.status(500).json({ message: 'Failed to load comments' })
  }
})

// POST /api/chapter-comments  { material, text, parent?, name? }
// Anyone can post. Logged-in learners post under their account name; guests
// must give a name. Comments from non-admins wait for approval before the
// public sees them. Comments from admins are published at once and marked as
// the Casa de ELE team; an admin replying to a waiting comment approves it.
// `website` is a hidden honeypot field: bots fill it, people never see it.
router.post('/', async (req, res) => {
  try {
    const user = await optionalUser(req)
    const isTeam = user ? await isAdminUser(user) : false

    if (typeof req.body?.website === 'string' && req.body.website.trim()) {
      // Pretend it worked so the bot moves on.
      return res.status(201).json({ _id: 'ok', parent: null, name: '', text: '', pending: true, createdAt: new Date(), mine: false })
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    if (!text) return res.status(400).json({ message: 'Write something first.' })
    if (text.length > MAX_TEXT) return res.status(400).json({ message: `Comments can be up to ${MAX_TEXT} characters.` })

    let guestName = ''
    if (!user) {
      guestName = typeof req.body?.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME) : ''
      if (!guestName) return res.status(400).json({ message: 'Please add your name.' })
    }

    const material = await findMaterial(req.body?.material)
    if (!material) return res.status(404).json({ message: 'Chapter not found' })

    const ipHash = user ? '' : ipHashOf(req)
    const recent = await ChapterComment.countDocuments({
      ...(user ? { uid: user.uid } : { ipHash }),
      createdAt: { $gte: new Date(Date.now() - RATE_LIMIT_WINDOW_MS) },
    })
    if (recent >= (user ? RATE_LIMIT_COUNT : GUEST_RATE_LIMIT_COUNT)) {
      return res.status(429).json({ message: 'You are commenting too fast — wait a minute and try again.' })
    }

    let parent = null
    let replyToName = ''
    if (req.body?.parent) {
      if (!mongoose.Types.ObjectId.isValid(req.body.parent)) return res.status(400).json({ message: 'Invalid reply target' })
      const target = await ChapterComment.findById(req.body.parent)
      if (!target || String(target.material) !== String(material._id)) {
        return res.status(404).json({ message: 'The comment you are replying to no longer exists.' })
      }
      // Only admins can see (and so answer) a comment that isn't approved yet.
      if (target.approved === false && !isTeam) {
        return res.status(404).json({ message: 'The comment you are replying to no longer exists.' })
      }
      // Keep threads one level deep: a reply to a reply hangs off the same root.
      parent = target.parent || target._id
      if (target.parent) replyToName = target.name
      // The team answering a waiting comment publishes it (and its root).
      if (isTeam) {
        await ChapterComment.updateMany({ _id: { $in: [target._id, parent] }, approved: false }, { $set: { approved: true } })
      }
    }

    const created = await ChapterComment.create({
      material: material._id,
      parent,
      uid: user ? user.uid : '',
      ipHash,
      name: user ? displayName(user) : guestName,
      photoUrl: user ? httpsOrEmpty(user.picture) : '',
      replyToName,
      text,
      approved: isTeam,
      isTeam,
    })
    res.status(201).json(toPublic(created, user?.uid))
  } catch (e) {
    console.error('Error posting chapter comment:', e)
    res.status(500).json({ message: 'Failed to post comment' })
  }
})

// GET /api/chapter-comments/admin/all
// Admin panel: every comment on every chapter, newest first, with the chapter
// it belongs to. Defined before the /:id routes so "admin" isn't read as an id.
router.get('/admin/all', verifyVerifiedAdmin, async (req, res) => {
  try {
    const comments = await ChapterComment.find({})
      .sort({ createdAt: -1 })
      .limit(2000)
      .populate('material', 'title slug level')
      .lean()
    res.json({
      comments: comments.map((c) => ({
        _id: c._id,
        parent: c.parent || null,
        name: c.name,
        photoUrl: c.photoUrl || '',
        replyToName: c.replyToName || '',
        text: c.text,
        pinned: !!c.pinned,
        approved: c.approved !== false,
        isTeam: !!c.isTeam,
        guest: !c.uid,
        createdAt: c.createdAt,
        chapter: c.material ? { _id: c.material._id, title: c.material.title, slug: c.material.slug, level: c.material.level } : null,
      })),
    })
  } catch (e) {
    console.error('Error listing chapter comments for admin:', e)
    res.status(500).json({ message: 'Failed to load comments' })
  }
})

// POST /api/chapter-comments/admin/reply  { parent, text }
// Admin panel: reply to a comment as the Casa de ELE team. Published at once,
// and publishes the comment being answered if it was still waiting.
router.post('/admin/reply', verifyVerifiedAdmin, async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    if (!text) return res.status(400).json({ message: 'Write something first.' })
    if (text.length > MAX_TEXT) return res.status(400).json({ message: `Comments can be up to ${MAX_TEXT} characters.` })
    if (!mongoose.Types.ObjectId.isValid(req.body?.parent)) return res.status(400).json({ message: 'Invalid reply target' })

    const target = await ChapterComment.findById(req.body.parent)
    if (!target) return res.status(404).json({ message: 'The comment you are replying to no longer exists.' })
    const root = target.parent || target._id
    await ChapterComment.updateMany({ _id: { $in: [target._id, root] }, approved: false }, { $set: { approved: true } })

    const created = await ChapterComment.create({
      material: target.material,
      parent: root,
      uid: req.user?.uid || '',
      name: displayName(req.user || {}),
      photoUrl: httpsOrEmpty(req.user?.picture),
      replyToName: target.parent ? target.name : '',
      text,
      approved: true,
      isTeam: true,
    })
    res.status(201).json({ ...toPublic(created), approved: true, guest: false, chapter: null })
  } catch (e) {
    console.error('Error posting admin reply:', e)
    res.status(500).json({ message: 'Failed to post reply' })
  }
})

// PATCH /api/chapter-comments/:id  { approved?, text? }
// Admin only: approve / unpublish a comment, or correct its text before (or
// after) it goes live.
router.patch('/:id', verifyVerifiedAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid comment id' })
    const comment = await ChapterComment.findById(req.params.id)
    if (!comment) return res.status(404).json({ message: 'Comment not found' })

    if (req.body?.approved !== undefined) {
      if (typeof req.body.approved !== 'boolean') return res.status(400).json({ message: 'approved must be true or false' })
      comment.approved = req.body.approved
      if (!comment.approved) comment.pinned = false
    }
    if (req.body?.text !== undefined) {
      const text = typeof req.body.text === 'string' ? req.body.text.trim() : ''
      if (!text) return res.status(400).json({ message: 'A comment can’t be empty.' })
      if (text.length > MAX_TEXT) return res.status(400).json({ message: `Comments can be up to ${MAX_TEXT} characters.` })
      comment.text = text
    }
    await comment.save()
    // Approving a reply also approves the comment it hangs off, so it shows.
    if (comment.approved && comment.parent) {
      await ChapterComment.updateMany({ _id: comment.parent, approved: false }, { $set: { approved: true } })
    }
    res.json({ _id: comment._id, approved: comment.approved !== false, text: comment.text, pinned: !!comment.pinned })
  } catch (e) {
    console.error('Error updating chapter comment:', e)
    res.status(500).json({ message: 'Failed to update comment' })
  }
})

// PATCH /api/chapter-comments/:id/pin  { pinned: boolean }
// Admin only. Only top-level comments can be pinned, and a chapter has at most
// one pinned comment — pinning one unpins whichever was pinned before.
router.patch('/:id/pin', verifyVerifiedAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid comment id' })
    if (typeof req.body?.pinned !== 'boolean') return res.status(400).json({ message: 'pinned (boolean) is required' })

    const comment = await ChapterComment.findById(req.params.id)
    if (!comment) return res.status(404).json({ message: 'Comment not found' })
    if (comment.parent) return res.status(400).json({ message: 'Only top-level comments can be pinned.' })

    if (req.body.pinned) {
      comment.approved = true // pinning a waiting comment publishes it
      await ChapterComment.updateMany({ material: comment.material, pinned: true, _id: { $ne: comment._id } }, { $set: { pinned: false } })
    }
    comment.pinned = req.body.pinned
    await comment.save()
    res.json({ _id: comment._id, pinned: comment.pinned })
  } catch (e) {
    console.error('Error pinning chapter comment:', e)
    res.status(500).json({ message: 'Failed to update comment' })
  }
})

// DELETE /api/chapter-comments/:id
// The author or an admin. Deleting a top-level comment deletes its replies.
router.delete('/:id', async (req, res) => {
  try {
    const user = await optionalUser(req)
    if (!user) return res.status(401).json({ message: 'Please log in.' })
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid comment id' })

    const comment = await ChapterComment.findById(req.params.id)
    if (!comment) return res.status(404).json({ message: 'Comment not found' })

    if (!(comment.uid && comment.uid === user.uid) && !(await isAdminUser(user))) {
      return res.status(403).json({ message: 'You can only delete your own comments.' })
    }

    const replies = await ChapterComment.find({ parent: comment._id }).select('_id')
    const ids = [comment._id, ...replies.map((r) => r._id)]
    await ChapterComment.deleteMany({ _id: { $in: ids } })
    res.json({ success: true, deletedIds: ids })
  } catch (e) {
    console.error('Error deleting chapter comment:', e)
    res.status(500).json({ message: 'Failed to delete comment' })
  }
})

export default router

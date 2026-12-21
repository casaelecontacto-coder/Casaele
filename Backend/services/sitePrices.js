import mongoose from 'mongoose'
import { CourseSettings, SETTINGS_DEFAULTS } from '../models/CourseInfo.js'

// The prices saved in the admin (Prices tab), with the defaults for anything not saved yet.
// Without a database connection it answers with the defaults instead of waiting.
export async function getSitePrices() {
  let saved = null
  if (mongoose.connection.readyState === 1) {
    try { saved = await CourseSettings.findOne({ key: 'main' }).lean() } catch (e) { saved = null }
  }
  const out = {}
  for (const k of Object.keys(SETTINGS_DEFAULTS)) {
    out[k] = saved && saved[k] !== undefined && saved[k] !== null ? saved[k] : SETTINGS_DEFAULTS[k]
  }
  return out
}

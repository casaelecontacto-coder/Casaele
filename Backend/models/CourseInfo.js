import mongoose from 'mongoose'

// The course details the course spec marks "Populated from backend":
// one record per sub-level (A1.1, A1.2, A2.1, A2.2). Values are free text
// ("10 January 2027", "1–20 January 2027") so the team can write dates and
// ranges the way they want them read. An empty value shows a placeholder on
// the public course page.
export const COURSE_INFO_LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2']
export const COURSE_INFO_FIELDS = ['published', 'updated', 'registrationDates', 'reviewPeriod', 'admissionResults', 'startEndDates', 'timings']

const courseInfoSchema = new mongoose.Schema({
  level: { type: String, required: true, unique: true, enum: COURSE_INFO_LEVELS },
  published: { type: String, default: '' },
  updated: { type: String, default: '' },
  registrationDates: { type: String, default: '' },
  reviewPeriod: { type: String, default: '' },
  admissionResults: { type: String, default: '' },
  startEndDates: { type: String, default: '' },
  timings: { type: String, default: '' },
}, { timestamps: true })

export default mongoose.models.CourseInfo || mongoose.model('CourseInfo', courseInfoSchema)

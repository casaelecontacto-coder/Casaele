import mongoose from 'mongoose'

// Course information for the public level pages (A1.1 to C1.3), as laid out
// in the course page copy: one record per batch, plus one record of
// site-wide prices. Everything else on a level page is fixed text.
export const SUB_LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1.1', 'B1.2', 'B2.1', 'B2.2', 'B2.3', 'C1.1', 'C1.2', 'C1.3']
export const BATCH_TYPES = ['Weekday', 'Weekend']
export const BATCH_STATUSES = ['Coming soon', 'Enrolling now', 'Full', 'In progress']

const batchSchema = new mongoose.Schema({
  subLevel: { type: String, required: true, enum: SUB_LEVELS },
  batchType: { type: String, required: true, enum: BATCH_TYPES },
  status: { type: String, required: true, enum: BATCH_STATUSES, default: 'Coming soon' },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  days: { type: String, default: '' },      // e.g. "Mon, Wed, Fri"
  timeIst: { type: String, default: '' },   // e.g. "7:00 to 9:00 pm"
  applyBy: { type: Date, default: null },   // last day to apply and pay
}, { timestamps: true })

// Prices in whole rupees, taxes included. A single record, key "main".
export const SETTINGS_DEFAULTS = {
  priceWeekday: 15999,
  priceWeekend: 17499,
  foundingPriceWeekday: 13999,
  foundingPriceWeekend: 15499,
  foundingOfferEnd: null,   // the founding price hides itself after this date
  referralDiscount: 500,
  bookingDiscount: 1000,
  waitlistDiscount: 600,         // waitlist-only discount on a group course         // "Book classes now & save ₹1,000" on the home page
  deleWaitlistDiscount: 999,     // waitlist-only discount on DELE exam preparation
  delePriceA2: 4999,             // DELE exam preparation, per course
  delePriceB1: 4299,
  delePriceB2: 4999,
  deleEarlyBirdDiscount: 400,    // first 3 enrolments
  deleStudyPartnerDiscount: 200, // each, when two enrol together
  consultation30: 549,           // 1:1 intro call, 30 minutes (what the payment link charges)
  consultation60: 999,           // 1:1 intro call, 60 minutes
  clubLowerMonthly: 2200, clubLowerBimonthly: 4200, clubLowerFourmonth: 8000,      // Conversation Club, INR (charged)
  clubHigherMonthly: 2400, clubHigherBimonthly: 4480, clubHigherFourmonth: 8480,
  clubLowerMonthlyUsd: 27, clubLowerBimonthlyUsd: 52, clubLowerFourmonthUsd: 99,   // shown beside the INR price
  clubHigherMonthlyUsd: 30, clubHigherBimonthlyUsd: 55, clubHigherFourmonthUsd: 105,
}
const settingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'main' },
  priceWeekday: { type: Number, min: 0 },
  priceWeekend: { type: Number, min: 0 },
  foundingPriceWeekday: { type: Number, min: 0 },
  foundingPriceWeekend: { type: Number, min: 0 },
  foundingOfferEnd: { type: Date, default: null },
  referralDiscount: { type: Number, min: 0 },
  bookingDiscount: { type: Number, min: 0 },
  waitlistDiscount: { type: Number, min: 0 },
  deleWaitlistDiscount: { type: Number, min: 0 },
  delePriceA2: { type: Number, min: 0 },
  delePriceB1: { type: Number, min: 0 },
  delePriceB2: { type: Number, min: 0 },
  deleEarlyBirdDiscount: { type: Number, min: 0 },
  deleStudyPartnerDiscount: { type: Number, min: 0 },
  consultation30: { type: Number, min: 0 },
  consultation60: { type: Number, min: 0 },
  clubLowerMonthly: { type: Number, min: 0 }, clubLowerBimonthly: { type: Number, min: 0 }, clubLowerFourmonth: { type: Number, min: 0 },
  clubHigherMonthly: { type: Number, min: 0 }, clubHigherBimonthly: { type: Number, min: 0 }, clubHigherFourmonth: { type: Number, min: 0 },
  clubLowerMonthlyUsd: { type: Number, min: 0 }, clubLowerBimonthlyUsd: { type: Number, min: 0 }, clubLowerFourmonthUsd: { type: Number, min: 0 },
  clubHigherMonthlyUsd: { type: Number, min: 0 }, clubHigherBimonthlyUsd: { type: Number, min: 0 }, clubHigherFourmonthUsd: { type: Number, min: 0 },
}, { timestamps: true })

export const CourseBatch = mongoose.models.CourseBatch || mongoose.model('CourseBatch', batchSchema)
export const CourseSettings = mongoose.models.CourseSettings || mongoose.model('CourseSettings', settingsSchema)

import { useEffect, useState } from 'react'
import { apiGet, apiSend } from '../../utils/api'

// Every price on the public website, in one place. Saved prices show on the next visit.
// Consultation and Conversation Club prices are also what the payment link charges.
const club = (name, key) => ({
  sub: name,
  fields: [
    { key: `club${key}Monthly`, label: 'Monthly, 4 sessions (INR)' },
    { key: `club${key}Bimonthly`, label: 'Bi-Monthly, 8 sessions (INR)' },
    { key: `club${key}Fourmonth`, label: 'Four-Month, 16 sessions (INR)' },
    { key: `club${key}MonthlyUsd`, label: 'Monthly (USD, shown only)' },
    { key: `club${key}BimonthlyUsd`, label: 'Bi-Monthly (USD, shown only)' },
    { key: `club${key}FourmonthUsd`, label: 'Four-Month (USD, shown only)' },
  ],
})

const GROUPS = [
  {
    title: 'Group courses (A1 to C1)',
    hint: 'Shown on the course pages, the Courses page, the home page and the waiting list page.',
    parts: [{ fields: [
      { key: 'priceWeekday', label: 'Weekday price (INR, taxes included)' },
      { key: 'priceWeekend', label: 'Weekend price (INR, taxes included)' },
      { key: 'foundingPriceWeekday', label: 'Founding price, weekday (INR)' },
      { key: 'foundingPriceWeekend', label: 'Founding price, weekend (INR)' },
      { key: 'foundingOfferEnd', label: 'Founding offer ends', type: 'date', hint: 'After this date the regular prices show everywhere. Leave empty to keep the founding prices.' },
      { key: 'referralDiscount', label: 'Referral discount (INR)' },
    ] }],
  },
  {
    title: 'Offers',
    hint: 'The savings named on buttons and banners.',
    parts: [{ fields: [
      { key: 'bookingDiscount', label: 'Home page: “Book classes now & save” (INR)' },
      { key: 'waitlistDiscount', label: 'Waiting list: discount on a course (INR)' },
      { key: 'deleWaitlistDiscount', label: 'Waiting list: discount on DELE preparation (INR)' },
    ] }],
  },
  {
    title: 'DELE exam preparation',
    hint: 'Shown on the DELE course pages. DELE C1 is not open yet.',
    parts: [{ fields: [
      { key: 'delePriceA2', label: 'DELE A2 (INR)' },
      { key: 'delePriceB1', label: 'DELE B1 (INR)' },
      { key: 'delePriceB2', label: 'DELE B2 (INR)' },
      { key: 'deleEarlyBirdDiscount', label: 'Early bird discount, first 3 enrolments (INR)' },
      { key: 'deleStudyPartnerDiscount', label: 'Study partner discount, each (INR)' },
    ] }],
  },
  {
    title: '1:1 intro call (consultation)',
    hint: 'Shown on the booking form, and what the payment link charges.',
    parts: [{ fields: [
      { key: 'consultation30', label: '30 minutes (INR)' },
      { key: 'consultation60', label: '60 minutes (INR)' },
    ] }],
  },
  {
    title: 'Conversation Club',
    hint: 'The INR price is what the payment link charges. The price per session and the “Save” amounts are worked out from these.',
    parts: [club('Lower intermediate', 'Lower'), club('Higher intermediate', 'Higher')],
  },
]
const FIELDS = GROUPS.flatMap((g) => g.parts.flatMap((p) => p.fields))
const pick = (s) => Object.fromEntries(FIELDS.map((f) => [f.key, s?.[f.key] ?? '']))

const input = 'w-full rounded-lg border border-casa-ink/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-casa-red/30 focus:border-casa-red bg-white'
const card = 'rounded-xl bg-white shadow-sm border border-casa-ink/12'
const btn = 'px-4 py-2 rounded-xl bg-casa-red text-white hover:bg-casa-redDark disabled:opacity-60'

export default function Prices() {
  const [prices, setPrices] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiGet('/api/course-info?all=true')
      .then((d) => setPrices(pick(d.settings)))
      .catch((e) => setError(e?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  const save = async (e) => {
    e.preventDefault()
    setSaving(true); setMsg('')
    try {
      setPrices(pick(await apiSend('/api/course-info/settings', 'PUT', prices)))
      setMsg('Saved. The website uses these prices on the next visit.')
    } catch (err) {
      setMsg(err?.message || 'Save failed')
    } finally { setSaving(false) }
  }

  const field = (f) => (
    <label key={f.key} className="block">
      <span className="block text-sm font-medium text-casa-ink/80 mb-1">{f.label}</span>
      <input
        type={f.type || 'number'} min={0} className={input}
        value={prices?.[f.key] ?? ''}
        onChange={(e) => { setPrices({ ...prices, [f.key]: e.target.value }); setMsg('') }}
        required={!f.type}
      />
      {f.hint && <span className="block text-xs text-casa-ink/55 mt-1">{f.hint}</span>}
    </label>
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Prices</h1>
        <p className="text-sm text-casa-ink/65 mt-1">
          Every price on the website comes from here: courses, offers, DELE, the 1:1 intro call and the Conversation Club. All prices are in whole rupees, taxes included.
        </p>
      </div>
      {error && <div className="text-sm text-casa-red">{error}</div>}
      {loading ? (
        <div className="text-sm text-casa-ink/65">Loading...</div>
      ) : (
        <form onSubmit={save} className="space-y-6">
          {GROUPS.map((g) => (
            <fieldset key={g.title} className={card + ' overflow-hidden'}>
              <legend className="sr-only">{g.title}</legend>
              <div className="p-4 border-b">
                <div className="text-lg font-semibold text-casa-ink">{g.title}</div>
                <div className="text-sm text-casa-ink/65">{g.hint}</div>
              </div>
              {g.parts.map((p, i) => (
                <div key={i} className={'p-4' + (i ? ' border-t' : '')}>
                  {p.sub && <div className="font-semibold text-casa-ink mb-3">{p.sub}</div>}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{p.fields.map(field)}</div>
                </div>
              ))}
            </fieldset>
          ))}
          <div className={card + ' p-4 flex items-center gap-3 sticky bottom-4'}>
            <button type="submit" disabled={saving} className={btn}>{saving ? 'Saving...' : 'Save prices'}</button>
            {msg && <span className="text-sm text-casa-ink/70">{msg}</span>}
          </div>
        </form>
      )}
    </div>
  )
}

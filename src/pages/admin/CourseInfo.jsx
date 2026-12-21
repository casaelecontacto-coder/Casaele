import { useEffect, useMemo, useState } from 'react'
import { apiGet, apiSend } from '../../utils/api'

// Course information for the public level pages (A1.1 to C1.3).
// One row per batch, plus the site-wide prices (group courses, offers, DELE). Each level page shows one
// card per batch of its level; with no batch it shows "New batch coming soon".
const LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1.1', 'B1.2', 'B2.1', 'B2.2', 'B2.3', 'C1.1', 'C1.2', 'C1.3']
const TYPES = ['Weekday', 'Weekend']
const STATUSES = ['Coming soon', 'Enrolling now', 'Full', 'In progress']
const STATUS_HELP = {
  'Coming soon': 'Shows “Dates confirmed soon” and a Join the waitlist button.',
  'Enrolling now': 'Shows “Applications open until [apply by]” and an Apply for this batch button (WhatsApp).',
  'Full': 'Shows “This batch is full” and a Join the waitlist button.',
  'In progress': 'Shown only when the level has no other batch, with a Join the waitlist button.',
}
const PRICE_GROUPS = [
  { title: 'Group courses (A1 to C1)', hint: 'Course pages, the Courses page, the home page and the waitlist page.', fields: [
    { key: 'priceWeekday', label: 'Weekday price (INR, taxes included)' },
    { key: 'priceWeekend', label: 'Weekend price (INR, taxes included)' },
    { key: 'foundingPriceWeekday', label: 'Founding price, weekday (INR)' },
    { key: 'foundingPriceWeekend', label: 'Founding price, weekend (INR)' },
    { key: 'foundingOfferEnd', label: 'Founding offer ends', type: 'date', hint: 'The founding price hides itself after this date. Leave empty to keep showing it.' },
    { key: 'referralDiscount', label: 'Referral discount (INR)' },
  ] },
  { title: 'Offers', hint: 'The savings named on buttons and banners.', fields: [
    { key: 'bookingDiscount', label: 'Home page: “Book classes now & save” (INR)' },
    { key: 'waitlistDiscount', label: 'Waitlist: discount on the course (INR)' },
    { key: 'deleWaitlistDiscount', label: 'Waitlist: discount on DELE preparation (INR)' },
  ] },
  { title: 'DELE exam preparation', hint: 'The DELE course pages. DELE C1 is not open yet.', fields: [
    { key: 'delePriceA2', label: 'DELE A2 price (INR)' },
    { key: 'delePriceB1', label: 'DELE B1 price (INR)' },
    { key: 'delePriceB2', label: 'DELE B2 price (INR)' },
    { key: 'deleEarlyBirdDiscount', label: 'Early bird discount, first 3 enrolments (INR)' },
    { key: 'deleStudyPartnerDiscount', label: 'Study partner discount, each (INR)' },
  ] },
]
const PRICE_FIELDS = PRICE_GROUPS.flatMap((g) => g.fields)
const blankBatch = (subLevel = 'A1.1') => ({ subLevel, batchType: 'Weekday', status: 'Coming soon', startDate: '', endDate: '', days: '', timeIst: '', applyBy: '' })
const fmt = (ymd) => (ymd ? new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—')

const input = 'w-full rounded-lg border border-casa-ink/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-casa-red/30 focus:border-casa-red bg-white'
const card = 'rounded-xl bg-white shadow-sm border border-casa-ink/12'
const btn = 'px-4 py-2 rounded-xl bg-casa-red text-white hover:bg-casa-redDark disabled:opacity-60'
const btnGhost = 'px-3 py-1.5 rounded-lg border border-casa-ink/20 text-sm hover:bg-casa-ink/5'

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-casa-ink/80 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-casa-ink/55 mt-1">{hint}</span>}
    </label>
  )
}

function BatchForm({ value, onChange, onSave, onCancel, saving, msg }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave() }} className="p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 bg-casa-ink/[0.03] border-t">
      <Field label="Level">
        <select className={input} value={value.subLevel} onChange={set('subLevel')}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
      </Field>
      <Field label="Batch type">
        <select className={input} value={value.batchType} onChange={set('batchType')}>{TYPES.map((l) => <option key={l}>{l}</option>)}</select>
      </Field>
      <Field label="Status" hint={STATUS_HELP[value.status]}>
        <select className={input} value={value.status} onChange={set('status')}>{STATUSES.map((l) => <option key={l}>{l}</option>)}</select>
      </Field>
      <Field label="Apply by (last day to apply and pay)">
        <input type="date" className={input} value={value.applyBy} onChange={set('applyBy')} />
      </Field>
      <Field label="Start date">
        <input type="date" className={input} value={value.startDate} onChange={set('startDate')} />
      </Field>
      <Field label="End date">
        <input type="date" className={input} value={value.endDate} onChange={set('endDate')} />
      </Field>
      <Field label="Days">
        <input className={input} value={value.days} onChange={set('days')} maxLength={80} placeholder={value.batchType === 'Weekend' ? 'Sat and Sun' : 'Mon, Wed, Fri'} />
      </Field>
      <Field label="Time (IST)">
        <input className={input} value={value.timeIst} onChange={set('timeIst')} maxLength={80} placeholder="7:00 to 9:00 pm" />
      </Field>
      <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-3">
        <button type="submit" disabled={saving} className={btn}>{saving ? 'Saving...' : 'Save batch'}</button>
        <button type="button" onClick={onCancel} className={btnGhost}>Cancel</button>
        {msg && <span className="text-sm text-casa-red">{msg}</span>}
      </div>
    </form>
  )
}

export default function CourseInfo() {
  const [prices, setPrices] = useState(null)
  const [batches, setBatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [priceMsg, setPriceMsg] = useState('')
  const [savingPrices, setSavingPrices] = useState(false)
  const [editing, setEditing] = useState(null) // { id|null, value }
  const [savingBatch, setSavingBatch] = useState(false)
  const [batchMsg, setBatchMsg] = useState('')
  const [filter, setFilter] = useState('All')

  useEffect(() => {
    apiGet('/api/course-info?all=true')
      .then((d) => {
        const s = d.settings || {}
        setPrices(Object.fromEntries(PRICE_FIELDS.map((f) => [f.key, s[f.key] ?? ''])))
        setBatches(d.batches || [])
      })
      .catch((e) => setError(e?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  const shown = useMemo(() => {
    const list = filter === 'All' ? batches : batches.filter((b) => b.subLevel === filter)
    return [...list].sort((a, b) => LEVELS.indexOf(a.subLevel) - LEVELS.indexOf(b.subLevel) || (a.startDate || '9').localeCompare(b.startDate || '9'))
  }, [batches, filter])

  const savePrices = async (e) => {
    e.preventDefault()
    setSavingPrices(true); setPriceMsg('')
    try {
      const res = await apiSend('/api/course-info/settings', 'PUT', prices)
      setPrices(Object.fromEntries(PRICE_FIELDS.map((f) => [f.key, res[f.key] ?? ''])))
      setPriceMsg('Saved. The website uses these prices on the next visit.')
    } catch (err) {
      setPriceMsg(err?.message || 'Save failed')
    } finally { setSavingPrices(false) }
  }

  const saveBatch = async () => {
    setSavingBatch(true); setBatchMsg('')
    try {
      const { id, value } = editing
      const res = id
        ? await apiSend(`/api/course-info/batches/${id}`, 'PUT', value)
        : await apiSend('/api/course-info/batches', 'POST', value)
      setBatches((list) => (id ? list.map((b) => (b.id === id ? res : b)) : [...list, res]))
      setEditing(null)
    } catch (err) {
      setBatchMsg(err?.message || 'Save failed')
    } finally { setSavingBatch(false) }
  }

  const removeBatch = async (b) => {
    if (!window.confirm(`Delete the ${b.subLevel} ${b.batchType} batch starting ${fmt(b.startDate)}? Its card disappears from the level page.`)) return
    try {
      await apiSend(`/api/course-info/batches/${b.id}`, 'DELETE')
      setBatches((list) => list.filter((x) => x.id !== b.id))
    } catch (err) {
      setError(err?.message || 'Delete failed')
    }
  }

  const startEdit = (id, value) => { setBatchMsg(''); setEditing({ id, value }) }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Course information</h1>
        <p className="text-sm text-casa-ink/65 mt-1">
          Batches and prices shown on the level pages (A1.1 to C1.3). Each batch appears as a card on its level’s page. A level with no batch shows “New batch coming soon”.
        </p>
      </div>
      {error && <div className="text-sm text-casa-red">{error}</div>}
      {loading ? (
        <div className="text-sm text-casa-ink/65">Loading...</div>
      ) : (
        <>
          <div className={card + ' overflow-hidden'}>
            <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-lg font-semibold text-casa-ink">Batches</div>
                <div className="text-sm text-casa-ink/65">Weekday batches run 10 weeks and weekend batches 15 weeks; the page works that out from the type.</div>
              </div>
              <div className="flex items-center gap-2">
                <select className={input + ' w-auto'} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by level">
                  <option>All</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}
                </select>
                <button type="button" className={btn} onClick={() => startEdit(null, blankBatch(filter === 'All' ? 'A1.1' : filter))}>Add batch</button>
              </div>
            </div>
            {editing && !editing.id && (
              <BatchForm value={editing.value} onChange={(value) => setEditing({ ...editing, value })} onSave={saveBatch} onCancel={() => setEditing(null)} saving={savingBatch} msg={batchMsg} />
            )}
            {shown.length === 0 ? (
              <div className="p-4 text-sm text-casa-ink/65">No batches yet{filter !== 'All' ? ` for ${filter}` : ''}.</div>
            ) : (
              <div className="divide-y">
                {shown.map((b) => (
                  <div key={b.id}>
                    <div className="p-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                      <span className="font-semibold text-casa-ink w-12">{b.subLevel}</span>
                      <span className="w-20">{b.batchType}</span>
                      <span className="px-2 py-0.5 rounded-full bg-casa-ink/5 border border-casa-ink/15 text-xs font-medium">{b.status}</span>
                      <span>{fmt(b.startDate)} to {fmt(b.endDate)}</span>
                      <span className="text-casa-ink/70">{[b.days, b.timeIst && b.timeIst + ' IST'].filter(Boolean).join(', ') || '—'}</span>
                      <span className="text-casa-ink/70">Apply by {fmt(b.applyBy)}</span>
                      <span className="ml-auto flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => startEdit(b.id, { ...b })}>Edit</button>
                        <button type="button" className={btnGhost + ' text-casa-red'} onClick={() => removeBatch(b)}>Delete</button>
                      </span>
                    </div>
                    {editing && editing.id === b.id && (
                      <BatchForm value={editing.value} onChange={(value) => setEditing({ ...editing, value })} onSave={saveBatch} onCancel={() => setEditing(null)} saving={savingBatch} msg={batchMsg} />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={savePrices} className={card + ' overflow-hidden'}>
            <div className="p-4 border-b">
              <div className="text-lg font-semibold text-casa-ink">Prices and offers</div>
              <div className="text-sm text-casa-ink/65">Every price on the website comes from here. Saved prices show on the next visit.</div>
            </div>
            {PRICE_GROUPS.map((g) => (
              <fieldset key={g.title} className="p-4 border-b last:border-b-0">
                <legend className="sr-only">{g.title}</legend>
                <div className="font-semibold text-casa-ink">{g.title}</div>
                <div className="text-sm text-casa-ink/65 mb-3">{g.hint}</div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {g.fields.map((f) => (
                    <Field key={f.key} label={f.label} hint={f.hint}>
                      <input
                        type={f.type || 'number'} min={0} className={input}
                        value={prices?.[f.key] ?? ''}
                        onChange={(e) => { setPrices({ ...prices, [f.key]: e.target.value }); setPriceMsg('') }}
                        required={!f.type}
                      />
                    </Field>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="p-4 border-t flex items-center gap-3">
              <button type="submit" disabled={savingPrices} className={btn}>{savingPrices ? 'Saving...' : 'Save prices'}</button>
              {priceMsg && <span className="text-sm text-casa-ink/70">{priceMsg}</span>}
            </div>
          </form>
        </>
      )}
    </div>
  )
}

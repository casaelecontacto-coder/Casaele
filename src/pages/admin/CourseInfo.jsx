import { useEffect, useState } from 'react'
import { apiGet, apiSend } from '../../utils/api'

// The details the course spec marks "Populated from backend". The public
// course pages (e.g. Course A1.html) read them from GET /api/course-info and
// show "To be announced" for anything left empty.
const LEVELS = [
  { level: 'A1.1', title: 'Acceso — Me and my world' },
  { level: 'A1.2', title: 'Acceso — My daily life' },
  { level: 'A2.1', title: 'Plataforma — Telling my life' },
  { level: 'A2.2', title: 'Plataforma — I remember, I plan, I solve' },
]
const FIELDS = [
  { key: 'published', label: 'Published', hint: 'e.g. 10 December 2026' },
  { key: 'updated', label: 'Updated', hint: 'e.g. 12 December 2026' },
  { key: 'registrationDates', label: 'Registration dates', hint: 'e.g. 1–20 January 2027' },
  { key: 'reviewPeriod', label: 'Document review and enrolment period (internal Casa de ELE process)', hint: 'e.g. 21–25 January 2027' },
  { key: 'admissionResults', label: 'Admission results published', hint: 'e.g. 27 January 2027' },
  { key: 'startEndDates', label: 'Start and end dates', hint: 'e.g. Weekday: 2 Feb – 10 Apr 2027 · Weekend: 6 Feb – 16 May 2027' },
  { key: 'timings', label: 'Timings & dates', hint: 'e.g. Weekday: Mon, Wed, Fri · 7–9 pm IST · Weekend: Sat & Sun · 10 am–12 pm IST' },
]
const empty = () => Object.fromEntries(FIELDS.map(f => [f.key, '']))

export default function CourseInfo() {
  const [data, setData] = useState(() => Object.fromEntries(LEVELS.map(l => [l.level, empty()])))
  const [saved, setSaved] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState('')
  const [msg, setMsg] = useState({})

  useEffect(() => {
    apiGet('/api/course-info?all=true')
      .then(rows => {
        const next = {}, s = {}
        rows.forEach(r => {
          next[r.level] = Object.fromEntries(FIELDS.map(f => [f.key, r[f.key] || '']))
          if (r.savedAt) s[r.level] = r.savedAt
        })
        setData(d => ({ ...d, ...next }))
        setSaved(s)
      })
      .catch(e => setError(e?.message || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  const set = (level, key, value) => {
    setData(d => ({ ...d, [level]: { ...d[level], [key]: value } }))
    setMsg(m => ({ ...m, [level]: '' }))
  }

  const save = async (level) => {
    setSaving(level)
    try {
      const res = await apiSend(`/api/course-info/${encodeURIComponent(level)}`, 'PUT', data[level])
      setData(d => ({ ...d, [level]: Object.fromEntries(FIELDS.map(f => [f.key, res[f.key] || ''])) }))
      if (res.savedAt) setSaved(s => ({ ...s, [level]: res.savedAt }))
      setMsg(m => ({ ...m, [level]: 'Saved. The course page shows it on the next visit.' }))
    } catch (e) {
      setMsg(m => ({ ...m, [level]: e?.message || 'Save failed' }))
    } finally {
      setSaving('')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Course information</h1>
        <p className="text-sm text-casa-ink/65 mt-1">
          Dates for each sub-level, shown on its course page. Anything left empty shows “To be announced”.
        </p>
      </div>
      {error && <div className="text-sm text-casa-red">{error}</div>}
      {loading ? (
        <div className="text-sm text-casa-ink/65">Loading...</div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {LEVELS.map(({ level, title }) => (
            <form
              key={level}
              onSubmit={e => { e.preventDefault(); save(level) }}
              className="rounded-xl bg-white shadow-sm border border-casa-ink/12 overflow-hidden"
            >
              <div className="p-4 border-b flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-lg font-semibold text-casa-ink">{level}</div>
                  <div className="text-sm text-casa-ink/65">{title}</div>
                </div>
                {saved[level] && (
                  <div className="text-xs text-casa-ink/50">Last saved {new Date(saved[level]).toLocaleString()}</div>
                )}
              </div>
              <div className="p-4 space-y-4">
                {FIELDS.map(f => (
                  <label key={f.key} className="block">
                    <span className="block text-sm font-medium text-casa-ink/80 mb-1">{f.label}</span>
                    <input
                      type="text"
                      value={data[level][f.key]}
                      onChange={e => set(level, f.key, e.target.value)}
                      placeholder={f.hint}
                      maxLength={300}
                      className="w-full rounded-lg border border-casa-ink/20 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-casa-red/30 focus:border-casa-red"
                    />
                  </label>
                ))}
              </div>
              <div className="p-4 border-t flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving === level}
                  className="px-4 py-2 rounded-xl bg-casa-red text-white hover:bg-casa-redDark disabled:opacity-60"
                >
                  {saving === level ? 'Saving...' : `Save ${level}`}
                </button>
                {msg[level] && <span className="text-sm text-casa-ink/70">{msg[level]}</span>}
              </div>
            </form>
          ))}
        </div>
      )}
    </div>
  )
}

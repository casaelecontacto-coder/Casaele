import { useEffect, useMemo, useState } from 'react'
import { FiTrash2 } from 'react-icons/fi'
import { apiGet, apiSend } from '../../utils/api'

// Moderation view for the comments learners post under each course chapter
// (the "Comments" box in the chapter reader on Course Chapters). Separate from
// Feedback, which is the school-wide testimonial/review feed.
//
// New comments from learners and guests wait here until someone approves them.
// Admins can correct a comment's text before approving it, and reply as the
// Casa de ELE team (a reply is published at once, and publishes the comment it
// answers).
export default function ChapterComments() {
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [chapter, setChapter] = useState('all')
  const [query, setQuery] = useState('')
  const [view, setView] = useState('waiting') // waiting | published | all
  const [busyId, setBusyId] = useState('')
  const [editing, setEditing] = useState(null) // { id, text }
  const [replying, setReplying] = useState(null) // { id, text }

  const load = () => {
    setLoading(true)
    setError('')
    apiGet('/api/chapter-comments/admin/all')
      .then((d) => setComments(d.comments || []))
      .catch((e) => setError(e?.message || 'Failed to load comments'))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  const waitingCount = comments.filter((c) => !c.approved).length

  const chapters = useMemo(() => {
    const seen = new Map()
    comments.forEach((c) => { if (c.chapter) seen.set(c.chapter._id, c.chapter.title) })
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]))
  }, [comments])

  // Threads: pinned first, then newest first; replies oldest first under their
  // root. "Waiting" shows every thread that has something to approve.
  const threads = useMemo(() => {
    const q = query.trim().toLowerCase()
    const inChapter = (c) => chapter === 'all' || c.chapter?._id === chapter
    const matches = (c) => !q || c.text.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
    const replies = {}
    comments.filter((c) => c.parent).forEach((c) => { (replies[c.parent] = replies[c.parent] || []).push(c) })
    Object.values(replies).forEach((r) => r.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)))
    const inView = (root, r) => {
      const anyWaiting = !root.approved || r.some((x) => !x.approved)
      if (view === 'waiting') return anyWaiting
      if (view === 'published') return root.approved
      return true
    }
    return comments
      .filter((c) => !c.parent && inChapter(c))
      .map((root) => ({ root, replies: replies[root._id] || [] }))
      .filter(({ root, replies: r }) => inView(root, r))
      .filter(({ root, replies: r }) => matches(root) || r.some(matches))
      .sort((a, b) => (b.root.pinned - a.root.pinned) || (new Date(b.root.createdAt) - new Date(a.root.createdAt)))
  }, [comments, chapter, query, view])

  const patchLocal = (id, fields) => setComments((prev) => prev.map((x) => (x._id === id ? { ...x, ...fields } : x)))

  const togglePin = async (c) => {
    setBusyId(c._id)
    try {
      await apiSend(`/api/chapter-comments/${c._id}/pin`, 'PATCH', { pinned: !c.pinned })
      // The server unpins any other pinned comment in the same chapter, and
      // pinning a waiting comment publishes it.
      setComments((prev) => prev.map((x) => {
        if (x._id === c._id) return { ...x, pinned: !c.pinned, approved: !c.pinned ? true : x.approved }
        if (!c.pinned && x.chapter?._id === c.chapter?._id) return { ...x, pinned: false }
        return x
      }))
    } catch (e) { alert(e?.message || 'Could not update the comment') }
    finally { setBusyId('') }
  }

  const setApproved = async (c, approved) => {
    setBusyId(c._id)
    try {
      await apiSend(`/api/chapter-comments/${c._id}`, 'PATCH', { approved })
      // Approving a reply also publishes the comment it hangs off.
      setComments((prev) => prev.map((x) => {
        if (x._id === c._id) return { ...x, approved, pinned: approved ? x.pinned : false }
        if (approved && c.parent && x._id === c.parent) return { ...x, approved: true }
        return x
      }))
    } catch (e) { alert(e?.message || 'Could not update the comment') }
    finally { setBusyId('') }
  }

  const saveEdit = async () => {
    if (!editing) return
    const text = editing.text.trim()
    if (!text) return
    setBusyId(editing.id)
    try {
      const data = await apiSend(`/api/chapter-comments/${editing.id}`, 'PATCH', { text })
      patchLocal(editing.id, { text: data.text })
      setEditing(null)
    } catch (e) { alert(e?.message || 'Could not save the change') }
    finally { setBusyId('') }
  }

  const sendReply = async (c) => {
    if (!replying) return
    const text = replying.text.trim()
    if (!text) return
    setBusyId(c._id)
    try {
      const data = await apiSend('/api/chapter-comments/admin/reply', 'POST', { parent: c._id, text })
      const root = c.parent || c._id
      setComments((prev) => prev
        .map((x) => (x._id === c._id || x._id === root ? { ...x, approved: true } : x))
        .concat([{ ...data, chapter: c.chapter }]))
      setReplying(null)
    } catch (e) { alert(e?.message || 'Could not post the reply') }
    finally { setBusyId('') }
  }

  const remove = async (c, replyCount) => {
    const extra = replyCount ? ` Its ${replyCount} repl${replyCount === 1 ? 'y' : 'ies'} will be deleted too.` : ''
    if (!window.confirm(`Delete this comment by ${c.name}?${extra}`)) return
    setBusyId(c._id)
    try {
      const data = await apiSend(`/api/chapter-comments/${c._id}`, 'DELETE')
      const gone = new Set((data.deletedIds || [c._id]).map(String))
      setComments((prev) => prev.filter((x) => !gone.has(String(x._id))))
    } catch (e) { alert(e?.message || 'Could not delete the comment') }
    finally { setBusyId('') }
  }

  const fmt = (d) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const btn = 'text-xs px-2.5 py-1.5 rounded-lg border border-casa-ink/15 disabled:opacity-50'
  const box = 'w-full px-3 py-2 border border-casa-ink/20 rounded-xl text-sm bg-white'

  // A plain function, not a component, so typing in its text boxes doesn't
  // remount them and lose focus.
  const row = (c, { replyCount = 0, isReply = false } = {}) => {
    const busy = busyId === c._id
    const isEditing = editing?.id === c._id
    const isReplying = replying?.id === c._id
    return (
      <div key={c._id} className={`flex gap-3 py-3 ${isReply ? 'ml-10 border-l-2 border-casa-ink/10 pl-4' : ''} ${!c.approved ? 'bg-amber-50/60 -mx-4 px-4' : ''}`}>
        {c.photoUrl
          ? <img src={c.photoUrl} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
          : <div className="w-8 h-8 rounded-full bg-casa-ink/10 flex items-center justify-center text-xs font-semibold shrink-0">{c.name.slice(0, 1).toUpperCase()}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
            <strong>{c.name}</strong>
            {c.isTeam && <span className="text-xs font-semibold bg-casa-red text-white rounded-full px-2 py-0.5">Casa de ELE</span>}
            {c.guest && !c.isTeam && <span className="text-xs font-semibold bg-casa-ink/8 text-casa-ink/70 rounded-full px-2 py-0.5">Guest</span>}
            {c.replyToName && <span className="text-casa-red">@{c.replyToName}</span>}
            <span className="text-casa-ink/50 text-xs">{fmt(c.createdAt)}</span>
            {!c.approved && <span className="text-xs font-semibold bg-amber-200 text-amber-900 rounded-full px-2 py-0.5">Waiting for approval</span>}
            {c.pinned && <span className="text-xs font-semibold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">📌 Pinned</span>}
          </div>

          {isEditing ? (
            <div className="mt-2 space-y-2">
              <textarea value={editing.text} onChange={(e) => setEditing({ id: c._id, text: e.target.value })} rows={3} maxLength={2000} className={box} autoFocus />
              <div className="flex gap-2">
                <button disabled={busy || !editing.text.trim()} onClick={saveEdit} className={`${btn} bg-casa-ink text-white border-casa-ink`}>Save</button>
                <button onClick={() => setEditing(null)} className={btn}>Cancel</button>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm whitespace-pre-wrap break-words">{c.text}</p>
          )}

          {isReplying && (
            <div className="mt-3 space-y-2">
              <div className="text-xs text-casa-ink/55">Replying to {c.name} as <strong>Casa de ELE</strong>{!c.approved ? ' — this also publishes their comment' : ''}</div>
              <textarea value={replying.text} onChange={(e) => setReplying({ id: c._id, text: e.target.value })} rows={3} maxLength={2000} placeholder="Write your reply…" className={box} autoFocus />
              <div className="flex gap-2">
                <button disabled={busy || !replying.text.trim()} onClick={() => sendReply(c)} className={`${btn} bg-casa-red text-white border-casa-red`}>Post reply</button>
                <button onClick={() => setReplying(null)} className={btn}>Cancel</button>
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-start justify-end gap-1 shrink-0 max-w-[260px]">
          {!c.approved
            ? <button disabled={busy} onClick={() => setApproved(c, true)} className={`${btn} bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700`}>Approve</button>
            : !c.isTeam && <button disabled={busy} onClick={() => setApproved(c, false)} className={`${btn} hover:bg-casa-cream/40`}>Unpublish</button>}
          {!isEditing && <button disabled={busy} onClick={() => { setReplying(null); setEditing({ id: c._id, text: c.text }) }} className={`${btn} hover:bg-casa-cream/40`}>Edit</button>}
          {!isReplying && <button disabled={busy} onClick={() => { setEditing(null); setReplying({ id: c._id, text: '' }) }} className={`${btn} hover:bg-casa-cream/40`}>Reply</button>}
          {!isReply && (
            <button disabled={busy} onClick={() => togglePin(c)} className={`${btn} hover:bg-amber-50`}>
              {c.pinned ? 'Unpin' : 'Pin'}
            </button>
          )}
          <button disabled={busy} onClick={() => remove(c, replyCount)} aria-label="Delete comment" className="p-2 rounded-lg text-casa-red hover:bg-casa-red/8 disabled:opacity-50">
            <FiTrash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    )
  }

  const tab = (key, label) => (
    <button onClick={() => setView(key)} className={`px-3 py-1.5 text-sm rounded-full border ${view === key ? 'bg-casa-ink text-white border-casa-ink' : 'bg-white border-casa-ink/20 hover:bg-casa-cream/40'}`}>{label}</button>
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Chapter Comments</h1>
        <p className="text-sm text-casa-ink/65 mt-1">Everything learners post under chapters. New comments stay hidden until you approve them — you can fix the text first. Reply to answer as Casa de ELE, pin one comment per chapter to keep it on top, or delete the ones that aren't okay.</p>
      </div>
      {error && <div className="text-sm text-casa-red">{error}</div>}

      <div className="flex flex-wrap gap-2">
        {tab('waiting', `Waiting for approval${waitingCount ? ` (${waitingCount})` : ''}`)}
        {tab('published', 'Published')}
        {tab('all', 'All')}
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={chapter} onChange={(e) => setChapter(e.target.value)} className="px-3 py-2 border border-casa-ink/20 rounded-xl text-sm bg-white">
          <option value="all">All chapters</option>
          {chapters.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search text or name…" className="flex-1 min-w-[200px] px-3 py-2 border border-casa-ink/20 rounded-xl text-sm" />
        <button onClick={load} className="px-3 py-2 text-sm rounded-xl border border-casa-ink/20 bg-white hover:bg-casa-cream/40">Refresh</button>
      </div>

      {loading ? (
        <div className="text-sm text-casa-ink/50">Loading…</div>
      ) : threads.length === 0 ? (
        <div className="rounded-xl bg-white border border-casa-ink/12 p-8 text-center text-casa-ink/50 text-sm">
          {view === 'waiting' && !query && chapter === 'all' ? 'Nothing waiting — you’re all caught up.' : `No comments${query || chapter !== 'all' ? ' match this filter' : ' yet'}.`}
        </div>
      ) : (
        <div className="space-y-4">
          {threads.map(({ root, replies }) => (
            <div key={root._id} className={`rounded-xl bg-white shadow-sm border px-4 overflow-hidden ${root.pinned ? 'border-amber-300' : 'border-casa-ink/12'}`}>
              <div className="pt-3 text-xs font-semibold uppercase tracking-wide text-casa-ink/50">
                {root.chapter ? `${root.chapter.title}${root.chapter.level ? ` · ${root.chapter.level}` : ''}` : 'Deleted chapter'}
              </div>
              <div className="divide-y divide-casa-ink/10">
                {row(root, { replyCount: replies.length })}
                {replies.map((r) => row(r, { isReply: true }))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

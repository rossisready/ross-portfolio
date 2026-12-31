import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from './AuthContext.jsx'
import { supabase } from './supabase.js'
import { prepareUploadImage } from './imageProcessing.js'
import { extractStatsFromText } from './statsOcr.js'

const BUCKET = 'portfolio-media'
const generalPlatforms = [
  { id: 'youtube', label: 'YouTube', mark: 'YT' },
  { id: 'instagram', label: 'Instagram', mark: 'IG' },
  { id: 'facebook', label: 'Facebook', mark: 'f' },
  { id: 'tiktok', label: 'TikTok', mark: '♪' },
]
const statsPlatforms = [
  { id: 'youtube_stats', label: 'YouTube', mark: 'YT' },
  { id: 'instagram_stats', label: 'Instagram', mark: 'IG' },
  { id: 'facebook_stats', label: 'Facebook', mark: 'f' },
  { id: 'tiktok_stats', label: 'TikTok', mark: '♪' },
]
const platformGroups = [
  { id: 'portfolio', title: 'ผลงานทั่วไป', description: 'รูปคอนเทนต์ที่เผยแพร่บนแต่ละแพลตฟอร์ม', platforms: generalPlatforms },
  { id: 'stats', title: 'สถิติช่อง / Engagement (Analytics)', description: 'รูปสถิติหลังบ้านและข้อมูลการมีส่วนร่วมสำหรับผู้สนับสนุน', platforms: statsPlatforms },
]
const acceptedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const asset = (name) => `${import.meta.env.BASE_URL}assets/${name}`

function validatePostUrl(value) {
  return !value.trim() || /^https:\/\//i.test(value.trim())
}

export default function Admin() {
  const { authState, authChecking, authMessage, clearAuthMessage } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [notice, setNotice] = useState(null)
  const [uploads, setUploads] = useState({})
  const [items, setItems] = useState([])
  const [statsDrafts, setStatsDrafts] = useState([])
  const [ocrStatus, setOcrStatus] = useState('')
  const [savingStats, setSavingStats] = useState(false)
  const [loadingItems, setLoadingItems] = useState(false)
  const [listError, setListError] = useState(false)
  const [savingItemId, setSavingItemId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [draggingPlatform, setDraggingPlatform] = useState(null)
  const previewUrls = useRef(new Set())
  const deleteDialogRef = useRef(null)

  const refreshItems = useCallback(async () => {
    if (!supabase) return
    setLoadingItems(true)
    setListError(false)
    try {
      const { data, error } = await supabase.from('portfolio_items')
        .select('id, platform, image_path, caption, post_url, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      const withUrls = (data ?? []).map((item) => ({
        ...item,
        imageUrl: supabase.storage.from(BUCKET).getPublicUrl(item.image_path).data.publicUrl,
      }))
      setItems(withUrls)
    } catch {
      setListError(true)
    } finally {
      setLoadingItems(false)
    }
  }, [])

  useEffect(() => {
    if (authState === 'authorized') refreshItems()
  }, [authState, refreshItems])

  useEffect(() => {
    const preventOpeningDroppedFiles = (event) => {
      if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventOpeningDroppedFiles)
    window.addEventListener('drop', preventOpeningDroppedFiles)
    return () => {
      window.removeEventListener('dragover', preventOpeningDroppedFiles)
      window.removeEventListener('drop', preventOpeningDroppedFiles)
    }
  }, [])

  useEffect(() => {
    if (deleteTarget) deleteDialogRef.current?.showModal()
    else if (deleteDialogRef.current?.open) deleteDialogRef.current.close()
  }, [deleteTarget])

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    const header = document.querySelector('.site-header')
    if (!header) return undefined
    const updateHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 8)
    updateHeader()
    window.addEventListener('scroll', updateHeader, { passive: true })
    return () => window.removeEventListener('scroll', updateHeader)
  }, [])

  async function handleSignIn(event) {
    event.preventDefault()
    if (!supabase || signingIn) return
    setSigningIn(true)
    clearAuthMessage()
    setLoginError('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setLoginError('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัสผ่าน')
      else setPassword('')
    } catch {
      setLoginError('เชื่อมต่อระบบเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setSigningIn(false)
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    try {
      const { error } = await supabase.auth.signOut()
      if (error) setNotice({ kind: 'error', text: 'ออกจากระบบไม่สำเร็จ กรุณาลองใหม่' })
      else { setItems([]); setNotice(null) }
    } catch {
      setNotice({ kind: 'error', text: 'ออกจากระบบไม่สำเร็จ กรุณาลองใหม่' })
    }
  }

  function addFiles(platform, fileList) {
    const selectedFiles = Array.from(fileList ?? [])
    if (!selectedFiles.length) return
    const newEntries = []
    for (const file of selectedFiles) {
      if (!acceptedTypes.has(file.type)) {
        setNotice({ kind: 'error', text: 'เลือกได้เฉพาะไฟล์ JPG, PNG หรือ WebP เท่านั้น' })
        continue
      }
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      newEntries.push({ id: crypto.randomUUID(), file, previewUrl, caption: '', postUrl: '', status: 'idle', message: '' })
    }
    if (newEntries.length) {
      setUploads((current) => ({ ...current, [platform]: [...(current[platform] ?? []), ...newEntries] }))
      setNotice(null)
    }
  }

  function updateStatsDraft(id, patch) {
    setStatsDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...patch } : draft))
  }

  function removeStatsDraft(draft) {
    URL.revokeObjectURL(draft.previewUrl)
    previewUrls.current.delete(draft.previewUrl)
    setStatsDrafts((current) => current.filter((item) => item.id !== draft.id))
  }

  async function importStatsFiles(fileList) {
    const files = Array.from(fileList ?? []).filter((file) => acceptedTypes.has(file.type))
    if (!files.length) {
      setNotice({ kind: 'error', text: 'เลือกได้เฉพาะไฟล์ JPG, PNG หรือ WebP เท่านั้น' })
      return
    }
    const dateToday = new Date().toISOString().slice(0, 10)
    const drafts = files.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      return {
        id: crypto.randomUUID(), file, previewUrl, platform: '', periodLabel: dateToday,
        updatedAt: dateToday, followers: 0, views: 0, engagementCount: 0,
        likes: 0, comments: 0, shares: 0, ocrText: '', ocrMessage: 'รออ่านข้อความจากภาพ',
        status: 'draft', message: '',
      }
    })
    setStatsDrafts((current) => [...current, ...drafts])
    setNotice(null)
    setOcrStatus('กำลังเตรียม OCR')
    let worker
    try {
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker(['eng', 'tha'])
      for (let index = 0; index < drafts.length; index += 1) {
        const draft = drafts[index]
        setOcrStatus(`กำลังอ่านข้อความ ${index + 1}/${drafts.length}`)
        try {
          const { data: { text } } = await worker.recognize(draft.file)
          const extracted = extractStatsFromText(text)
          updateStatsDraft(draft.id, {
            platform: extracted.platform,
            periodLabel: extracted.updatedAt || draft.periodLabel,
            updatedAt: extracted.updatedAt || draft.updatedAt,
            followers: extracted.followers,
            views: extracted.views,
            engagementCount: extracted.engagementCount,
            likes: extracted.extraMetrics.likes,
            comments: extracted.extraMetrics.comments,
            shares: extracted.extraMetrics.shares,
            ocrText: text.slice(0, 1800),
            ocrMessage: extracted.platform ? `เดาแพลตฟอร์มได้: ${extracted.platform}` : 'ยังเดาแพลตฟอร์มไม่ได้ กรุณาเลือกเอง',
          })
        } catch {
          updateStatsDraft(draft.id, { ocrMessage: 'อ่านข้อความไม่สำเร็จ กรอกตัวเลขเองได้' })
        }
      }
    } catch {
      for (const draft of drafts) updateStatsDraft(draft.id, { ocrMessage: 'เริ่ม OCR ไม่สำเร็จ กรอกข้อมูลเองได้' })
    } finally {
      if (worker) {
        try { await worker.terminate() } catch { /* OCR status still resets below */ }
      }
      setOcrStatus('')
    }
  }

  async function saveStatsDrafts() {
    if (!supabase || savingStats) return
    const pending = statsDrafts.filter((draft) => draft.status !== 'saved')
    if (!pending.length) return
    setSavingStats(true)
    setNotice(null)
    let savedCount = 0
    for (const draft of pending) {
      if (!['tiktok', 'facebook', 'instagram', 'youtube'].includes(draft.platform)) {
        updateStatsDraft(draft.id, { status: 'error', message: 'เลือกแพลตฟอร์มก่อนบันทึก' })
        continue
      }
      let path = ''
      let uploaded = false
      try {
        updateStatsDraft(draft.id, { status: 'saving', message: 'กำลังย่อและอัปโหลดรูปหลักฐาน' })
        const prepared = await prepareUploadImage(draft.file)
        path = `channel-stats/${draft.platform}/${crypto.randomUUID()}.${prepared.extension}`
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, prepared.blob, { contentType: prepared.blob.type, upsert: false })
        if (uploadError) throw new Error('upload')
        uploaded = true
        const screenshotUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
        const metrics = { likes: draft.likes, comments: draft.comments, shares: draft.shares }
        const engagementCount = Number(draft.engagementCount) || Number(draft.likes) + Number(draft.comments) + Number(draft.shares)
        const updatedAt = draft.updatedAt ? new Date(`${draft.updatedAt}T12:00:00`).toISOString() : new Date().toISOString()
        const { data, error } = await supabase.from('channel_stats').insert({
          platform: draft.platform,
          period_label: draft.periodLabel.trim() || draft.updatedAt || 'อัปเดตล่าสุด',
          followers: Number(draft.followers) || 0,
          views: Number(draft.views) || 0,
          engagement_count: engagementCount,
        extra_metrics: { likes: Number(metrics.likes) || 0, comments: Number(metrics.comments) || 0, shares: Number(metrics.shares) || 0 },
          screenshot_url: screenshotUrl,
          updated_at: updatedAt,
        }).select('id').single()
        if (error || !data?.id) throw new Error('insert')
        uploaded = false
        savedCount += 1
        updateStatsDraft(draft.id, { status: 'saved', message: 'บันทึกแล้ว หน้า Rate Card จะใช้ข้อมูลนี้' })
      } catch (error) {
        if (uploaded && path) {
          try { await supabase.storage.from(BUCKET).remove([path]) } catch { /* keep the row error visible */ }
        }
        const message = error instanceof Error && error.message === 'insert'
          ? 'บันทึกสถิติไม่สำเร็จ ตรวจตาราง channel_stats และสิทธิ์ RLS'
          : error instanceof Error && error.message === 'too-large'
            ? 'รูปหลักฐานหลังย่อแล้วยังเกิน 5 MB'
            : 'อัปโหลดรูปหลักฐานไม่สำเร็จ กรุณาลองใหม่'
        updateStatsDraft(draft.id, { status: 'error', message })
      }
    }
    if (savedCount) setNotice({ kind: 'success', text: `บันทึกสถิติ ${savedCount} รูปแล้ว` })
    setSavingStats(false)
  }

  function updateDraft(platform, id, patch) {
    setUploads((current) => ({
      ...current,
      [platform]: (current[platform] ?? []).map((entry) => entry.id === id ? { ...entry, ...patch } : entry),
    }))
  }

  function removeDraft(platform, entry) {
    URL.revokeObjectURL(entry.previewUrl)
    previewUrls.current.delete(entry.previewUrl)
    setUploads((current) => ({ ...current, [platform]: (current[platform] ?? []).filter((item) => item.id !== entry.id) }))
  }

  async function uploadEntry(platform, entry) {
    if (!supabase || entry.status === 'uploading') return
    const caption = entry.caption.trim()
    const postUrl = entry.postUrl.trim()
    if (caption.length > 500) { updateDraft(platform, entry.id, { status: 'error', message: 'แคปชันต้องไม่เกิน 500 ตัวอักษร' }); return }
    if (!validatePostUrl(postUrl)) { updateDraft(platform, entry.id, { status: 'error', message: 'ลิงก์โพสต์ต้องขึ้นต้นด้วย https://' }); return }

    updateDraft(platform, entry.id, { status: 'uploading', message: 'กำลังย่อและอัปโหลดรูป' })
    let path = ''
    let uploadedToStorage = false
    try {
      const prepared = await prepareUploadImage(entry.file)
      const filename = `${crypto.randomUUID()}.${prepared.extension}`
      path = `${platform}/${filename}`
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, prepared.blob, {
        contentType: prepared.blob.type,
        upsert: false,
      })
      if (uploadError) throw new Error('upload')
      uploadedToStorage = true

      const { error: insertError, data } = await supabase.from('portfolio_items').insert({
        platform,
        image_path: path,
        caption: caption || null,
        post_url: postUrl || null,
      }).select('id').single()

      if (insertError || !data?.id) {
        throw new Error('insert')
      }

      uploadedToStorage = false
      updateDraft(platform, entry.id, { status: 'uploaded', message: 'อัปโหลดเรียบร้อย' })
      setNotice({ kind: 'success', text: 'อัปโหลดรูปเรียบร้อยแล้ว' })
      await refreshItems()
    } catch (error) {
      let cleanupFailed = false
      if (uploadedToStorage && path) {
        try {
          const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([path])
          cleanupFailed = Boolean(cleanupError)
        } catch {
          cleanupFailed = true
        }
      }
      const message = cleanupFailed
        ? 'บันทึกข้อมูลไม่สำเร็จและลบไฟล์ชั่วคราวไม่สำเร็จ กรุณาตรวจ Storage'
        : error instanceof Error && error.message === 'too-large'
        ? 'ไฟล์รูปหลังย่อแล้วยังมีขนาดเกิน 5 MB'
        : error instanceof Error && error.message === 'invalid-image'
          ? 'เปิดไฟล์รูปนี้ไม่ได้ กรุณาเลือกไฟล์อื่น'
          : error instanceof Error && error.message === 'insert'
            ? 'บันทึกข้อมูลรูปไม่สำเร็จ ระบบลบไฟล์ที่อัปโหลดแล้ว'
            : 'อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่'
      updateDraft(platform, entry.id, { status: 'error', message })
      setNotice({ kind: 'error', text: message })
    }
  }

  async function saveItem(item, values) {
    if (!supabase || savingItemId) return
    const caption = values.caption.trim()
    const postUrl = values.postUrl.trim()
    if (caption.length > 500) { setNotice({ kind: 'error', text: 'แคปชันต้องไม่เกิน 500 ตัวอักษร' }); return }
    if (!validatePostUrl(postUrl)) { setNotice({ kind: 'error', text: 'ลิงก์โพสต์ต้องขึ้นต้นด้วย https://' }); return }
    setSavingItemId(item.id)
    setNotice(null)
    try {
      const { data, error } = await supabase.from('portfolio_items')
        .update({ caption: caption || null, post_url: postUrl || null })
        .eq('id', item.id)
        .select('id')
      if (error || !data?.length) throw new Error('save')
      setNotice({ kind: 'success', text: 'การเปลี่ยนแปลงถูกบันทึกแล้ว' })
      await refreshItems()
    } catch {
      setNotice({ kind: 'error', text: 'บันทึกการแก้ไขไม่สำเร็จ กรุณาลองใหม่' })
    } finally {
      setSavingItemId(null)
    }
  }

  async function confirmDelete() {
    if (!supabase || !deleteTarget || deleting) return
    const target = deleteTarget
    setDeleting(true)
    setNotice(null)
    try {
      const { data, error } = await supabase.from('portfolio_items')
        .delete()
        .eq('id', target.id)
        .select('id')
      if (error || !data?.length) throw new Error('delete-row')
      setDeleteTarget(null)
      const { error: storageError } = await supabase.storage.from(BUCKET).remove([target.image_path])
      if (storageError) setNotice({ kind: 'error', text: 'ลบข้อมูลรายการแล้ว แต่ลบไฟล์รูปไม่สำเร็จ กรุณาตรวจ Storage' })
      else setNotice({ kind: 'success', text: 'ลบรูปและข้อมูลเรียบร้อยแล้ว' })
      await refreshItems()
    } catch {
      setNotice({ kind: 'error', text: 'ลบรายการไม่สำเร็จ กรุณาลองใหม่' })
    } finally {
      setDeleting(false)
    }
  }

  if (!supabase) {
    return <main className="page-shell admin-shell"><header className="site-header"><Link className="brand-lockup" to="/"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link><Link className="admin-link" to="/">กลับหน้าหลัก <span aria-hidden="true">↗</span></Link></header><div className="admin-message error">ยังไม่ได้ตั้งค่า Supabase กรุณาตรวจไฟล์ .env.local</div></main>
  }

  if (authState !== 'authorized') {
    return (
      <main className="page-shell admin-shell">
        <header className="site-header"><Link className="brand-lockup" to="/"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link><Link className="admin-link" to="/">กลับหน้าหลัก <span aria-hidden="true">↗</span></Link></header>
        {authChecking || authState === 'checking' ? <section className="auth-loading panel" role="status"><span className="loader" aria-hidden="true" /><h1>กำลังตรวจสอบสิทธิ์</h1><p>รอสักครู่</p></section> : (
          <form className="login-card panel" onSubmit={handleSignIn}>
            <img className="login-mascot" src={asset('mascot-empty.png')} alt="มาสคอต Ross" /><p className="section-kicker">PRIVATE AREA</p><h1>เข้าสู่ระบบแอดมิน</h1><p>ใช้บัญชีแอดมินเพื่อจัดการผลงาน</p>
            <label className="form-field">อีเมล<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="form-field">รหัสผ่าน<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {(loginError || authMessage) && <div className="admin-message error" role="alert">{loginError || authMessage}</div>}
            <button className="primary-button" type="submit" disabled={signingIn}>{signingIn ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}</button>
          </form>
        )}
      </main>
    )
  }

  return (
    <main className="page-shell admin-shell">
        <header className="site-header"><Link className="brand-lockup" to="/"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link><nav className="public-nav"><Link className="admin-link" to="/rate-card">Rate Card <span aria-hidden="true">↗</span></Link><Link className="admin-link" to="/">ดูหน้าสาธารณะ <span aria-hidden="true">↗</span></Link></nav></header>
      <div className="admin-content">
        <div className="admin-topline"><div><p className="section-kicker">PRIVATE AREA</p><h1 className="admin-heading">จัดการผลงาน</h1><p className="admin-subheading">เพิ่ม แก้ไข หรือลบรูปในแต่ละแพลตฟอร์ม</p></div><button className="secondary-button" type="button" onClick={handleSignOut}>ออกจากระบบ</button></div>
        {notice && <div className={`admin-message ${notice.kind}`} role="status">{notice.text}</div>}
        <section className="stats-importer panel" aria-labelledby="stats-import-title">
          <div className="stats-import-heading"><div><p className="section-kicker">SMART STATS IMPORTER</p><h2 id="stats-import-title">นำเข้ารูปสถิติช่อง</h2><p>วางภาพจาก TikTok, Facebook, Instagram หรือ YouTube ได้หลายรูปพร้อมกัน ระบบจะอ่านตัวเลขเบื้องต้นให้ตรวจแก้ก่อนบันทึก</p></div></div>
          <label className={`drop-zone stats-drop-zone ${draggingPlatform === 'smart-stats' ? 'dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDraggingPlatform('smart-stats') }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDraggingPlatform(null) }} onDrop={(event) => { event.preventDefault(); setDraggingPlatform(null); importStatsFiles(event.dataTransfer.files) }}>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { importStatsFiles(event.target.files); event.target.value = '' }} />
            <strong>โยนรูปสถิติที่นี่ หรือแตะเพื่อเลือกหลายรูป</strong><span>OCR ทำงานในเบราว์เซอร์ • ตรวจข้อมูลก่อนบันทึกทุกครั้ง</span>
          </label>
          {ocrStatus && <p className="ocr-progress" role="status"><span className="loader" aria-hidden="true" />{ocrStatus}</p>}
          {statsDrafts.length > 0 && <div className="stats-draft-list">
            {statsDrafts.map((draft) => <article className={`stats-draft-card ${draft.status === 'error' ? 'has-error' : ''}`} key={draft.id}>
              <img className="stats-draft-preview" src={draft.previewUrl} alt={`รูปสถิติ ${draft.file.name}`} />
              <div className="stats-draft-content">
                <div className="stats-draft-top"><strong>{draft.file.name}</strong><span className={draft.status === 'error' ? 'file-status error' : 'file-status'}>{draft.message || draft.ocrMessage}</span></div>
              <label className="form-field">แพลตฟอร์ม<select disabled={draft.status === 'saved'} value={draft.platform} onChange={(event) => updateStatsDraft(draft.id, { platform: event.target.value })}><option value="">เลือกแพลตฟอร์ม</option><option value="tiktok">TikTok</option><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option></select></label>
                <div className="stats-form-grid">
                  <label className="form-field">ช่วงสถิติ / Period<input disabled={draft.status === 'saved'} value={draft.periodLabel} onChange={(event) => updateStatsDraft(draft.id, { periodLabel: event.target.value })} placeholder="เช่น 30 วันที่ผ่านมา" /></label>
                  <label className="form-field">วันที่อัปเดต<input disabled={draft.status === 'saved'} type="date" value={draft.updatedAt} onChange={(event) => updateStatsDraft(draft.id, { updatedAt: event.target.value })} /></label>
                  <label className="form-field">Followers<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.followers} onChange={(event) => updateStatsDraft(draft.id, { followers: event.target.value })} /></label>
                  <label className="form-field">Recent Views<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.views} onChange={(event) => updateStatsDraft(draft.id, { views: event.target.value })} /></label>
                  <label className="form-field">Engagement รวม<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.engagementCount} onChange={(event) => updateStatsDraft(draft.id, { engagementCount: event.target.value })} /></label>
                  <label className="form-field">Likes<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.likes} onChange={(event) => updateStatsDraft(draft.id, { likes: event.target.value })} /></label>
                  <label className="form-field">Comments<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.comments} onChange={(event) => updateStatsDraft(draft.id, { comments: event.target.value })} /></label>
                  <label className="form-field">Shares<input disabled={draft.status === 'saved'} type="number" min="0" value={draft.shares} onChange={(event) => updateStatsDraft(draft.id, { shares: event.target.value })} /></label>
                </div>
                {draft.ocrText && <details className="ocr-details"><summary>ข้อความที่ OCR อ่านได้ (ตรวจทานได้)</summary><pre>{draft.ocrText}</pre></details>}
                <div className="stats-draft-actions"><span className="file-status">หลักฐานจะถูกบีบอัดและเก็บใน portfolio-media</span><button className="secondary-button" type="button" disabled={savingStats} onClick={() => removeStatsDraft(draft)}>เอาออก</button></div>
              </div>
            </article>)}
            <button className="primary-button stats-save-button" type="button" disabled={savingStats || statsDrafts.every((draft) => draft.status === 'saved')} onClick={saveStatsDrafts}>{savingStats ? 'กำลังบันทึกสถิติ…' : 'บันทึก & อัปเดตหน้าเว็บ Rate Card'}</button>
          </div>}
        </section>
        {platformGroups.map((group) => (
          <section className={`admin-content-group ${group.id === 'stats' ? 'stats-admin-group' : ''}`} key={group.id} aria-labelledby={`group-${group.id}`}>
            <div className="admin-group-heading"><h2 id={`group-${group.id}`}>{group.title}</h2><p>{group.description}</p></div>
            {group.platforms.map((platform) => {
              const platformItems = items.filter((item) => item.platform === platform.id)
              const drafts = uploads[platform.id] ?? []
              const captionLabel = group.id === 'stats' ? 'แคปชัน / วันที่อัปเดต (ระบุวันที่ในข้อความได้)' : 'แคปชัน'
              return (
                <section className="admin-platform-section panel" key={platform.id} aria-labelledby={`platform-${platform.id}`}>
                  <h3 className="admin-platform-heading" id={`platform-${platform.id}`}><span className={`platform-mark mark-${platform.id.replace('_stats', '')}`} aria-hidden="true">{platform.mark}</span>{platform.label}</h3>
                  <label className={`drop-zone ${draggingPlatform === platform.id ? 'dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDraggingPlatform(platform.id) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDraggingPlatform(null) }} onDrop={(event) => { event.preventDefault(); setDraggingPlatform(null); addFiles(platform.id, event.dataTransfer.files) }}>
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { addFiles(platform.id, event.target.files); event.target.value = '' }} />
                    <strong>ลากรูปมาวาง หรือแตะเพื่อเลือกรูป</strong><span>เลือกได้หลายไฟล์ • JPG, PNG, WebP</span>
                  </label>
                  {drafts.length > 0 && <div className="upload-queue">{drafts.map((entry) => (
                    <article className="upload-card" key={entry.id}>
                      <img className="upload-preview" src={entry.previewUrl} alt={`ตัวอย่าง ${entry.file.name}`} />
                      <label className="form-field">{captionLabel}<textarea maxLength={500} value={entry.caption} onChange={(event) => updateDraft(platform.id, entry.id, { caption: event.target.value })} /></label>
                      <label className="form-field">ลิงก์โพสต์ (เว้นว่างได้)<input type="url" placeholder="https://" value={entry.postUrl} onChange={(event) => updateDraft(platform.id, entry.id, { postUrl: event.target.value })} /></label>
                      <div className="upload-actions"><span className={`file-status ${entry.status === 'error' ? 'error' : entry.status === 'uploaded' ? 'success' : ''}`} role={entry.status === 'error' ? 'alert' : undefined}>{entry.message || entry.file.name}</span><div>{entry.status !== 'uploaded' && <button className="primary-button" type="button" disabled={entry.status === 'uploading'} onClick={() => uploadEntry(platform.id, entry)}>{entry.status === 'uploading' ? 'กำลังอัปโหลด…' : 'อัปโหลด'}</button>}<button className="secondary-button" type="button" disabled={entry.status === 'uploading'} onClick={() => removeDraft(platform.id, entry)}>เอาออก</button></div></div>
                    </article>
                  ))}</div>}
                  <h4 className="section-kicker" style={{ marginTop: 24 }}>รูปที่อัปโหลดแล้ว</h4>
                  {loadingItems ? <div className="manage-empty" role="status">กำลังโหลดรายการ</div> : listError ? <div className="manage-empty" role="alert">โหลดรายการไม่สำเร็จ กรุณาลองใหม่</div> : platformItems.length === 0 ? <div className="manage-empty">ยังไม่มีรูปในหมวดนี้</div> : (
                    <div className="managed-list">{platformItems.map((item) => <ManagedItem key={item.id} item={item} isStats={group.id === 'stats'} saving={savingItemId === item.id} onSave={saveItem} onDelete={() => setDeleteTarget(item)} />)}</div>
                  )}
                </section>
              )
            })}
          </section>
        ))}
      </div>
      <dialog className="confirm-dialog" ref={deleteDialogRef} onClose={() => setDeleteTarget(null)}>
        <h2>ยืนยันการลบรูป</h2><p>รายการและไฟล์รูปนี้จะถูกลบออกจากระบบ ต้องการดำเนินการต่อหรือไม่</p>
        <div className="confirm-actions"><button className="secondary-button" type="button" disabled={deleting} onClick={() => setDeleteTarget(null)}>ยกเลิก</button><button className="danger-button" type="button" disabled={deleting} onClick={confirmDelete}>{deleting ? 'กำลังลบ…' : 'ยืนยันลบ'}</button></div>
      </dialog>
    </main>
  )
}

function ManagedItem({ item, isStats, saving, onSave, onDelete }) {
  const [caption, setCaption] = useState(item.caption ?? '')
  const [postUrl, setPostUrl] = useState(item.post_url ?? '')
  useEffect(() => { setCaption(item.caption ?? ''); setPostUrl(item.post_url ?? '') }, [item.caption, item.post_url])
  return (
    <article className="managed-card">
      <img className="managed-preview" src={item.imageUrl} alt={item.caption || 'รูปผลงาน'} loading="lazy" />
      <label className="form-field">{isStats ? 'แคปชัน / วันที่อัปเดต (ระบุวันที่ในข้อความได้)' : 'แคปชัน'}<textarea maxLength={500} value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
      <label className="form-field">ลิงก์โพสต์<input type="url" placeholder="https://" value={postUrl} onChange={(event) => setPostUrl(event.target.value)} /></label>
      <div className="managed-actions"><button className="secondary-button" type="button" onClick={() => onSave(item, { caption, postUrl })} disabled={saving}>{saving ? 'กำลังบันทึก…' : 'บันทึก'}</button><button className="danger-button" type="button" onClick={onDelete} disabled={saving}>ลบ</button></div>
    </article>
  )
}

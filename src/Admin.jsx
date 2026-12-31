import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from './supabase.js'
import { prepareUploadImage } from './imageProcessing.js'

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
  const [session, setSession] = useState(null)
  const [authState, setAuthState] = useState(supabase ? 'checking' : 'missing')
  const [authMessage, setAuthMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [notice, setNotice] = useState(null)
  const [uploads, setUploads] = useState({})
  const [items, setItems] = useState([])
  const [loadingItems, setLoadingItems] = useState(false)
  const [listError, setListError] = useState(false)
  const [savingItemId, setSavingItemId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [draggingPlatform, setDraggingPlatform] = useState(null)
  const previewUrls = useRef(new Set())
  const deleteDialogRef = useRef(null)

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setAuthState(nextSession ? 'checking' : 'signed-out')
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setAuthState('signed-out')
        setAuthMessage('ตรวจสอบสถานะการเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่')
        return
      }
      setSession(data.session)
      setAuthState(data.session ? 'checking' : 'signed-out')
    }).catch(() => {
      if (active) {
        setAuthState('signed-out')
        setAuthMessage('ตรวจสอบสถานะการเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่')
      }
    })

    return () => { active = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user || authState !== 'checking') return undefined
    let active = true
    supabase.rpc('is_admin').then(async ({ data, error }) => {
      if (!active) return
      if (!error && data === true) {
        setAuthMessage('')
        setAuthState('authorized')
        return
      }
      setAuthMessage('บัญชีนี้ไม่มีสิทธิ์จัดการผลงาน')
      await supabase.auth.signOut()
      if (active) { setSession(null); setAuthState('denied') }
    }).catch(async () => {
      if (!active) return
      setAuthMessage('ตรวจสอบสิทธิ์ไม่สำเร็จ บัญชีนี้ถูกออกจากระบบแล้ว')
      await supabase.auth.signOut()
      if (active) { setSession(null); setAuthState('denied') }
    })
    return () => { active = false }
  }, [session, authState])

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

  async function handleSignIn(event) {
    event.preventDefault()
    if (!supabase || signingIn) return
    setSigningIn(true)
    setAuthMessage('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setAuthMessage('เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัสผ่าน')
      else setPassword('')
    } catch {
      setAuthMessage('เชื่อมต่อระบบเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setSigningIn(false)
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    try {
      const { error } = await supabase.auth.signOut()
      if (error) setNotice({ kind: 'error', text: 'ออกจากระบบไม่สำเร็จ กรุณาลองใหม่' })
      else { setItems([]); setNotice(null); setAuthState('signed-out') }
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
        {authState === 'checking' ? <section className="login-card panel" role="status"><h1>กำลังตรวจสอบสิทธิ์</h1><p>รอสักครู่</p></section> : (
          <form className="login-card panel" onSubmit={handleSignIn}>
            <img className="login-mascot" src={asset('mascot-empty.png')} alt="มาสคอต Ross" /><p className="section-kicker">PRIVATE AREA</p><h1>เข้าสู่ระบบแอดมิน</h1><p>ใช้บัญชีแอดมินเพื่อจัดการผลงาน</p>
            <label className="form-field">อีเมล<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="form-field">รหัสผ่าน<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {authMessage && <div className="admin-message error" role="alert">{authMessage}</div>}
            <button className="primary-button" type="submit" disabled={signingIn}>{signingIn ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}</button>
          </form>
        )}
      </main>
    )
  }

  return (
    <main className="page-shell admin-shell">
      <header className="site-header"><Link className="brand-lockup" to="/"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link><Link className="admin-link" to="/">ดูหน้าสาธารณะ <span aria-hidden="true">↗</span></Link></header>
      <div className="admin-content">
        <div className="admin-topline"><div><p className="section-kicker">PRIVATE AREA</p><h1 className="admin-heading">จัดการผลงาน</h1><p className="admin-subheading">เพิ่ม แก้ไข หรือลบรูปในแต่ละแพลตฟอร์ม</p></div><button className="secondary-button" type="button" onClick={handleSignOut}>ออกจากระบบ</button></div>
        {notice && <div className={`admin-message ${notice.kind}`} role="status">{notice.text}</div>}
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

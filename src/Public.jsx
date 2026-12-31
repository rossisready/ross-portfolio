import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from './supabase.js'

const platforms = [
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
const asset = (name) => `${import.meta.env.BASE_URL}assets/${name}`

export default function Public() {
  const [activePlatform, setActivePlatform] = useState('youtube')
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [loadError, setLoadError] = useState(false)
  const [statsItems, setStatsItems] = useState([])
  const [statsLoading, setStatsLoading] = useState(Boolean(supabase))
  const [statsError, setStatsError] = useState(false)
  const dialogRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    async function loadItems() {
      if (!supabase) { setItems([]); setLoading(false); return }
      setLoading(true)
      setLoadError(false)
      const { data, error } = await supabase.from('portfolio_items').select('id, platform, image_path, caption, post_url, created_at').eq('platform', activePlatform).order('created_at', { ascending: false })
      if (cancelled) return
      if (error) { setLoadError(true); setItems([]) }
      else setItems((data ?? []).map((item) => ({ ...item, imageUrl: supabase.storage.from('portfolio-media').getPublicUrl(item.image_path).data.publicUrl })))
      setLoading(false)
    }
    loadItems()
    return () => { cancelled = true }
  }, [activePlatform])

  useEffect(() => {
    let cancelled = false
    async function loadStats() {
      if (!supabase) { setStatsItems([]); setStatsLoading(false); return }
      setStatsLoading(true)
      setStatsError(false)
      try {
        const { data, error } = await supabase.from('portfolio_items')
          .select('id, platform, image_path, caption, post_url, created_at')
          .in('platform', statsPlatforms.map((platform) => platform.id))
          .order('created_at', { ascending: false })
        if (cancelled) return
        if (error) throw error
        setStatsItems((data ?? []).map((item) => ({
          ...item,
          imageUrl: supabase.storage.from('portfolio-media').getPublicUrl(item.image_path).data.publicUrl,
        })))
      } catch {
        if (!cancelled) { setStatsItems([]); setStatsError(true) }
      } finally {
        if (!cancelled) setStatsLoading(false)
      }
    }
    loadStats()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (selected) dialogRef.current?.showModal()
    else if (dialogRef.current?.open) dialogRef.current.close()
  }, [selected])

  useEffect(() => {
    const header = document.querySelector('.site-header')
    if (!header) return undefined
    const updateHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 8)
    updateHeader()
    window.addEventListener('scroll', updateHeader, { passive: true })
    return () => window.removeEventListener('scroll', updateHeader)
  }, [])

  return (
    <main className="page-shell">
      <header className="site-header">
        <Link className="brand-lockup" to="/" aria-label="Ross หน้าแรก"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link>
        <nav className="public-nav"><Link className="admin-link" to="/rate-card">Rate Card <span aria-hidden="true">↗</span></Link><Link className="admin-link" to="/admin">แอดมิน <span aria-hidden="true">↗</span></Link></nav>
      </header>
      <section className="intro hero panel" aria-labelledby="profile-title">
        <div className="eyebrow"><span className="status-dot" /> พื้นที่รวมผลงาน</div>
        <div className="intro-row"><div className="hero-copy">
          <p className="intro-kicker">CREATOR PORTFOLIO</p>
          <h1 id="profile-title">Ross (rossisready)</h1>
          <p className="creator-tagline">Gaming Content Creator &amp; Streamer</p>
          <p className="bio">ครีเอเตอร์สายเกมที่ชอบหยิบเกมอินดี้สุดปั่น เกมโคออปชวนหัวร้อน และจังหวะฮาๆ มาเล่าในสไตล์สั้นกระชับ ดูจบไว พร้อมเสิร์ฟความสนุกบน YouTube, TikTok, Instagram และ Facebook</p>
        </div><div className="hero-mascot"><img src={asset('mascot-hero.png')} alt="มาสคอต Ross" /></div></div>
      </section>
      <section className="work-section" aria-labelledby="work-title">
        <div className="section-heading"><div><p className="section-kicker">SELECTED WORK</p><h2 id="work-title">ผลงาน</h2></div><span className="item-count">{items.length.toString().padStart(2, '0')} รายการ</span></div>
        <div className="platform-tabs" role="tablist" aria-label="เลือกแพลตฟอร์ม">
          {platforms.map((platform) => <button className={`platform-tab ${activePlatform === platform.id ? 'active' : ''}`} key={platform.id} type="button" role="tab" aria-selected={activePlatform === platform.id} onClick={() => setActivePlatform(platform.id)}><span className={`platform-mark mark-${platform.id}`} aria-hidden="true">{platform.mark}</span>{platform.label}</button>)}
        </div>
        {loading ? <div className="empty-state panel" role="status"><span className="loader" />กำลังโหลดผลงาน</div>
          : loadError ? <div className="empty-state panel" role="status">โหลดข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งภายหลัง</div>
            : items.length === 0 ? <div className="empty-state panel"><img className="empty-mascot" src={asset('mascot-empty.png')} alt="" /><strong>ยังไม่มีผลงานในหมวดนี้</strong><span>ผลงานใหม่จะแสดงที่นี่</span></div>
              : <div className="work-grid">{items.map((item, index) => <button className="work-card panel" key={item.id} type="button" onClick={() => setSelected(item)} aria-label={`เปิดผลงาน ${index + 1}`}><span className="work-image-wrap"><img src={item.imageUrl} alt={item.caption || 'ภาพผลงาน'} loading="lazy" /></span><span className="work-card-caption">{item.caption || 'เปิดดูผลงาน'} <span aria-hidden="true">↗</span></span></button>)}</div>}
      </section>
      <section className="stats-section" aria-labelledby="stats-title">
        <div className="section-heading"><div><p className="section-kicker">CHANNEL PERFORMANCE</p><h2 id="stats-title">สถิติช่อง &amp; การมีส่วนร่วม (Engagement)</h2></div></div>
        <p className="stats-intro">ข้อมูลสถิติช่องและการมีส่วนร่วมสำหรับผู้สนับสนุน</p>
        {statsLoading ? <div className="empty-state panel" role="status"><span className="loader" />กำลังโหลดสถิติช่อง</div>
          : statsError ? <div className="empty-state panel" role="alert">โหลดข้อมูลสถิติไม่สำเร็จ ลองใหม่อีกครั้งภายหลัง</div>
            : statsItems.length === 0 ? <div className="empty-state panel"><img className="empty-mascot" src={asset('mascot-empty.png')} alt="" /><strong>ยังไม่มีรูปสถิติช่อง</strong><span>สถิติ Engagement ที่เพิ่มจากหน้าแอดมินจะแสดงที่นี่</span></div>
              : statsPlatforms.map((platform) => {
                const platformItems = statsItems.filter((item) => item.platform === platform.id)
                if (platformItems.length === 0) return null
                return <div className="stats-platform" key={platform.id}>
                  <h3><span className={`platform-mark mark-${platform.id.replace('_stats', '')}`} aria-hidden="true">{platform.mark}</span>{platform.label}</h3>
                  <div className="work-grid stats-grid">{platformItems.map((item, index) => <button className="work-card panel stats-card" key={item.id} type="button" onClick={() => setSelected(item)} aria-label={`ขยายรูปสถิติ ${platform.label} ${index + 1}`}><span className="work-image-wrap"><img src={item.imageUrl} alt={item.caption || `สถิติ ${platform.label}`} loading="lazy" /></span><span className="work-card-caption">{item.caption || 'เปิดดูสถิติ'}</span></button>)}</div>
                </div>
              })}
      </section>
      <footer className="site-footer"><span>ROSS / ROSSISREADY</span><span>© {new Date().getFullYear()}</span></footer>
      <dialog className="image-dialog" ref={dialogRef} onClose={() => setSelected(null)} onClick={(event) => { if (event.target === dialogRef.current) setSelected(null) }}>
        {selected && <div className="dialog-content"><button className="dialog-close" type="button" onClick={() => setSelected(null)} aria-label="ปิด">×</button><img className="dialog-image" src={selected.imageUrl} alt={selected.caption || 'ภาพผลงาน'} /><div className="dialog-caption-row"><p>{selected.caption || 'ผลงานจาก Ross'}</p>{selected.post_url && <a className="post-link" href={selected.post_url} target="_blank" rel="noreferrer">ดูโพสต์จริง <span aria-hidden="true">↗</span></a>}</div></div>}
      </dialog>
    </main>
  )
}

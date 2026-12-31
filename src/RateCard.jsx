import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from './supabase.js'

const platforms = [
  { id: 'tiktok', label: 'TikTok', mark: '♪' },
  { id: 'facebook', label: 'Facebook', mark: 'f' },
  { id: 'instagram', label: 'Instagram', mark: 'IG' },
  { id: 'youtube', label: 'YouTube', mark: 'YT' },
]
const asset = (name) => `${import.meta.env.BASE_URL}assets/${name}`
const numberFormat = new Intl.NumberFormat('th-TH', { notation: 'compact', maximumFractionDigits: 1 })
const formatMetric = (value) => Number(value) > 0 ? `${numberFormat.format(Number(value))}+` : '—'

export default function RateCard() {
  const [stats, setStats] = useState([])
  const [loading, setLoading] = useState(Boolean(supabase))
  const [loadError, setLoadError] = useState(false)
  const [selected, setSelected] = useState(null)
  const [copied, setCopied] = useState(false)
  const dialogRef = useRef(null)

  useEffect(() => {
    let active = true
    async function loadStats() {
      if (!supabase) { setLoading(false); return }
      setLoading(true)
      setLoadError(false)
      try {
        const { data, error } = await supabase.from('channel_stats')
          .select('id, platform, period_label, followers, views, engagement_count, extra_metrics, screenshot_url, updated_at')
          .order('updated_at', { ascending: false })
        if (error) throw error
        if (active) setStats(data ?? [])
      } catch {
        if (active) { setStats([]); setLoadError(true) }
      } finally {
        if (active) setLoading(false)
      }
    }
    loadStats()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (selected) dialogRef.current?.showModal()
    else if (dialogRef.current?.open) dialogRef.current.close()
  }, [selected])

  const latestStats = useMemo(() => platforms.map((platform) => ({
    platform,
    stat: stats.find((item) => item.platform === platform.id) ?? null,
  })), [stats])

  const totals = useMemo(() => latestStats.reduce((result, { stat }) => {
    if (!stat) return result
    return {
      followers: result.followers + Number(stat.followers || 0),
      views: result.views + Number(stat.views || 0),
      engagement: result.engagement + Number(stat.engagement_count || 0),
    }
  }, { followers: 0, views: 0, engagement: 0 }), [latestStats])

  async function copyLineId() {
    try {
      await navigator.clipboard.writeText('@rossisready')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="page-shell rate-card-page">
      <header className="site-header">
        <Link className="brand-lockup" to="/" aria-label="Ross หน้าแรก"><img className="brand-avatar" src={asset('mascot-avatar.png')} alt="" /><span className="wordmark">ROSS<span>.</span></span></Link>
        <div className="rate-nav"><Link className="admin-link" to="/">ผลงาน <span aria-hidden="true">↗</span></Link><Link className="admin-link" to="/admin">แอดมิน <span aria-hidden="true">↗</span></Link></div>
      </header>

      <section className="rate-hero panel">
        <div className="rate-hero-copy">
          <p className="section-kicker">SMART WEB RATE CARD</p>
          <h1>Ross <span>(rossisready)</span></h1>
          <p className="rate-tagline">Gaming Content Creator &amp; Streamer</p>
          <p>ครีเอเตอร์สายเกม เน้นคลิปสั้นเกม Co-op และเกมอินดี้ เล่าโมเมนต์ตลกแบบเป็นกันเอง เข้าถึงสายเกมเมอร์บน TikTok, Facebook, Instagram และ YouTube</p>
        </div>
        <img className="rate-mascot" src={asset('mascot-hero.png')} alt="มาสคอต Ross" />
      </section>

      <section className="rate-stats-section" aria-labelledby="reach-title">
        <div className="rate-section-title"><div><p className="section-kicker">AUDIENCE &amp; PERFORMANCE</p><h2 id="reach-title">ภาพรวมช่อง</h2></div><span>อัปเดตจากภาพสถิติหลังบ้าน</span></div>
        <div className="rate-summary-grid">
          <article className="rate-summary-card"><span>Total Followers</span><strong>{loading ? '…' : formatMetric(totals.followers)}</strong></article>
          <article className="rate-summary-card"><span>Total Recent Views</span><strong>{loading ? '…' : formatMetric(totals.views)}</strong></article>
          <article className="rate-summary-card"><span>Total Engagement</span><strong>{loading ? '…' : formatMetric(totals.engagement)}</strong></article>
        </div>
        {loadError ? <div className="rate-state" role="alert">โหลดสถิติไม่สำเร็จ กรุณาตรวจว่าตาราง channel_stats พร้อมใช้งานแล้ว</div>
          : !loading && stats.length === 0 ? <div className="rate-state">ยังไม่มีตัวเลขสถิติ กรุณาเพิ่มภาพหลังบ้านจาก Smart Stats Importer ในหน้าแอดมิน</div> : null}
        <div className="rate-platform-grid">
          {latestStats.map(({ platform, stat }) => <article className="rate-platform-card panel" key={platform.id}>
            <h3><span className={`platform-mark mark-${platform.id}`} aria-hidden="true">{platform.mark}</span>{platform.label}</h3>
            {stat ? <>
              <p className="rate-period">{stat.period_label}</p>
              <dl className="rate-metrics"><div><dt>Followers</dt><dd>{formatMetric(stat.followers)}</dd></div><div><dt>Recent Views</dt><dd>{formatMetric(stat.views)}</dd></div><div><dt>Engagement</dt><dd>{formatMetric(stat.engagement_count)}</dd></div></dl>
              {stat.extra_metrics && <p className="rate-extra-metrics">Likes {formatMetric(stat.extra_metrics.likes)} · Comments {formatMetric(stat.extra_metrics.comments)} · Shares {formatMetric(stat.extra_metrics.shares)}</p>}
              {stat.screenshot_url && <button className="proof-button" type="button" onClick={() => setSelected(stat)}><img src={stat.screenshot_url} alt="" loading="lazy" /><span>ดูรูปหลักฐาน <b aria-hidden="true">↗</b></span></button>}
            </> : <p className="rate-no-data">ยังไม่มีข้อมูลอัปเดต</p>}
          </article>)}
        </div>
      </section>

      <section className="rate-packages" aria-labelledby="packages-title">
        <div className="rate-section-title"><div><p className="section-kicker">COLLABORATION</p><h2 id="packages-title">แพ็กเกจและราคา</h2></div></div>
        <div className="package-grid">
          <article className="package-card package-featured"><span>01</span><h3>Fast-Closing Package</h3><p>Cross-Post ครบ 4 แพลตฟอร์ม</p><strong>1,200 ฿<small>/คลิป</small></strong><ul><li>TikTok</li><li>Facebook</li><li>Instagram</li><li>YouTube Shorts</li></ul></article>
          <article className="package-card"><span>02</span><h3>TikTok Video</h3><p>วิดีโอสั้น 30–60 วินาที</p><strong>1,000 ฿<small>/คลิป</small></strong></article>
          <article className="package-card"><span>03</span><h3>YouTube</h3><p>Shorts หรือคลิปเจาะลึก 1–3 นาที</p><strong>1,200 ฿<small>/คลิป</small></strong></article>
        </div>
        <p className="rate-note">ฟรีสิทธิ์ Buy Assets &amp; Gen Code สำหรับยิง Ads 3 เดือน</p>
      </section>

      <section className="rate-timeline" aria-labelledby="timeline-title">
        <div className="rate-section-title"><div><p className="section-kicker">HOW WE WORK</p><h2 id="timeline-title">Timeline &amp; เงื่อนไข</h2></div></div>
        <div className="timeline-grid"><article><span>01</span><h3>Storyline</h3><p>วางแนวคิดและโครงเรื่อง 1–3 วัน</p></article><article><span>02</span><h3>Draft</h3><p>ส่งร่างแรกภายใน 3–7 วัน</p></article><article><span>03</span><h3>Revision</h3><p>แก้ไขงานฟรี 2 ครั้ง</p></article></div>
      </section>

      <section className="rate-contact panel" aria-labelledby="contact-title">
        <div><p className="section-kicker">LET'S CREATE SOMETHING FUN</p><h2 id="contact-title">สนใจร่วมงานกับ Ross?</h2></div>
        <div className="contact-links"><a href="mailto:rossvibehub@gmail.com">rossvibehub@gmail.com</a><a href="tel:+66641696848">064-169-6848</a><div className="line-copy"><span>LINE: @rossisready</span><button className="secondary-button" type="button" onClick={copyLineId}>{copied ? 'คัดลอกแล้ว' : 'คัดลอก LINE ID'}</button></div></div>
      </section>

      <footer className="site-footer"><span>ROSS / ROSSISREADY</span><Link to="/">กลับหน้าเว็บ</Link></footer>
      <dialog className="image-dialog" ref={dialogRef} onClose={() => setSelected(null)} onClick={(event) => { if (event.target === dialogRef.current) setSelected(null) }}>
        {selected && <div className="dialog-content"><button className="dialog-close" type="button" onClick={() => setSelected(null)} aria-label="ปิด">×</button><img className="dialog-image" src={selected.screenshot_url} alt={`รูปสถิติ ${selected.platform}`} /><div className="dialog-caption-row"><p>{selected.platform} · {selected.period_label}</p></div></div>}
      </dialog>
    </main>
  )
}

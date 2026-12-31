import { Link } from 'react-router'

export default function Admin() {
  return <main className="page-shell admin-shell"><header className="site-header"><Link className="wordmark" to="/">ROSS<span>.</span></Link><Link className="admin-link" to="/">กลับหน้าหลัก <span aria-hidden="true">↗</span></Link></header><section className="admin-placeholder panel"><div className="admin-lock" aria-hidden="true">⌁</div><p className="section-kicker">PRIVATE AREA</p><h1>ระบบแอดมิน</h1><p>ระบบแอดมินจะเปิดใน Task #2</p></section></main>
}

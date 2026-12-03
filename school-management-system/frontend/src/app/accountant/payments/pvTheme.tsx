'use client';
// Bảng màu mới cho khu Phiếu chi: xanh ngọc + vàng ấm. Chỉ chồng lên giao diện cũ, không sửa code cũ.
// Dùng: import PvTheme from './pvTheme';  rồi đặt <PvTheme /> ngay đầu phần return của trang.
export default function PvTheme() {
    return <style>{`
.ta-page{--pv-main:#0f766e;--pv-main2:#14b8a6;--pv-soft:#e6f6f3;--pv-line:#d3e6e2;--pv-gold:#ca8a04;--pv-ink:#0b2f2c}
.ta-page .pv-grid>*{border:1px solid var(--pv-line);border-radius:20px;box-shadow:0 14px 34px -22px rgba(15,118,110,.45);background:#fff}
.ta-page .pv-kpis{gap:14px}
.ta-page .pv-kpi{position:relative;overflow:hidden;background:#fff;border:1px solid var(--pv-line);border-radius:20px;box-shadow:0 14px 34px -24px rgba(15,118,110,.5);transition:transform .16s,box-shadow .16s}
.ta-page a.pv-kpi:hover{transform:translateY(-3px);box-shadow:0 20px 40px -22px rgba(15,118,110,.6)}
.ta-page .pv-kpi::before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--acc,var(--pv-main))}
.ta-page .pv-kpi b{color:var(--pv-ink)}
.ta-page .pv-kpi .ic{background:var(--accbg,var(--pv-soft));color:var(--acc,var(--pv-main));border-radius:12px}
.ta-page .pv-kpi.t-amber{--acc:#d97706;--accbg:#fff4de}
.ta-page .pv-kpi.t-sky{--acc:#0284c7;--accbg:#e1f2fc}
.ta-page .pv-kpi.t-rose{--acc:#e11d48;--accbg:#ffe4ea}
.ta-page .pv-kpi.t-gold{--acc:#ca8a04;--accbg:#fdf3c8}
.ta-page .pv-kpi.hero{background:linear-gradient(135deg,#0b5f58 0%,#0f766e 45%,#14b8a6 100%);border:0;color:#fff;box-shadow:0 22px 40px -22px rgba(15,118,110,.8)}
.ta-page .pv-kpi.hero::before{display:none}
.ta-page .pv-kpi.hero b,.ta-page .pv-kpi.hero small,.ta-page .pv-kpi.hero em{color:#fff}
.ta-page .pv-kpi.hero .ic{background:rgba(255,255,255,.2);color:#fff}
.ta-page .pv-alert{border-radius:14px;border:1px solid transparent}
.ta-page .pv-alert.t-bad,.ta-page .pv-alert.t-red,.ta-page .pv-alert.t-high,.ta-page .pv-alert.t-danger{background:#fff0f2;border-color:#fecdd6;color:#9f1239}
.ta-page .pv-alert.t-warn,.ta-page .pv-alert.t-amber,.ta-page .pv-alert.t-medium,.ta-page .pv-alert.t-warning{background:#fff8e6;border-color:#fde6a8;color:#92580a}
.ta-page .pv-alert.t-info,.ta-page .pv-alert.t-low,.ta-page .pv-alert.t-sky,.ta-page .pv-alert.t-gray{background:#eef7f6;border-color:var(--pv-line);color:#0b4f4a}
.ta-page .pv-li{border-color:var(--pv-line);border-radius:14px;background:#fbfefd}
.ta-page .pv-li:hover{border-color:var(--pv-main2);background:#effaf8}
.ta-page .pv-money{color:var(--pv-main)}
.ta-page .ta-link{color:var(--pv-main);font-weight:700}
.ta-page .pv-h4{color:var(--pv-ink)}
.ta-page .pv-ok{background:var(--pv-soft);color:var(--pv-main);border-radius:14px}
.ta-page .pv-tl li i{background:var(--pv-main2)}
`}</style>;
}
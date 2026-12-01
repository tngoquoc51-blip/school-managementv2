// Tự sinh từ finance.css – nhúng thẳng vào trang để không phụ thuộc cách Next.js nạp file CSS.
export const FINANCE_CSS = `/* ===== Hồ sơ tài chính học sinh - giao diện toàn màn hình ===== */
.fx-root{
  --bg:#f1f6f9; --bg2:#e5eef3; --card:#ffffff; --card2:#f8f9fe; --line:#e4e8f4; --text:#121a33; --muted:#46506e;
  --brand:#0a7ea4; --brand2:#0e9f9a; --teal:#0ea5a4; --ok:#059669; --ok-bg:#d9f7ea; --warn:#d97706; --warn-bg:#fdf0d5;
  --bad:#e11d48; --bad-bg:#fde0e7; --info:#2563eb; --info-bg:#dfeaff; --none:#8892ad; --none-bg:#eceff7;
  --side1:#07253f; --side2:#0b4a66; --shadow:0 1px 2px rgba(18,26,51,.05),0 8px 24px -8px rgba(40,50,110,.14);
  --shadow-lg:0 2px 4px rgba(18,26,51,.06),0 24px 48px -12px rgba(40,50,110,.28); --r:16px;
  display:block; background:transparent; color:var(--text);
  font-family:"Inter","Segoe UI",system-ui,-apple-system,Roboto,sans-serif; font-size:16px; line-height:1.5; font-weight:500;
}
.fx-root[data-theme="dark"]{
  --bg:#07182a; --bg2:#0b2237; --card:#0e2a42; --card2:#123350; --line:#1d4261; --text:#e6f1f8; --muted:#8fb0c8;
  --ok-bg:#0f3a2d; --warn-bg:#40300f; --bad-bg:#47162a; --info-bg:#14305e; --none-bg:#222a49;
  --shadow:0 1px 2px rgba(0,0,0,.3),0 10px 30px -10px rgba(0,0,0,.6); --shadow-lg:0 24px 60px -12px rgba(0,0,0,.75);
}
.fx-nav a.on svg{color:#f59e0b}
.fx-root *{box-sizing:border-box} .fx-root a{color:inherit;text-decoration:none}
.fx-root button{font:inherit;cursor:pointer} .fx-root input,.fx-root select,.fx-root textarea{font:inherit;color:inherit}
.fx-root ::-webkit-scrollbar{width:10px;height:10px} .fx-root ::-webkit-scrollbar-thumb{background:var(--line);border-radius:10px;border:2px solid transparent;background-clip:content-box}

/* ---- Sidebar ---- */
.fx-side{width:264px;flex:none;background:linear-gradient(170deg,var(--side1),var(--side2));color:#dfe4ff;display:flex;flex-direction:column;padding:18px 14px;gap:6px;overflow:auto;transition:transform .25s}
.fx-brand{display:flex;gap:12px;align-items:center;padding:6px 8px 16px}
.fx-logo{width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#fbbf24,#f59e0b);display:grid;place-items:center;color:#fff;box-shadow:0 8px 20px -6px rgba(245,158,11,.6)}
.fx-brand b{display:block;font-size:15px;color:#fff} .fx-brand small{opacity:.65;font-size:12px}
.fx-nav-title{font-size:11px;letter-spacing:.09em;text-transform:uppercase;opacity:.5;padding:14px 10px 4px}
.fx-nav a,.fx-nav button.fx-link{display:flex;align-items:center;gap:11px;width:100%;padding:10px 12px;border-radius:12px;color:#cdd4ff;background:none;border:0;text-align:left;transition:.18s}
.fx-nav a:hover,.fx-nav button.fx-link:hover{background:rgba(255,255,255,.09);color:#fff;transform:translateX(2px)}
.fx-nav a.on{background:#fff;color:#07253f;font-weight:700;box-shadow:0 8px 18px -8px rgba(0,0,0,.45)}
.fx-nav .cnt{margin-left:auto;font-size:11px;background:rgba(255,255,255,.14);padding:1px 8px;border-radius:99px}
.fx-nav .cnt.hot{background:#f43f5e;color:#fff}
.fx-side-foot{margin-top:auto;padding:12px 8px 0;border-top:1px solid rgba(255,255,255,.12);font-size:12px;opacity:.75}

/* ---- Main ---- */
.fx-main{flex:1;min-width:0;display:flex;flex-direction:column;background:radial-gradient(1200px 500px at 85% -10%,rgba(14,159,154,.10),transparent 60%),var(--bg)}
.fx-top{height:64px;flex:none;display:flex;align-items:center;gap:12px;padding:0 24px;background:color-mix(in srgb,var(--card) 82%,transparent);backdrop-filter:blur(14px);border-bottom:1px solid var(--line);position:relative;z-index:5}
.fx-burger{display:none}
.fx-crumb{display:flex;align-items:center;gap:8px;color:var(--muted);min-width:0;white-space:nowrap;overflow:hidden}
.fx-crumb b{color:var(--text)} .fx-crumb a:hover{color:var(--brand)}
.fx-grow{flex:1}
.fx-iconbtn{width:40px;height:40px;border-radius:12px;border:1px solid var(--line);background:var(--card);display:grid;place-items:center;color:var(--muted);position:relative;transition:.18s}
.fx-iconbtn:hover{color:var(--brand);transform:translateY(-1px);box-shadow:var(--shadow)}
.fx-dot{position:absolute;top:-5px;right:-5px;min-width:19px;height:19px;border-radius:99px;background:#f43f5e;color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;padding:0 5px;border:2px solid var(--card)}
.fx-user{display:flex;align-items:center;gap:10px;padding:4px 12px 4px 4px;border:1px solid var(--line);border-radius:99px;background:var(--card)}
.fx-ava{width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;display:grid;place-items:center;font-weight:700;font-size:12px;flex:none}
.fx-content{flex:1;overflow:auto;padding:24px 28px 48px}
.fx-wrap{max-width:1500px;margin:0 auto;display:flex;flex-direction:column;gap:20px}

/* ---- Pop-over (bell) ---- */
.fx-pop{position:absolute;right:0;top:50px;width:380px;max-width:92vw;background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-lg);overflow:hidden;animation:fx-in .18s ease}
.fx-pop h4{margin:0;padding:14px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between}
.fx-pop-list{max-height:420px;overflow:auto}
.fx-note{display:flex;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);cursor:pointer;transition:.15s}
.fx-note:hover{background:var(--card2)}
.fx-note i{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none;font-style:normal}
.fx-note b{display:block;font-size:13px} .fx-note span{color:var(--muted);font-size:12px}

/* ---- Cards / headings ---- */
.fx-card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);transition:transform .2s,box-shadow .2s}
.fx-card.lift:hover{transform:translateY(-3px);box-shadow:var(--shadow-lg)}
.fx-pad{padding:18px 20px}
.fx-h1{font-size:32px;font-weight:800;letter-spacing:-.02em;margin:0}
.fx-h2{font-size:19px;font-weight:800;margin:0}
.fx-sub{color:var(--muted);margin:4px 0 0;font-size:15.5px;font-weight:600}
.fx-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.fx-between{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.fx-col{display:flex;flex-direction:column;gap:12px}
.fx-grid{display:grid;gap:16px}
.fx-g2{grid-template-columns:repeat(2,minmax(0,1fr))} .fx-g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.fx-g-main{grid-template-columns:minmax(0,1.55fr) minmax(0,1fr)}
.fx-muted{color:var(--muted)} .fx-small{font-size:13.5px} .fx-num{font-variant-numeric:tabular-nums;white-space:nowrap}
.fx-strong{font-weight:700} .fx-right{text-align:right}

/* ---- KPI ---- */
.fx-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px}
.fx-kpi{padding:18px 20px;position:relative;overflow:hidden}
.fx-kpi::after{content:"";position:absolute;right:-30px;top:-30px;width:110px;height:110px;border-radius:50%;background:var(--tint,rgba(79,70,229,.10))}
.fx-kpi small{color:var(--muted);font-size:14.5px;font-weight:700;display:flex;gap:8px;align-items:center}
.fx-kpi .v{font-size:29px;font-weight:800;letter-spacing:-.02em;margin:8px 0 2px;font-variant-numeric:tabular-nums}
.fx-kpi .s{color:var(--muted);font-size:13.5px;font-weight:600}
.fx-kpi .ic{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:var(--tint);color:var(--c)}

/* ---- Buttons / inputs ---- */
.fx-btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);font-weight:700;font-size:15px;transition:.18s;white-space:nowrap}
.fx-btn:hover{transform:translateY(-1px);box-shadow:var(--shadow);border-color:color-mix(in srgb,var(--brand) 40%,var(--line))}
.fx-btn:disabled{opacity:.55;cursor:not-allowed;transform:none;box-shadow:none}
.fx-btn.pri{background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;border-color:transparent;box-shadow:0 10px 22px -10px var(--brand)}
.fx-btn.ok{background:linear-gradient(135deg,#10b981,#059669);color:#fff;border-color:transparent;box-shadow:0 10px 22px -10px #059669}
.fx-btn.bad{background:var(--bad-bg);color:var(--bad);border-color:transparent}
.fx-btn.sm{height:32px;padding:0 12px;font-size:13.5px;border-radius:10px}
.fx-btn.ghost{background:transparent;border-color:transparent}
.fx-in,.fx-sel,.fx-ta{height:40px;width:100%;padding:0 12px;border:1px solid var(--line);background:var(--card);border-radius:12px;outline:none;transition:.15s}
.fx-ta{height:auto;padding:10px 12px;resize:vertical;min-height:84px}
.fx-in:focus,.fx-sel:focus,.fx-ta:focus{border-color:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 18%,transparent)}
.fx-search{position:relative;flex:1;min-width:240px} .fx-search svg{position:absolute;left:12px;top:11px;color:var(--muted)} .fx-search .fx-in{padding-left:40px}
.fx-field{display:flex;flex-direction:column;gap:6px} .fx-field>label{font-weight:700;font-size:14px;color:var(--muted)}
.fx-field .err{color:var(--bad);font-size:12px}
.fx-seg{display:flex;gap:8px;flex-wrap:wrap}
.fx-pill{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;border:1px solid var(--line);background:var(--card);font-weight:700;font-size:14.5px;color:var(--muted);transition:.15s}
.fx-pill:hover{color:var(--text)} .fx-pill.on{background:var(--text);color:var(--card);border-color:var(--text)}
.fx-pill b{font-size:12.5px;background:var(--bg2);color:var(--muted);padding:1px 8px;border-radius:99px} .fx-pill.on b{background:rgba(255,255,255,.2);color:inherit}

/* ---- Chips ---- */
.fx-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:99px;font-size:13px;font-weight:800;white-space:nowrap}
.fx-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.fx-chip.paid,.fx-chip.confirmed,.fx-chip.kept,.fx-chip.sent,.fx-chip.answered,.fx-chip.success{background:var(--ok-bg);color:var(--ok)}
.fx-chip.debt,.fx-chip.unpaid,.fx-chip.partial,.fx-chip.pending,.fx-chip.queued,.fx-chip.open{background:var(--warn-bg);color:var(--warn)}
.fx-chip.overdue,.fx-chip.broken,.fx-chip.rejected,.fx-chip.cancelled{background:var(--bad-bg);color:var(--bad)}
.fx-chip.none,.fx-chip.done,.fx-chip.read{background:var(--none-bg);color:var(--none)}
.fx-chip.info,.fx-chip.approved{background:var(--info-bg);color:var(--info)}
.fx-tag{display:inline-flex;gap:4px;align-items:center;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:8px;background:var(--info-bg);color:var(--info)}
.fx-tag.w{background:var(--warn-bg);color:var(--warn)} .fx-tag.g{background:var(--ok-bg);color:var(--ok)}

/* ---- Progress ---- */
.fx-bar{height:8px;background:var(--bg2);border-radius:99px;overflow:hidden;min-width:90px}
.fx-bar>i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#10b981,#34d399);transition:width .5s}
.fx-bar>i.mid{background:linear-gradient(90deg,#f59e0b,#fbbf24)} .fx-bar>i.low{background:linear-gradient(90deg,#f43f5e,#fb7185)}
.fx-stack{display:flex;height:12px;border-radius:99px;overflow:hidden;background:var(--bg2)}
.fx-stack i{display:block;height:100%;transition:width .5s}
.fx-legend{display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;color:var(--muted);font-size:14px;font-weight:600}
.fx-legend span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--c);margin-right:7px}
.fx-ring{--p:0;width:92px;height:92px;border-radius:50%;background:conic-gradient(var(--c,#10b981) calc(var(--p)*1%),var(--bg2) 0);display:grid;place-items:center;flex:none}
.fx-ring>div{width:72px;height:72px;border-radius:50%;background:var(--card);display:grid;place-items:center;font-weight:800;font-size:17px}

/* ---- Table ---- */
.fx-tw{overflow:auto;border-radius:var(--r)}
.fx-table{width:100%;border-collapse:separate;border-spacing:0}
.fx-table th{position:sticky;top:0;background:var(--card2);color:var(--muted);font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:14px 14px;border-bottom:1px solid var(--line);white-space:nowrap;z-index:1;user-select:none}
.fx-table th.s{cursor:pointer} .fx-table th.s:hover{color:var(--brand)}
.fx-table td{font-weight:600;padding:14px 14px;border-bottom:1px solid var(--line);vertical-align:middle}
.fx-table tbody tr{transition:.15s} .fx-table tbody tr.click{cursor:pointer}
.fx-table tbody tr:hover{background:color-mix(in srgb,var(--brand) 5%,var(--card))}
.fx-table tbody tr:last-child td{border-bottom:0}
.fx-r{text-align:right}
.fx-who{display:flex;align-items:center;gap:12px} .fx-who b{display:block} .fx-who small{color:var(--muted);font-size:13px;font-weight:600}
.fx-pager{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-top:1px solid var(--line);flex-wrap:wrap;color:var(--muted)}
.fx-pages{display:flex;gap:6px}
.fx-pages button{min-width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--card);font-weight:600}
.fx-pages button.on{background:var(--brand);color:#fff;border-color:var(--brand)} .fx-pages button:disabled{opacity:.4;cursor:not-allowed}

/* ---- Detail hero ---- */
.fx-hero{padding:22px 24px;border-radius:22px;color:#fff;background:linear-gradient(120deg,#07253f 0%,#0a6c8f 60%,#0e9f9a 130%);box-shadow:var(--shadow-lg);position:relative;overflow:hidden}
.fx-hero::before{content:"";position:absolute;right:-60px;top:-80px;width:300px;height:300px;border-radius:50%;background:rgba(255,255,255,.09)}
.fx-hero .fx-ava{width:68px;height:68px;font-size:24px;background:rgba(255,255,255,.2);border:2px solid rgba(255,255,255,.5)}
.fx-hero h1{margin:0;font-size:26px;letter-spacing:-.02em} .fx-hero .meta{display:flex;gap:16px;flex-wrap:wrap;opacity:.9;margin-top:6px;font-size:13px}
.fx-hero .fx-btn{background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.28)} .fx-hero .fx-btn:hover{background:rgba(255,255,255,.26)}
.fx-hero .fx-btn.solid{background:#fff;color:#07253f;border-color:#fff}
.fx-hero .fx-sel{background:rgba(255,255,255,.15);border-color:rgba(255,255,255,.3);color:#fff;width:auto;height:36px} .fx-hero .fx-sel option{color:#111}
.fx-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:20px;position:relative}
.fx-sum div{background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:12px 14px}
.fx-sum small{opacity:.8;display:block} .fx-sum b{font-size:20px;font-variant-numeric:tabular-nums}
.fx-alerts{display:flex;flex-direction:column;gap:10px}
.fx-alert{display:flex;gap:14px;align-items:center;padding:12px 16px;border-radius:14px;border:1px solid;font-weight:500;flex-wrap:wrap}
.fx-alert .grow{flex:1;min-width:200px}
.fx-alert.bad{background:var(--bad-bg);color:var(--bad);border-color:color-mix(in srgb,var(--bad) 30%,transparent)}
.fx-alert.warn{background:var(--warn-bg);color:var(--warn);border-color:color-mix(in srgb,var(--warn) 30%,transparent)}
.fx-alert.info{background:var(--info-bg);color:var(--info);border-color:color-mix(in srgb,var(--info) 30%,transparent)}

/* ---- Tabs ---- */
.fx-tabs{display:flex;gap:4px;padding:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:auto;box-shadow:var(--shadow)}
.fx-tab{display:flex;align-items:center;gap:8px;padding:11px 17px;border-radius:12px;border:0;background:none;color:var(--muted);font-weight:700;font-size:15px;white-space:nowrap;transition:.15s}
.fx-tab:hover{color:var(--text);background:var(--bg2)}
.fx-tab.on{background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;box-shadow:0 8px 18px -8px var(--brand)}
.fx-tab b{font-size:11px;background:var(--bg2);color:var(--muted);padding:1px 7px;border-radius:99px} .fx-tab.on b{background:rgba(255,255,255,.25);color:#fff}
.fx-tab b.hot{background:#f43f5e;color:#fff}
.fx-pane{animation:fx-in .25s ease}

/* ---- Info list ---- */
.fx-dl{display:grid;grid-template-columns:150px 1fr;gap:10px 14px} .fx-dl dt{color:var(--muted)} .fx-dl dd{margin:0;font-weight:700;word-break:break-word}

/* ---- Timeline ---- */
.fx-tl{position:relative;padding-left:30px;display:flex;flex-direction:column;gap:16px}
.fx-tl::before{content:"";position:absolute;left:11px;top:6px;bottom:6px;width:2px;background:var(--line)}
.fx-ev{position:relative} .fx-ev i{position:absolute;left:-30px;top:2px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:var(--c);color:#fff;box-shadow:0 0 0 4px var(--card)}
.fx-ev b{display:block} .fx-ev p{margin:2px 0;color:var(--muted)} .fx-ev small{color:var(--muted)}

/* ---- Waiver / items ---- */
.fx-item{display:flex;gap:14px;align-items:flex-start;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:var(--card2)}
.fx-pct{width:56px;height:56px;border-radius:16px;flex:none;display:grid;place-items:center;font-weight:800;font-size:17px;background:linear-gradient(135deg,#a7f3d0,#6ee7d7);color:#065f46}
.fx-wallet{padding:22px;border-radius:20px;color:#fff;background:linear-gradient(135deg,#0e9f9a,#0a7ea4);box-shadow:var(--shadow-lg)}
.fx-wallet b{font-size:32px;display:block;margin-top:6px}

/* ---- Modal / drawer ---- */
.fx-ov{position:fixed;inset:0;z-index:9500;background:rgba(9,13,34,.55);backdrop-filter:blur(5px);display:grid;place-items:center;padding:20px;animation:fx-fade .18s}
.fx-ov.drawer{place-items:stretch end;padding:0}
.fx-modal{width:100%;max-width:560px;max-height:calc(100vh - 40px);display:flex;flex-direction:column;background:var(--card);color:var(--text);border-radius:22px;box-shadow:var(--shadow-lg);animation:fx-pop .22s cubic-bezier(.2,.9,.3,1.2);overflow:hidden}
.fx-modal.lg{max-width:760px} .fx-modal.xl{max-width:920px}
.fx-ov.drawer .fx-modal{max-width:620px;height:100vh;max-height:none;border-radius:22px 0 0 22px;animation:fx-slide .25s ease}
.fx-mh{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 22px;border-bottom:1px solid var(--line)}
.fx-mh h3{margin:0;font-size:18px} .fx-mb{padding:20px 22px;overflow:auto;display:flex;flex-direction:column;gap:14px;flex:1}
.fx-mf{display:flex;justify-content:flex-end;gap:10px;padding:14px 22px;border-top:1px solid var(--line);background:var(--card2)}
.fx-money-hint{display:flex;gap:8px;flex-wrap:wrap}
.fx-qr{display:flex;gap:16px;align-items:center;padding:14px;border:1px dashed var(--line);border-radius:16px;background:var(--card2)}
.fx-qr img{width:132px;height:132px;border-radius:12px;background:#fff;padding:4px;flex:none}

/* ---- Toast ---- */
.fx-toasts{position:fixed;top:78px;right:20px;z-index:9900;display:flex;flex-direction:column;gap:10px;width:360px;max-width:calc(100vw - 32px)}
.fx-toast{position:relative;display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:16px;background:var(--card);color:var(--text);border:1px solid var(--line);box-shadow:var(--shadow-lg);overflow:hidden;animation:fx-slide .28s cubic-bezier(.2,.9,.3,1.1)}
.fx-toast i{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;flex:none;font-style:normal;background:var(--tb);color:var(--tc)}
.fx-toast b{display:block} .fx-toast span{color:var(--muted);font-size:13px}
.fx-toast button{margin-left:auto;border:0;background:none;color:var(--muted);font-size:18px;line-height:1}
.fx-toast::after{content:"";position:absolute;left:0;bottom:0;height:3px;background:var(--tc);animation:fx-life var(--d,4.5s) linear forwards}
.fx-toast.success{--tb:var(--ok-bg);--tc:var(--ok)} .fx-toast.error{--tb:var(--bad-bg);--tc:var(--bad)}
.fx-toast.warn{--tb:var(--warn-bg);--tc:var(--warn)} .fx-toast.info{--tb:var(--info-bg);--tc:var(--info)}

/* ---- Misc ---- */
.fx-empty{padding:44px 20px;text-align:center;color:var(--muted)} .fx-empty svg{opacity:.45;margin-bottom:8px}
.fx-skel{border-radius:10px;background:linear-gradient(90deg,var(--bg2) 25%,var(--card2) 50%,var(--bg2) 75%);background-size:200% 100%;animation:fx-sh 1.2s infinite}
.fx-login{display:grid;place-items:center;padding:48px 20px}
.fx-login .fx-card{width:100%;max-width:460px;padding:28px;display:flex;flex-direction:column;gap:16px}
.fx-spin{width:18px;height:18px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:fx-rot .7s linear infinite;display:inline-block}
@keyframes fx-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes fx-fade{from{opacity:0}to{opacity:1}} @keyframes fx-pop{from{opacity:0;transform:scale(.94) translateY(10px)}to{opacity:1;transform:none}}
@keyframes fx-slide{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}} @keyframes fx-life{from{width:100%}to{width:0}}
@keyframes fx-sh{to{background-position:-200% 0}} @keyframes fx-rot{to{transform:rotate(360deg)}}

/* ---- Responsive ---- */
@media(max-width:1100px){.fx-g-main,.fx-g3{grid-template-columns:1fr}.fx-g2{grid-template-columns:1fr}}
@media(max-width:900px){
  .fx-side{position:fixed;inset:0 auto 0 0;z-index:9400;transform:translateX(-100%)} .fx-side.open{transform:none}
  .fx-burger{display:grid}.fx-content{padding:16px}.fx-dl{grid-template-columns:120px 1fr}.fx-user span{display:none}
}

/* ---- In biên lai ---- */
.fx-receipt{background:#fff;color:#111;padding:28px 32px;font-family:"Times New Roman",serif;border-radius:8px}
.fx-receipt h2{text-align:center;margin:10px 0 2px;font-size:22px;letter-spacing:.04em} .fx-receipt .c{text-align:center}
.fx-receipt table{width:100%;border-collapse:collapse;margin:12px 0} .fx-receipt td,.fx-receipt th{border:1px solid #333;padding:6px 8px;text-align:left}
.fx-receipt .sign{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin-top:18px;gap:10px;min-height:90px}
@media print{
  body *{visibility:hidden!important}
  .fx-print-area,.fx-print-area *{visibility:visible!important}
  .fx-print-area{position:fixed;left:0;top:0;width:100%;padding:0}
  .fx-print-hide{display:none!important}
}

/* ---- Hoàn trả ---- */
.fx-bars{display:flex;align-items:flex-end;gap:12px;height:130px;padding-top:8px}
.fx-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%}
.fx-bars i{display:block;width:100%;max-width:46px;border-radius:10px 10px 4px 4px;background:linear-gradient(180deg,#14b8b0,#0a7ea4);min-height:4px;transition:height .5s}
.fx-bars small{color:var(--muted);font-size:13px;font-weight:700} .fx-bars b{font-size:12.5px}
.fx-hbar{display:grid;grid-template-columns:170px 1fr auto;gap:10px;align-items:center;font-size:15px;font-weight:600}
.fx-steps{display:flex;align-items:flex-start;gap:0;margin:2px 0 6px}
.fx-step{flex:1;text-align:center;position:relative;font-size:12px;color:var(--muted)}
.fx-step::before{content:"";display:block;width:26px;height:26px;border-radius:50%;margin:0 auto 6px;background:var(--bg2);border:2px solid var(--line)}
.fx-step:not(:last-child)::after{content:"";position:absolute;top:13px;left:calc(50% + 18px);right:calc(-50% + 18px);height:2px;background:var(--line)}
.fx-step.done{color:var(--ok);font-weight:600} .fx-step.done::before{content:"✓";background:var(--ok);border-color:var(--ok);color:#fff;font-size:14px;line-height:22px}
.fx-step.now{color:var(--brand);font-weight:700} .fx-step.now::before{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 14%,var(--card))}
.fx-step.bad{color:var(--bad);font-weight:600} .fx-step.bad::before{content:"✕";background:var(--bad);border-color:var(--bad);color:#fff;font-size:13px;line-height:22px}
.fx-pick{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--card2);cursor:pointer;transition:.15s;width:100%;text-align:left;color:inherit}
.fx-pick:hover:not(:disabled){border-color:var(--brand);transform:translateY(-1px)} .fx-pick.on{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 9%,var(--card))}
.fx-pick:disabled{opacity:.5;cursor:not-allowed}
.fx-voucher{background:#fff;color:#111;padding:28px 32px;font-family:"Times New Roman",serif;border-radius:8px}
.fx-voucher h2{text-align:center;margin:10px 0 2px;font-size:22px;letter-spacing:.04em} .fx-voucher .c{text-align:center}
.fx-voucher dl{display:grid;grid-template-columns:190px 1fr;gap:6px 12px;margin:14px 0} .fx-voucher dt{color:#444} .fx-voucher dd{margin:0;font-weight:700}
.fx-voucher .sign{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;margin-top:18px;gap:8px;min-height:90px;font-size:13px}
@media(max-width:700px){.fx-hbar{grid-template-columns:1fr}}

/* ---- Nền ngoài + khung bo 4 góc ---- */
.fx-backdrop{position:fixed;inset:0;z-index:8999;background:linear-gradient(135deg,#06243d 0%,#0b4a66 55%,#0f766e 100%)}
.fx-side{border-radius:28px 0 0 28px} .fx-main{border-radius:0 28px 28px 0;overflow:hidden}
@media(max-width:900px){.fx-root{inset:6px;border-radius:20px}.fx-side{border-radius:20px 0 0 20px}.fx-main{border-radius:20px}}


/* ---- Chế độ nhúng trong layout Kế toán ---- */
.fx-root .fx-wrap{max-width:none;margin:0}
.fx-root .fx-h1{color:var(--text)}
`;
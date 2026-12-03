export const AD_CSS = `
.ad-root{--bg:#f1f6fb;--bg2:#e4edf6;--card:#fff;--card2:#f7fafd;--line:#dce6f0;--text:#0f2036;--muted:#4a5d75;
  --brand:#0284c7;--brand2:#06b6d4;--navy:#0b2a4a;--ok:#059669;--ok-bg:#d8f5ea;--warn:#d97706;--warn-bg:#fdefd2;--bad:#e11d48;--bad-bg:#fde0e8;--info:#2563eb;--info-bg:#dce8ff;--vio:#7c3aed;--vio-bg:#ece4ff;--none:#6b7a90;--none-bg:#e8edf4;
  --shadow:0 1px 2px rgba(15,32,54,.05),0 8px 24px -10px rgba(15,60,110,.16);--shadow-lg:0 2px 4px rgba(15,32,54,.06),0 26px 50px -14px rgba(15,60,110,.32);--r:16px;
  color:var(--text);font-size:15px;line-height:1.45;font-family:inherit}
.ad-root *{box-sizing:border-box}
.ad-root button{font:inherit;cursor:pointer;color:inherit}
.ad-root a{color:inherit;text-decoration:none}
.ad-wrap{display:flex;flex-direction:column;gap:18px;padding:4px 2px 30px}
.ad-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap} .ad-col{display:flex;flex-direction:column;gap:12px}
.ad-between{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap}
.ad-grow{flex:1;min-width:0}
.ad-h1{font-size:30px;font-weight:800;margin:0;letter-spacing:-.02em}
.ad-h2{font-size:18px;font-weight:800;margin:0}
.ad-sub{color:var(--muted);margin:4px 0 0;font-size:15.5px;font-weight:600}
.ad-muted{color:var(--muted)} .ad-small{font-size:13.5px} .ad-strong{font-weight:800} .ad-r{text-align:right} .ad-num{font-variant-numeric:tabular-nums;white-space:nowrap}
.ad-card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow)}
.ad-pad{padding:18px 20px}
.ad-grid{display:grid;gap:16px} .ad-g2{grid-template-columns:repeat(2,minmax(0,1fr))} .ad-g3{grid-template-columns:repeat(3,minmax(0,1fr))} .ad-g-main{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
/* buttons / inputs */
.ad-btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--card);font-weight:700;font-size:14.5px;transition:.16s;white-space:nowrap}
.ad-btn:hover{transform:translateY(-1px);box-shadow:var(--shadow);border-color:color-mix(in srgb,var(--brand) 45%,var(--line))}
.ad-btn:disabled{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
.ad-btn.pri{background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;border-color:transparent;box-shadow:0 10px 22px -10px var(--brand)}
.ad-btn.ok{background:var(--ok-bg);color:var(--ok);border-color:transparent} .ad-btn.bad{background:var(--bad-bg);color:var(--bad);border-color:transparent}
.ad-btn.sm{height:32px;padding:0 12px;font-size:13.5px;border-radius:10px}
.ad-ibtn{width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--card);display:grid;place-items:center;color:var(--muted);transition:.15s}
.ad-ibtn:hover{color:var(--brand);border-color:var(--brand)} .ad-ibtn.on{color:#f59e0b;border-color:#f59e0b;background:#fff7e6}
.ad-in,.ad-sel,.ad-ta{width:100%;height:40px;padding:0 12px;border:1px solid var(--line);background:var(--card);border-radius:12px;outline:none;font:inherit;color:var(--text);transition:.15s}
.ad-ta{height:auto;min-height:84px;padding:10px 12px;resize:vertical}
.ad-in:focus,.ad-sel:focus,.ad-ta:focus{border-color:var(--brand);box-shadow:0 0 0 4px color-mix(in srgb,var(--brand) 16%,transparent)}
.ad-search{position:relative;flex:1;min-width:260px} .ad-search svg{position:absolute;left:12px;top:11px;color:var(--muted)} .ad-search .ad-in{padding-left:40px}
.ad-field{display:flex;flex-direction:column;gap:6px} .ad-field>label{font-weight:700;font-size:13.5px;color:var(--muted)} .ad-field .err{color:var(--bad);font-size:12.5px}
.ad-pill{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;border:1px solid var(--line);background:var(--card);font-weight:700;font-size:14px;color:var(--muted);transition:.15s}
.ad-pill:hover{color:var(--text)} .ad-pill.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.ad-pill b{font-size:12px;background:var(--bg2);color:var(--muted);padding:1px 8px;border-radius:99px} .ad-pill.on b{background:rgba(255,255,255,.2);color:#fff}
.ad-seg{display:flex;gap:8px;flex-wrap:wrap}
/* chips */
.ad-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:99px;font-size:12.5px;font-weight:800;white-space:nowrap}
.ad-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.ad-chip.new{background:var(--info-bg);color:var(--info)} .ad-chip.contacted{background:var(--warn-bg);color:var(--warn)} .ad-chip.invited{background:var(--vio-bg);color:var(--vio)}
.ad-chip.enrolled{background:var(--ok-bg);color:var(--ok)} .ad-chip.rejected{background:var(--none-bg);color:var(--none)}
.ad-tag{display:inline-flex;gap:4px;align-items:center;font-size:12px;font-weight:700;padding:2px 9px;border-radius:8px;background:var(--info-bg);color:var(--info)}
.ad-tag.w{background:var(--warn-bg);color:var(--warn)} .ad-tag.g{background:var(--ok-bg);color:var(--ok)} .ad-tag.r{background:var(--bad-bg);color:var(--bad)} .ad-tag.v{background:var(--vio-bg);color:var(--vio)} .ad-tag.n{background:var(--none-bg);color:var(--none)}
/* kpi */
.ad-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:16px}
.ad-kpi{padding:18px 20px;position:relative;overflow:hidden;cursor:pointer;transition:.2s}
.ad-kpi:hover{transform:translateY(-3px);box-shadow:var(--shadow-lg)}
.ad-kpi::after{content:"";position:absolute;right:-30px;top:-30px;width:110px;height:110px;border-radius:50%;background:var(--tint)}
.ad-kpi small{color:var(--muted);font-size:14.5px;font-weight:700;display:flex;gap:8px;align-items:center}
.ad-kpi .ic{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:var(--tint);color:var(--c)}
.ad-kpi .v{font-size:30px;font-weight:800;margin:8px 0 2px;letter-spacing:-.02em;position:relative} .ad-kpi .s{color:var(--muted);font-size:13.5px;font-weight:600;position:relative}
/* tabs */
.ad-tabs{display:flex;gap:4px;padding:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:auto;box-shadow:var(--shadow)}
.ad-tab{display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:12px;border:0;background:none;color:var(--muted);font-weight:700;font-size:15px;white-space:nowrap;transition:.15s}
.ad-tab:hover{color:var(--text);background:var(--bg2)} .ad-tab.on{background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;box-shadow:0 8px 18px -8px var(--brand)}
.ad-tab b{font-size:11px;background:var(--bg2);color:var(--muted);padding:1px 7px;border-radius:99px} .ad-tab.on b{background:rgba(255,255,255,.25);color:#fff} .ad-tab b.hot{background:#f43f5e;color:#fff}
/* table */
.ad-tw{overflow:auto;border-radius:var(--r)}
.ad-table{width:100%;border-collapse:separate;border-spacing:0}
.ad-table th{position:sticky;top:0;background:var(--card2);color:var(--muted);font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:13px 14px;border-bottom:1px solid var(--line);white-space:nowrap;z-index:1}
.ad-table td{font-weight:600;padding:13px 14px;border-bottom:1px solid var(--line);vertical-align:middle}
.ad-table tbody tr{transition:.12s} .ad-table tbody tr.click{cursor:pointer} .ad-table tbody tr:hover{background:color-mix(in srgb,var(--brand) 5%,var(--card))} .ad-table tbody tr:last-child td{border-bottom:0}
.ad-who{display:flex;align-items:center;gap:12px} .ad-who b{display:block} .ad-who small{color:var(--muted);font-size:13px;font-weight:600}
.ad-ava{width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;display:grid;place-items:center;font-weight:800;font-size:13px;flex:none}
.ad-ava.f{background:linear-gradient(135deg,#ec4899,#f59e0b)}
.ad-pager{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-top:1px solid var(--line);flex-wrap:wrap;color:var(--muted)}
.ad-pages{display:flex;gap:6px} .ad-pages button{min-width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--card);font-weight:700}
.ad-pages button.on{background:var(--brand);color:#fff;border-color:var(--brand)} .ad-pages button:disabled{opacity:.4;cursor:not-allowed}
.ad-bulk{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 18px;background:linear-gradient(90deg,var(--navy),#0a5c8f);color:#fff;border-radius:var(--r);box-shadow:var(--shadow-lg)}
.ad-bulk .ad-btn{background:rgba(255,255,255,.14);color:#fff;border-color:rgba(255,255,255,.25)} .ad-bulk .ad-btn:hover{background:rgba(255,255,255,.26)}
/* bars */
.ad-bars{display:flex;align-items:flex-end;gap:8px;height:140px;padding-top:8px}
.ad-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px;height:100%}
.ad-bars i{display:block;width:100%;max-width:36px;border-radius:9px 9px 3px 3px;background:linear-gradient(180deg,#22d3ee,#0284c7);min-height:4px;transition:height .5s}
.ad-bars small{color:var(--muted);font-size:12px;font-weight:700} .ad-bars b{font-size:12px}
.ad-bar{height:9px;background:var(--bg2);border-radius:99px;overflow:hidden;min-width:80px} .ad-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--brand),var(--brand2))}
.ad-bar.ok i{background:linear-gradient(90deg,#10b981,#34d399)} .ad-bar.warn i{background:linear-gradient(90deg,#f59e0b,#fbbf24)}
.ad-hbar{display:grid;grid-template-columns:minmax(110px,1.1fr) 2fr 36px;gap:12px;align-items:center;font-weight:700}
.ad-funnel{display:flex;flex-direction:column;gap:8px}
.ad-funnel div{display:flex;align-items:center;gap:12px;font-weight:700}
.ad-funnel span{width:130px;flex:none} .ad-funnel i{display:block;height:30px;border-radius:9px;color:#fff;font-style:normal;font-weight:800;padding:0 12px;display:flex;align-items:center;min-width:44px}
/* kanban */
.ad-board{display:grid;grid-template-columns:repeat(5,minmax(240px,1fr));gap:14px;overflow-x:auto;padding-bottom:8px;align-items:start}
.ad-lane{background:var(--bg2);border-radius:18px;padding:10px;display:flex;flex-direction:column;gap:10px;min-height:260px;transition:.15s}
.ad-lane.over{outline:2px dashed var(--brand);background:color-mix(in srgb,var(--brand) 10%,var(--bg2))}
.ad-lane h4{margin:4px 6px;display:flex;justify-content:space-between;align-items:center;font-size:14.5px;font-weight:800}
.ad-lane h4 b{background:var(--card);padding:1px 10px;border-radius:99px;font-size:12.5px}
.ad-kcard{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 13px;box-shadow:var(--shadow);cursor:pointer;display:flex;flex-direction:column;gap:7px;transition:.15s}
.ad-kcard:hover{transform:translateY(-2px);box-shadow:var(--shadow-lg)} .ad-kcard.urgent{border-left:4px solid var(--bad)} .ad-kcard.high{border-left:4px solid var(--warn)}
.ad-kcard b{font-size:15px}
/* modal / drawer */
.ad-ov{position:fixed;inset:0;z-index:9500;background:rgba(8,20,40,.55);backdrop-filter:blur(5px);display:grid;place-items:center;padding:20px;animation:ad-fade .18s}
.ad-ov.drawer{place-items:stretch end;padding:0}
.ad-modal{width:100%;max-width:580px;max-height:calc(100vh - 40px);display:flex;flex-direction:column;background:var(--card);color:var(--text);border-radius:22px;box-shadow:var(--shadow-lg);animation:ad-pop .22s cubic-bezier(.2,.9,.3,1.2);overflow:hidden}
.ad-modal.lg{max-width:780px} .ad-modal.xl{max-width:940px}
.ad-ov.drawer .ad-modal{max-width:760px;height:100vh;max-height:none;border-radius:22px 0 0 22px;animation:ad-slide .25s ease}
.ad-mh{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 22px;border-bottom:1px solid var(--line)} .ad-mh h3{margin:0;font-size:19px;font-weight:800}
.ad-mb{padding:20px 22px;overflow:auto;flex:1} .ad-mf{display:flex;justify-content:flex-end;gap:10px;padding:14px 22px;border-top:1px solid var(--line);background:var(--card2);flex-wrap:wrap}
.ad-hero{padding:20px 22px;border-radius:20px;color:#fff;background:linear-gradient(120deg,#0b2a4a 0%,#0a6c9f 62%,#06b6d4 135%);box-shadow:var(--shadow-lg);position:relative;overflow:hidden}
.ad-hero::after{content:"";position:absolute;right:-50px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.08)}
.ad-hero h2{margin:0;font-size:24px;font-weight:800;position:relative} .ad-hero p{margin:4px 0 0;opacity:.85;position:relative}
.ad-sec{border:1px solid var(--line);border-radius:16px;padding:16px 18px;background:var(--card)} .ad-sec h4{margin:0 0 12px;font-size:15px;font-weight:800}
.ad-dl{display:grid;grid-template-columns:140px 1fr;gap:9px 14px} .ad-dl dt{color:var(--muted)} .ad-dl dd{margin:0;font-weight:700;word-break:break-word}
.ad-alert{display:flex;gap:12px;align-items:center;padding:11px 15px;border-radius:14px;border:1px solid;font-weight:600;flex-wrap:wrap}
.ad-alert.bad{background:var(--bad-bg);color:var(--bad);border-color:color-mix(in srgb,var(--bad) 30%,transparent)} .ad-alert.warn{background:var(--warn-bg);color:var(--warn);border-color:color-mix(in srgb,var(--warn) 30%,transparent)}
.ad-alert.info{background:var(--info-bg);color:var(--info);border-color:color-mix(in srgb,var(--info) 30%,transparent)} .ad-alert.ok{background:var(--ok-bg);color:var(--ok);border-color:color-mix(in srgb,var(--ok) 30%,transparent)}
.ad-steps{display:flex;gap:0;margin:0;padding:0;list-style:none;align-items:flex-start}
.ad-steps li{flex:1;text-align:center;font-size:13px;font-weight:700;color:var(--muted);position:relative}
.ad-steps li span{width:30px;height:30px;border-radius:50%;margin:0 auto 6px;display:grid;place-items:center;background:var(--bg2);font-weight:800;position:relative;z-index:1}
.ad-steps li::before{content:"";position:absolute;top:14px;left:-50%;width:100%;height:3px;background:var(--bg2)} .ad-steps li:first-child::before{display:none}
.ad-steps li.done span,.ad-steps li.now span{background:var(--brand);color:#fff} .ad-steps li.done::before,.ad-steps li.now::before{background:var(--brand)} .ad-steps li.now{color:var(--text)}
.ad-tl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0}
.ad-tl li{display:grid;grid-template-columns:34px 1fr;gap:12px;padding-bottom:16px;position:relative}
.ad-tl li::before{content:"";position:absolute;left:16px;top:34px;bottom:0;width:2px;background:var(--line)} .ad-tl li:last-child::before{display:none}
.ad-tl i{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--info-bg);color:var(--info);font-style:normal}
.ad-tl .k-call i,.ad-tl .k-visit i{background:var(--ok-bg);color:var(--ok)} .ad-tl .k-status i,.ad-tl .k-exam i{background:var(--vio-bg);color:var(--vio)} .ad-tl .k-enroll i{background:var(--ok);color:#fff} .ad-tl .k-system i,.ad-tl .k-doc i{background:var(--none-bg);color:var(--none)} .ad-tl .k-task i{background:var(--warn-bg);color:var(--warn)}
.ad-chk{display:flex;align-items:center;gap:12px;padding:11px 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--card2);width:100%;text-align:left;transition:.15s}
.ad-chk:hover{border-color:var(--brand)} .ad-chk.on{border-color:var(--ok);background:var(--ok-bg)}
.ad-chk .box{width:24px;height:24px;border-radius:8px;border:2px solid var(--line);display:grid;place-items:center;flex:none;background:#fff;color:#fff} .ad-chk.on .box{background:var(--ok);border-color:var(--ok)}
.ad-pick{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--card2);cursor:pointer;transition:.15s;width:100%;text-align:left}
.ad-pick:hover:not(:disabled){border-color:var(--brand)} .ad-pick.on{border-color:var(--brand);background:color-mix(in srgb,var(--brand) 9%,var(--card))} .ad-pick:disabled{opacity:.5;cursor:not-allowed}
.ad-empty{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:44px 16px;color:var(--muted)}
.ad-skel{background:linear-gradient(90deg,var(--bg2),var(--card2),var(--bg2));background-size:200% 100%;animation:ad-sk 1.2s infinite;border-radius:10px}
.ad-spin{width:16px;height:16px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;display:inline-block;animation:ad-rot .7s linear infinite}
.ad-toasts{position:fixed;right:20px;top:20px;z-index:10000;display:flex;flex-direction:column;gap:10px;width:380px;max-width:calc(100vw - 32px)}
.ad-toast{display:flex;gap:12px;padding:14px 16px;border-radius:16px;background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow-lg);animation:ad-in .25s ease;border-left:5px solid var(--ok);color:var(--text)}
.ad-toast.error{border-left-color:var(--bad)} .ad-toast.info{border-left-color:var(--info)} .ad-toast b{display:block} .ad-toast span{color:var(--muted);font-size:13.5px}
@keyframes ad-fade{from{opacity:0}to{opacity:1}} @keyframes ad-pop{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
.ad-hero .ad-btn{background:rgba(255,255,255,.16);color:#fff;border-color:rgba(255,255,255,.35);backdrop-filter:blur(4px)}
.ad-hero .ad-btn:hover{background:rgba(255,255,255,.28);border-color:#fff;box-shadow:none}
.ad-hero .ad-ibtn{background:rgba(255,255,255,.16);color:#fff;border-color:rgba(255,255,255,.35)}
.ad-hero .ad-ibtn:hover{background:rgba(255,255,255,.28);color:#fff;border-color:#fff}
.ad-hero .ad-ibtn.on{color:#fbbf24;border-color:#fbbf24;background:rgba(251,191,36,.22)}
@keyframes ad-slide{from{transform:translateX(60px);opacity:.4}to{transform:none;opacity:1}} @keyframes ad-in{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
@keyframes ad-sk{to{background-position:-200% 0}} @keyframes ad-rot{to{transform:rotate(360deg)}}
@media(max-width:1100px){.ad-g2,.ad-g3,.ad-g-main{grid-template-columns:1fr}}
@media(max-width:700px){.ad-h1{font-size:24px}.ad-dl{grid-template-columns:110px 1fr}.ad-ov.drawer .ad-modal{max-width:100vw;border-radius:0}.ad-board{grid-template-columns:repeat(5,82vw)}}
`;
/* eslint-disable */
// @ts-nocheck
// Generated once from the owner's design file `Outlead App v1.dc.html`: its markup and sample data.
// Word for word, for local development only: no build may import it outside a development check.
"use client";

import { Fragment, useState } from "react";

class Sample {
  state = { view: 'overview', camp: 'Hotel buyers', tab: 'setup', page: 'docs', box: 'sent', sel: 0, ar: 0, budget: 10, range: '7d',
    tog: { smart: true, arEmail: true }, sizes: [true, true, false, false],
    geo: ['United States','United Kingdom','Ireland','EU without Germany & Austria'], sched: null };
  data = [['Hotel buyers','Paused · no card','50','0%','0','—','$2.00'],['Restaurant groups','Paused','41','0%','0','—','$1.64'],['Florist shops','Paused · no card','158','3.8%','0','—','$6.32'],['Property managers','Paused · no card','78','5.1%','2','$1.56','$3.12'],['Venue managers','Paused','50','4.0%','0','—','$2.00'],['Houses of worship','Paused · no card','274','3.3%','4','$2.74','$10.96'],['Boutique hotels','Paused · no card','11','0%','0','—','—']];
  countries = [['United States','8 AM – 8 PM','ET',0],['United Kingdom','8 AM – 5 PM','GMT',0],['UAE','8 AM – 4 PM','GST',1],['Saudi Arabia','8 AM – 4 PM','AST',1],['Israel','8 AM – 5 PM','GMT+2',1],['Qatar','8 AM – 4 PM','GMT+3',1],['Other countries','8 AM – 8 PM','',0]];
  contacts = [['Rachel Whitfield','Sweet Pea Events','Owner','Oct 22','Hot','rachel@sweetpea.events','Sounds good. Can you send pricing for 40 centrepieces?'],['Dana Okafor','Tupelo Honey','Lead Designer','Oct 20','Not interested','dana@tupelohoney.co','Thanks, we only work with fresh stems for now.'],['Mia Castellanos','The Bloom Lab','Founder','Oct 14','Sent','mia@bloomlab.com','—'],['Priya Raman','Verde & Vine','Event Producer','Oct 14','Sent','priya@verdevine.com','—'],['Jack Delaney','Delaney Floral Co.','Owner','Oct 14','Sent','jack@delaneyfloral.com','—'],['Michelle Leo','Michelle Leo Events','Owner','Oct 13','Sent','michelle@mleoevents.com','—']];
  spark(arr) { const mx = Math.max(...arr, 1); return arr.map((v,i) => (i*120/(arr.length-1)).toFixed(1) + ',' + (26 - v/mx*24).toFixed(1)).join(' '); }
  line(arr, mx) { return arr.map((v,i) => (i*700/(arr.length-1)).toFixed(1) + ',' + (176 - v/mx*168).toFixed(1)).join(' '); }
  renderVals() {
    const s = this.state, set = o => () => this.setState(o);
    const v = { overview: s.view==='overview', campaign: s.view==='campaign', conv: s.view==='conv', settings: s.view==='settings' };
    const isAct = (view, extra) => s.view===view && (!extra || extra());
    const nav = [
      { l: 'Overview', go: set({ view: 'overview' }), a: isAct('overview') },
      { l: 'Inbox', go: set({ view: 'conv', box: 'inbox' }), a: isAct('conv', () => s.box==='inbox'), count: '0' },
      { l: 'Sent', go: set({ view: 'conv', box: 'sent' }), a: isAct('conv', () => s.box==='sent'), count: '662' },
      { head: 'CAMPAIGNS' },
      ...this.data.slice(0,5).map(c => ({ l: c[0], go: set({ view: 'campaign', camp: c[0], tab: 'setup' }), a: isAct('campaign', () => s.camp===c[0]), camp: true, count: c[4] !== '0' ? c[4] : '' })),
      { l: '+ New campaign', go: set({ view: 'campaign', camp: 'Hotel buyers', tab: 'setup' }), muted: true },
      { head: 'SETUP' },
      ...[['docs','Company profile'],['targeting','Targeting'],['schedule','Sending schedule'],['auto','Auto-replies']].map(p => ({ l: p[1], go: set({ view: 'settings', page: p[0] }), a: isAct('settings', () => s.page===p[0]) }))
    ].map(n => n.head ? { head: true, label: n.head } : { item: true, label: n.l, go: n.go, count: n.count || '', cc: n.camp ? '#0b8a5a' : '#9a9a9a',
      bg: n.a ? '#fff' : 'transparent', sh: n.a ? '0 0 0 1px #e7e7e5, 0 1px 2px #0000000d' : 'none', w: n.a ? 500 : 400, col: n.muted ? '#8a8a8a' : '#2a2a2a',
      dot: n.camp ? '#c9c9c6' : (n.a ? '#0a0a0a' : 'transparent'), r: n.camp ? '2px' : '50%' });
    const crumb = { overview: 'Overview', campaign: 'Campaigns / ' + s.camp, conv: s.box==='sent' ? 'Sent' : 'Inbox', settings: 'Setup' }[s.view];
    const mk = k => ({ flip: () => this.setState(st => ({ tog: Object.assign({}, st.tog, { [k]: !st.tog[k] }) })), bg: s.tog[k] ? '#0a0a0a' : '#d4d4d0', left: s.tog[k] ? 16 : 2 });
    const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const sched = s.sched || this.countries.map(c => days.map((d,i) => i===5 ? false : i===4 && c[3] ? false : true));
    const c = this.contacts[s.sel];
    const sent7 = [0,0,0,40,150,210,262], rep7 = [0,0,0,0.4,0.6,1.2,1.0];
    const ini = t => t.split(' ').map(w => w[0]).join('').slice(0,2);
    const pageInfo = { docs: ['Company profile','The profile every campaign, email and reply builds on.'], targeting: ['Targeting','Project defaults · used by 6 campaigns'], schedule: ['Sending schedule','Project defaults · used by 7 campaigns'], auto: ['Auto-replies','How the agent answers people who write back.'] }[s.page];
    return {
      v, nav, crumb, tg: { smart: mk('smart'), arEmail: mk('arEmail') }, days, camp: s.camp,
      goNew: set({ view: 'campaign', camp: 'Hotel buyers', tab: 'setup' }),
      ranges: ['24h','7d','30d'].map(r => ({ l: r, go: set({ range: r }), bg: s.range===r ? '#0a0a0a' : 'transparent', col: s.range===r ? '#fff' : '#555' })),
      kpis: [['Emails sent','662','+212',[2,3,2,5,8,12,15],'#0a0a0a','#0a0a0a'],['Inbox rate','97.4%','30d',[96,97,97,98,97,97,97.4],'#8a8a8a','#0a0a0a'],['Hot leads','6','+4',[0,0,1,1,2,4,6],'#0b8a5a','#0b8a5a'],['Cost per lead','$4.41','−18%',[9,8,7,6,5.2,4.8,4.41],'#8a8a8a','#0a0a0a']].map(k => ({ l: k[0], v: k[1], d: k[2], pts: this.spark(k[3]), c: k[4], stroke: k[5] })),
      chartSent: this.line(sent7, 280), chartRep: this.line(rep7.map(x => x*200), 280), days7: ['Thu','Fri','Sat','Sun','Mon','Tue','Wed'],
      budget: s.budget, perDay: Math.round(s.budget/0.04), perMonth: Math.round(s.budget*30/9), onBudget: e => this.setState({ budget: +e.target.value }),
      campaigns: this.data.map(d => ({ name: d[0], state: d[1], col: d[1]==='Paused' ? '#9a9a9a' : '#0b8a5a', sent: d[2], reply: d[3], hot: d[4], hc: d[4]!=='0' ? '#0b8a5a' : '#0a0a0a', cpl: d[5], spent: d[6], go: set({ view: 'campaign', camp: d[0], tab: 'setup' }) })),
      stages: [['01','Research','Offer and competitors mapped','#0a0a0a'],['02','Segments','5 proposed, 1 chosen','#0a0a0a'],['03','Leads','8,206 verified','#0a0a0a'],['04','Outreach','Paused · 158 sent','#0b8a5a'],['05','Replies','6 replies · 2 hot','#e7e7e5']].map(g => ({ n: g[0], l: g[1], s: g[2], bar: g[3] })),
      tabs: [['setup','Setup'],['leads','Leads 8,206'],['progress','Funnel']].map(t => ({ label: t[1], go: set({ tab: t[0] }), col: s.tab===t[0] ? '#0a0a0a' : '#8a8a8a', bd: s.tab===t[0] ? '#0a0a0a' : 'transparent' })),
      tab: { setup: s.tab==='setup', leads: s.tab==='leads', progress: s.tab==='progress' },
      setupRows: [['Campaign name', s.camp],['What you offer','Wholesale silk flowers and greenery, shipped by the box.'],['Customer problem','Fresh florals get expensive at scale and wilt under venue lighting.'],['Booking link','calendly.com/larksilk/30min'],['Daily cap','Uses project budget ($' + s.budget + '/day)']].map(r => ({ l: r[0], v: r[1] })),
      leads: this.contacts.map(x => ({ i: ini(x[0]), n: x[0], r: x[2] + ' · ' + x[1], s: x[4], sc: x[4]==='Hot' ? '#0b8a5a' : '#6b6b6b' })),
      funnel: [['Found','8,787',100],['Verified','8,206',93],['Sent','158',1.8],['Replied','6',0.4],['Hot','2',0.2]].map(f => ({ l: f[0], v: f[1], w: f[2] })),
      activity: [['Oct 9 · 09:12','Read larksilk.com and mapped 14 competitors.','#0a0a0a'],['Oct 9 · 09:40','Found 8,787 people at 6,716 companies, mostly US (7,208) and UK (847).','#0a0a0a'],['Oct 9 · 09:41','No people in DE, AT or CH. That market was outside the search scope.','#9a9a9a'],['Oct 9 · 21:41','No feedback in 12h, so the plan was auto-approved.','#0a0a0a'],['Oct 10 · 08:00','Sending paused: no payment method on file.','#0b8a5a']].map(a => ({ w: a[0], t: a[1], c: a[2] })),
      goTargeting: e => { e.preventDefault(); this.setState({ view: 'settings', page: 'targeting' }); },
      box: { sent: s.box==='sent', inbox: s.box==='inbox' }, boxTitle: s.box==='sent' ? 'Sent' : 'Inbox', boxCount: s.box==='sent' ? '662' : '0', boxFilter: s.box==='sent' ? 'All statuses' : 'Needs reply', goSent: set({ box: 'sent' }),
      contacts: this.contacts.map((x,i) => ({ n: x[0], d: x[3], snip: x[6] !== '—' ? x[6] : x[1] + ' · no reply yet', dot: x[4]==='Hot' ? '#0b8a5a' : x[4]==='Sent' ? 'transparent' : '#c9c9c6', bg: i===s.sel ? '#fbfbfa' : '#fff', sh: i===s.sel ? 'inset 2px 0 0 #0a0a0a' : 'none', go: set({ sel: i }) })),
      cur: { n: c[0], co: c[1], i: ini(c[0]), role: c[2] + ' at ' + c[1], first: c[0].split(' ')[0], email: c[5], reply: c[6] !== '—' ? c[6] : 'No reply yet. Follow-up 1 scheduled for day 3.' },
      leadFacts: [['Status', c[4]],['Campaign','Hotel buyers'],['Email', c[5]],['Location','United States'],['Company size','11–50'],['Follow-ups','2 of 3 sent']].map(f => ({ l: f[0], v: f[1] })),
      page: { docs: s.page==='docs', targeting: s.page==='targeting', schedule: s.page==='schedule', auto: s.page==='auto' }, pageTitle: pageInfo[0], pageSub: pageInfo[1],
      fields: [['What you do','Wholesale silk flowers and greenery for hotels, restaurants and florists, in business for 45+ years.'],['Company name','Larksilk'],['Industry','Wholesale'],['Location','Newark, NJ, United States'],['Employees','11–50'],['Founded','1979'],['Logo URL','https://larksilk.com/logo.png']].map(f => ({ l: f[0], v: f[1] })),
      geo: s.geo.map((n,i) => ({ n, rm: () => this.setState(st => ({ geo: st.geo.filter((_,j) => j!==i) })) })),
      sizes: ['Startups (1–50)','Mid-market (51–500)','Enterprise (500+)','Exclude solopreneurs'].map((l,i) => ({ l, bg: s.sizes[i] ? '#0a0a0a' : '#fff', col: s.sizes[i] ? '#fff' : '#2a2a2a', bd: s.sizes[i] ? '#0a0a0a' : '#e7e7e5', go: () => this.setState(st => ({ sizes: st.sizes.map((x,j) => j===i ? !x : x) })) })),
      sched: this.countries.map((cn,r) => ({ c: cn[0], t: cn[1], z: cn[2], cells: sched[r].map((on,d) => ({ bg: on ? '#0a0a0a' : '#fff', bd: on ? '#0a0a0a' : '#d4d4d0', m: on ? '✓' : '', flip: () => this.setState({ sched: sched.map((row,ri) => ri===r ? row.map((x,di) => di===d ? !x : x) : row) }) })) })),
      arLeads: this.contacts.slice(0,5).map((x,i) => ({ n: ini(x[0]), bg: i===s.ar ? '#0a0a0a' : '#e7e7e5', col: i===s.ar ? '#fff' : '#2a2a2a', go: set({ ar: i }) })), arName: this.contacts[s.ar][0].split(' ')[0]
    };
  }
}

function useSample(initial) {
  const [patch, setPatch] = useState(initial);
  const sample = new Sample();
  sample.state = { ...sample.state, ...patch };
  sample.setState = (update) =>
    setPatch((previous) => {
      const current = { ...new Sample().state, ...previous };
      return { ...previous, ...(typeof update === "function" ? update(current) : update) };
    });
  return sample.renderVals();
}

// The design's clickable spans, made usable from the keyboard.
const press = (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.currentTarget.click();
};

export function ExactSample({ initial, credit, userMenu }) {
  const { activity, arLeads, arName, box, boxCount, boxFilter, boxTitle, budget, camp, campaigns, chartRep, chartSent, contacts, crumb, cur, days, days7, fields, funnel, geo, goSent, goTargeting, kpis, leadFacts, leads, nav, onBudget, page, pageSub, pageTitle, perDay, perMonth, ranges, sched, setupRows, sizes, stages, tab, tabs, tg, v } = useSample(initial);
  return (
    <div className="sample-root" style={{display: "grid", gridTemplateColumns: "232px minmax(0,1fr)", height: "100vh", overflow: "hidden", background: "#fafaf9", color: "#0a0a0a", fontFamily: "var(--font-sans)", fontSize: "13.5px"}}>

<aside style={{borderRight: "1px solid #e7e7e5", background: "#f6f6f4", display: "flex", flexDirection: "column", padding: "14px 10px", overflow: "auto"}}>
  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 8px 16px"}}><a href="/" style={{display: "flex", alignItems: "center", gap: "7px", fontWeight: "600", fontSize: "17px", letterSpacing: "-0.03em", textDecoration: "none", color: "#0a0a0a"}}>Outlead<span style={{width: "5px", height: "5px", background: "#0b8a5a", marginTop: "6px"}}></span></a><span style={{font: "10.5px var(--font-mono)", border: "1px solid #d9d9d6", borderRadius: "4px", padding: "2px 6px", color: "#555"}}>Starter</span></div>
  <div style={{display: "flex", alignItems: "center", gap: "9px", padding: "8px", border: "1px solid #e7e7e5", borderRadius: "8px", background: "#fff", marginBottom: "12px"}}><span style={{width: "22px", height: "22px", borderRadius: "5px", background: "#0a0a0a", color: "#fff", display: "grid", placeItems: "center", fontSize: "11px", fontWeight: "600"}}>L</span><span style={{flex: "1", fontWeight: "500"}}>larksilk.com</span><span style={{color: "#9a9a9a", fontSize: "11px"}}>⌄</span></div>
  <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 10px", border: "1px solid #e7e7e5", borderRadius: "7px", color: "#8a8a8a", marginBottom: "14px", background: "#fff"}}>Search<span style={{font: "11px var(--font-mono)"}}>⌘K</span></div>
  {nav.map((n, n_i) => (<Fragment key={n_i}>
    <div >
      {n.head && (<><div style={{font: "10.5px var(--font-mono)", letterSpacing: "0.07em", color: "#9a9a9a", padding: "16px 10px 6px"}}>{n.label}</div></>)}
      {n.item && (<><div className="sample-hover-bg" onClick={n.go} role="button" tabIndex={0} onKeyDown={press} style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", borderRadius: "6px", cursor: "pointer", background: n.bg, fontWeight: n.w, color: n.col, boxShadow: n.sh}}><span style={{display: "flex", alignItems: "center", gap: "9px", minWidth: "0"}}><span style={{width: "6px", height: "6px", borderRadius: n.r, background: n.dot, flex: "none"}}></span><span style={{whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{n.label}</span></span><span style={{font: "11px var(--font-mono)", color: n.cc}}>{n.count}</span></div></>)}
    </div>
  </Fragment>))}
  <div style={{flex: "1"}}></div>
  <div style={{border: "1px solid #e7e7e5", borderRadius: "8px", background: "#fff", padding: "12px", marginTop: "16px"}}><div style={{display: "flex", justifyContent: "space-between", fontSize: "12px"}}><span style={{color: "#6b6b6b"}}>Balance</span><span style={{fontFamily: "var(--font-mono)", fontWeight: "500"}}>$1.84</span></div><div style={{height: "3px", background: "#efefed", borderRadius: "2px", margin: "8px 0 10px"}}><div style={{width: "6%", height: "3px", background: "#0b8a5a", borderRadius: "2px"}}></div></div><a href="/app/billing" style={{display: "block", fontSize: "12px", fontWeight: "500", textDecoration: "none"}}>Top up →</a></div>
  <div style={{display: "flex", alignItems: "center", gap: "9px", padding: "12px 6px 2px"}}><span style={{width: "26px", height: "26px", borderRadius: "50%", background: "#e7e7e5", display: "grid", placeItems: "center", fontSize: "11px", fontWeight: "600"}}>MO</span><span style={{lineHeight: "1.25", fontSize: "12.5px", fontWeight: "500"}}>Maya Ortiz<div style={{color: "#8a8a8a", fontWeight: "400", fontSize: "11.5px"}}>maya@larksilk.com</div></span></div>
</aside>

<div style={{display: "flex", flexDirection: "column", minWidth: "0", overflow: "hidden"}}>
  <div style={{height: "52px", flex: "none", borderBottom: "1px solid #e7e7e5", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 28px", background: "#fafaf9"}}>
    <div style={{display: "flex", alignItems: "center", gap: "8px", color: "#8a8a8a"}}><span >larksilk.com</span><span >/</span><span style={{color: "#0a0a0a", fontWeight: "500"}}>{crumb}</span></div>
    <div style={{display: "flex", alignItems: "center", gap: "8px"}}><a href="mailto:business@designkhan.com" style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "6px 11px", background: "#fff", textDecoration: "none"}}>Help</a><a href="/app?real=1" style={{background: "#0a0a0a", color: "#fff", borderRadius: "7px", padding: "7px 12px", fontWeight: "500", textDecoration: "none"}}>New campaign</a></div>
  </div>
  <main style={{flex: "1", overflow: "auto", padding: "28px 28px 64px"}}>

{v.overview && (<>
<div style={{maxWidth: "1240px", margin: "0 auto"}}>
  <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "16px", flexWrap: "wrap"}}><div ><h1 style={{fontWeight: "500", fontSize: "34px", letterSpacing: "-0.04em", margin: "0"}}>Good morning, Maya</h1><div style={{color: "#6b6b6b", marginTop: "6px"}}>2 replies came in overnight. Sending is paused until a card is added.</div></div><div style={{display: "flex", border: "1px solid #e7e7e5", borderRadius: "7px", background: "#fff", overflow: "hidden"}}>{ranges.map((r, r_i) => (<Fragment key={r_i}><span onClick={r.go} role="button" tabIndex={0} onKeyDown={press} style={{padding: "6px 12px", cursor: "pointer", background: r.bg, color: r.col, fontWeight: "500"}}>{r.l}</span></Fragment>))}</div></div>

  <div style={{marginTop: "22px", border: "1px solid #0a0a0a", borderRadius: "10px", background: "#fff", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", padding: "14px 18px"}}><span style={{display: "flex", alignItems: "center", gap: "12px"}}><span style={{width: "8px", height: "8px", borderRadius: "50%", background: "#0b8a5a"}}></span><span ><b style={{fontWeight: "600"}}>Add a payment method to resume sending.</b> <span style={{color: "#6b6b6b"}}>Your $30 credit applies as soon as the card is verified.</span></span></span><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "7px", padding: "7px 14px", fontWeight: "500", whiteSpace: "nowrap"}}>Add card</span></div>

  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: "0", marginTop: "20px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", overflow: "hidden"}}>
    {kpis.map((k, k_i) => (<Fragment key={k_i}><div style={{padding: "16px 18px", borderRight: "1px solid #eeeeec", borderBottom: "1px solid #eeeeec", marginBottom: "-1px"}}><div style={{display: "flex", justifyContent: "space-between", color: "#6b6b6b", fontSize: "12.5px"}}><span >{k.l}</span><span style={{fontFamily: "var(--font-mono)", fontSize: "11.5px", color: k.c}}>{k.d}</span></div><div style={{fontWeight: "500", fontSize: "30px", letterSpacing: "-0.04em", marginTop: "6px"}}>{k.v}</div><svg viewBox="0 0 120 28" preserveAspectRatio="none" style={{width: "100%", height: "28px", marginTop: "6px", display: "block"}}><polyline points={k.pts} fill="none" stroke={k.stroke} strokeWidth="1.4"></polyline></svg></div></Fragment>))}
  </div>

  <div style={{display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px"}}>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", padding: "16px 18px", flex: "2 1 420px", minWidth: "0"}}>
      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}><b style={{fontWeight: "600"}}>Sent and replies</b><span style={{display: "flex", gap: "14px", fontSize: "12px", color: "#6b6b6b"}}><span style={{display: "flex", alignItems: "center", gap: "6px"}}><span style={{width: "10px", height: "2px", background: "#0a0a0a"}}></span>Sent</span><span style={{display: "flex", alignItems: "center", gap: "6px"}}><span style={{width: "10px", height: "2px", background: "#0b8a5a"}}></span>Replies ×10</span></span></div>
      <div style={{position: "relative", marginTop: "14px"}}>
        <div style={{position: "absolute", inset: "0", display: "flex", flexDirection: "column", justifyContent: "space-between"}}><span style={{borderTop: "1px dashed #eeeeec"}}></span><span style={{borderTop: "1px dashed #eeeeec"}}></span><span style={{borderTop: "1px dashed #eeeeec"}}></span><span style={{borderTop: "1px solid #e7e7e5"}}></span></div>
        <svg viewBox="0 0 700 180" preserveAspectRatio="none" style={{width: "100%", height: "180px", display: "block", position: "relative"}}><polyline points={chartSent} fill="none" stroke="#0a0a0a" strokeWidth="1.6"></polyline><polyline points={chartRep} fill="none" stroke="#0b8a5a" strokeWidth="1.6"></polyline></svg>
      </div>
      <div style={{display: "flex", justifyContent: "space-between", marginTop: "8px", font: "11px var(--font-mono)", color: "#9a9a9a"}}>{days7.map((d, d_i) => (<Fragment key={d_i}><span >{d}</span></Fragment>))}</div>
    </div>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", padding: "16px 18px", display: "flex", flexDirection: "column", flex: "1 1 260px", minWidth: "0"}}>
      <div style={{display: "flex", justifyContent: "space-between"}}><b style={{fontWeight: "600"}}>Daily budget</b><span style={{fontFamily: "var(--font-mono)", fontSize: "12px", color: "#6b6b6b"}}>email only</span></div>
      <div style={{fontWeight: "500", fontSize: "44px", letterSpacing: "-0.045em", marginTop: "12px"}}>${budget}<span style={{fontSize: "14px", color: "#8a8a8a", letterSpacing: "0"}}> / day</span></div>
      <input type="range" min="1" max="50" value={budget} onChange={onBudget} style={{width: "100%", margin: "12px 0"}} />
      <div style={{borderTop: "1px solid #eeeeec", paddingTop: "12px", display: "grid", gap: "8px", fontSize: "13px"}}><div style={{display: "flex", justifyContent: "space-between"}}><span style={{color: "#6b6b6b"}}>Emails per day</span><span style={{fontFamily: "var(--font-mono)"}}>~{perDay}</span></div><div style={{display: "flex", justifyContent: "space-between"}}><span style={{color: "#6b6b6b"}}>Est. hot leads / mo</span><span style={{fontFamily: "var(--font-mono)"}}>~{perMonth}</span></div><div style={{display: "flex", justifyContent: "space-between"}}><span style={{color: "#6b6b6b"}}>Autopilot</span><span style={{fontFamily: "var(--font-mono)"}}>On</span></div></div>
    </div>
  </div>

  <div style={{marginTop: "20px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", overflowX: "auto"}}>
    <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", minWidth: "760px"}}><span style={{display: "flex", alignItems: "center", gap: "10px"}}><b style={{fontWeight: "600"}}>Campaigns</b><span style={{font: "11px var(--font-mono)", background: "#f1f1ef", padding: "2px 7px", borderRadius: "4px"}}>7</span></span><span style={{display: "flex", gap: "4px", fontSize: "12.5px"}}><span style={{padding: "5px 10px", borderRadius: "6px", background: "#f1f1ef", fontWeight: "500"}}>Active</span><span style={{padding: "5px 10px", color: "#6b6b6b"}}>All</span><span style={{padding: "5px 10px", color: "#6b6b6b"}}>Archived</span></span></div>
    <div style={{display: "grid", gridTemplateColumns: "minmax(0,2fr) 1.3fr 80px 80px 70px 90px 90px 30px", gap: "12px", padding: "9px 18px", borderTop: "1px solid #eeeeec", borderBottom: "1px solid #eeeeec", background: "#fbfbfa", color: "#8a8a8a", fontSize: "12px", minWidth: "760px"}}><span >Name</span><span >Status</span><span style={{textAlign: "right"}}>Sent</span><span style={{textAlign: "right"}}>Reply rate</span><span style={{textAlign: "right"}}>Hot</span><span style={{textAlign: "right"}}>Cost / lead</span><span style={{textAlign: "right"}}>Spent</span><span ></span></div>
    {campaigns.map((c, c_i) => (<Fragment key={c_i}><div className="sample-hover-bg" onClick={c.go} role="button" tabIndex={0} onKeyDown={press} style={{display: "grid", gridTemplateColumns: "minmax(0,2fr) 1.3fr 80px 80px 70px 90px 90px 30px", gap: "12px", padding: "12px 18px", borderBottom: "1px solid #f3f3f1", alignItems: "center", cursor: "pointer", minWidth: "760px"}}><span style={{fontWeight: "500"}}>{c.name}</span><span ><span style={{display: "inline-flex", alignItems: "center", gap: "6px", border: "1px solid #e7e7e5", borderRadius: "999px", padding: "2px 9px", fontSize: "12px", color: "#3a3a3a"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: c.col}}></span>{c.state}</span></span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{c.sent}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{c.reply}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)", fontWeight: "500", color: c.hc}}>{c.hot}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)", color: "#6b6b6b"}}>{c.cpl}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{c.spent}</span><span style={{textAlign: "right", color: "#9a9a9a"}}>⋯</span></div></Fragment>))}
    <div style={{display: "grid", gridTemplateColumns: "minmax(0,2fr) 1.3fr 80px 80px 70px 90px 90px 30px", gap: "12px", padding: "12px 18px", fontWeight: "500", minWidth: "760px", background: "#fbfbfa"}}><span >Total</span><span style={{color: "#8a8a8a", fontWeight: "400"}}>0 of 7 running</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>662</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>3.2%</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>6</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>$4.41</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>$26.48</span><span ></span></div>
  </div>
</div>
</>)}

{v.campaign && (<>
<div style={{maxWidth: "1240px", margin: "0 auto"}}>
  <div style={{display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap"}}>
    <div ><div style={{display: "flex", alignItems: "center", gap: "10px"}}><h1 style={{fontWeight: "500", fontSize: "34px", letterSpacing: "-0.04em", margin: "0"}}>{camp}</h1><span style={{display: "inline-flex", alignItems: "center", gap: "6px", border: "1px solid #e7e7e5", borderRadius: "999px", padding: "3px 10px", fontSize: "12px", background: "#fff"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: "#0b8a5a"}}></span>Paused · no card</span></div><div style={{color: "#6b6b6b", marginTop: "6px"}}>Created Oct 9 · Project defaults for targeting and schedule</div></div>
    <div style={{display: "flex", gap: "8px"}}><span style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "8px 12px", background: "#fff"}}>Archive</span><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "7px", padding: "8px 14px", fontWeight: "500"}}>Resume</span></div>
  </div>
  <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", marginTop: "22px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", overflow: "hidden"}}>
    {stages.map((g, g_i) => (<Fragment key={g_i}><div style={{padding: "14px 16px", borderRight: "1px solid #eeeeec", position: "relative"}}><div style={{height: "2px", background: g.bar, position: "absolute", left: "0", right: "0", top: "0"}}></div><div style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>{g.n}</div><div style={{fontWeight: "500", marginTop: "4px"}}>{g.l}</div><div style={{fontSize: "12.5px", color: "#6b6b6b", marginTop: "2px"}}>{g.s}</div></div></Fragment>))}
  </div>
  <div style={{display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "20px", alignItems: "flex-start"}}>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", flex: "2 1 460px", minWidth: "0"}}>
      <div style={{display: "flex", gap: "20px", padding: "0 18px", borderBottom: "1px solid #eeeeec"}}>{tabs.map((t, t_i) => (<Fragment key={t_i}><span onClick={t.go} role="button" tabIndex={0} onKeyDown={press} style={{padding: "13px 0", cursor: "pointer", fontWeight: "500", color: t.col, borderBottom: `1.5px solid ${t.bd}`, marginBottom: "-1px"}}>{t.label}</span></Fragment>))}</div>
      {tab.setup && (<><div style={{padding: "6px 18px 18px"}}>
        {setupRows.map((r, r_i) => (<Fragment key={r_i}><div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "16px 0", borderBottom: "1px solid #f3f3f1"}}><span style={{color: "#6b6b6b"}}>{r.l}</span><span style={{lineHeight: "1.55"}}>{r.v}</span></div></Fragment>))}
        <div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "16px 0", borderBottom: "1px solid #f3f3f1"}}><span style={{color: "#6b6b6b"}}>Targeting</span><span style={{display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center"}}><span style={{border: "1px solid #e7e7e5", borderRadius: "5px", padding: "2px 8px", fontSize: "12.5px"}}>US</span><span style={{border: "1px solid #e7e7e5", borderRadius: "5px", padding: "2px 8px", fontSize: "12.5px"}}>UK</span><span style={{border: "1px solid #e7e7e5", borderRadius: "5px", padding: "2px 8px", fontSize: "12.5px"}}>Ireland</span><span style={{color: "#6b6b6b"}}>· 1–500 employees</span><a href="#" onClick={goTargeting} style={{marginLeft: "auto", fontWeight: "500"}}>Edit →</a></span></div>
        <div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "16px 0"}}><span style={{color: "#6b6b6b"}}>Example clients</span><span style={{display: "flex", gap: "6px", flexWrap: "wrap"}}><span style={{background: "#f1f1ef", borderRadius: "5px", padding: "3px 9px", fontSize: "12.5px"}}>Sweet Pea Events</span><span style={{background: "#f1f1ef", borderRadius: "5px", padding: "3px 9px", fontSize: "12.5px"}}>Tupelo Honey</span><span style={{background: "#f1f1ef", borderRadius: "5px", padding: "3px 9px", fontSize: "12.5px"}}>The Bloom Lab</span><span style={{background: "#f1f1ef", borderRadius: "5px", padding: "3px 9px", fontSize: "12.5px"}}>Verde & Vine</span></span></div>
      </div></>)}
      {tab.leads && (<><div >
        <div style={{display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.4fr) 110px 90px", gap: "12px", padding: "9px 18px", background: "#fbfbfa", color: "#8a8a8a", fontSize: "12px", borderBottom: "1px solid #eeeeec"}}><span >Person</span><span >Company</span><span >Email</span><span style={{textAlign: "right"}}>Status</span></div>
        {leads.map((l, l_i) => (<Fragment key={l_i}><div style={{display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.4fr) 110px 90px", gap: "12px", padding: "11px 18px", borderBottom: "1px solid #f3f3f1", alignItems: "center"}}><span style={{display: "flex", alignItems: "center", gap: "9px", fontWeight: "500"}}><span style={{width: "24px", height: "24px", borderRadius: "50%", background: "#f1f1ef", display: "grid", placeItems: "center", font: "500 10px var(--font-mono)"}}>{l.i}</span>{l.n}</span><span style={{color: "#6b6b6b"}}>{l.r}</span><span style={{font: "11.5px var(--font-mono)", color: "#6b6b6b"}}>verified</span><span style={{textAlign: "right", fontSize: "12.5px", color: l.sc}}>{l.s}</span></div></Fragment>))}
      </div></>)}
      {tab.progress && (<><div style={{padding: "18px", display: "grid", gap: "16px"}}>{funnel.map((f, f_i) => (<Fragment key={f_i}><div style={{display: "grid", gridTemplateColumns: "140px minmax(0,1fr) 70px", gap: "14px", alignItems: "center"}}><span style={{color: "#6b6b6b"}}>{f.l}</span><div style={{height: "22px", background: "#f6f6f4", borderRadius: "4px"}}><div style={{height: "22px", width: `${f.w}%`, background: "#0a0a0a", borderRadius: "4px", minWidth: "3px"}}></div></div><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{f.v}</span></div></Fragment>))}</div></>)}
    </div>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", display: "flex", flexDirection: "column", minWidth: "0", flex: "1 1 280px"}}>
      <div style={{padding: "13px 18px", borderBottom: "1px solid #eeeeec", display: "flex", justifyContent: "space-between"}}><b style={{fontWeight: "600"}}>Agent log</b><span style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>live</span></div>
      <div style={{padding: "16px 18px 4px"}}>
        {activity.map((a, a_i) => (<Fragment key={a_i}><div style={{display: "grid", gridTemplateColumns: "12px minmax(0,1fr)", gap: "12px"}}><div style={{display: "flex", flexDirection: "column", alignItems: "center"}}><span style={{width: "7px", height: "7px", borderRadius: "50%", background: a.c, marginTop: "6px", flex: "none"}}></span><span style={{flex: "1", width: "1px", background: "#eeeeec"}}></span></div><div style={{paddingBottom: "16px", lineHeight: "1.5"}}><div style={{font: "11px var(--font-mono)", color: "#9a9a9a"}}>{a.w}</div>{a.t}</div></div></Fragment>))}
      </div>
      <div style={{margin: "0 14px 14px", border: "1px solid #e7e7e5", borderRadius: "8px", padding: "10px 12px", color: "#9a9a9a", display: "flex", justifyContent: "space-between"}}>Ask the agent to change something…<span style={{fontFamily: "var(--font-mono)"}}>↵</span></div>
    </div>
  </div>
</div>
</>)}

{v.conv && (<>
<div className="sample-conversations" style={{height: "100%", display: "grid", gridTemplateColumns: "300px minmax(0,1fr) 250px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", overflow: "hidden", minHeight: "560px", margin: "-4px 0"}}>
  <div style={{borderRight: "1px solid #eeeeec", display: "flex", flexDirection: "column", minHeight: "0"}}>
    <div style={{padding: "12px", borderBottom: "1px solid #eeeeec", display: "grid", gap: "8px"}}><div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}><b style={{fontWeight: "600", fontSize: "15px"}}>{boxTitle}</b><span style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>{boxCount}</span></div><div style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "7px 10px", color: "#9a9a9a"}}>Search name, company, email</div><div style={{display: "flex", gap: "6px", fontSize: "12px"}}><span style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "4px 9px"}}>All campaigns ⌄</span><span style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "4px 9px"}}>{boxFilter} ⌄</span></div></div>
    <div style={{overflow: "auto", flex: "1"}}>
      {box.sent && (<><div >{contacts.map((c, c_i) => (<Fragment key={c_i}><div onClick={c.go} role="button" tabIndex={0} onKeyDown={press} style={{padding: "12px 14px", borderBottom: "1px solid #f3f3f1", cursor: "pointer", background: c.bg, boxShadow: c.sh}}><div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}><span style={{display: "flex", alignItems: "center", gap: "8px", fontWeight: "500"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: c.dot}}></span>{c.n}</span><span style={{font: "11px var(--font-mono)", color: "#9a9a9a"}}>{c.d}</span></div><div style={{fontSize: "12.5px", color: "#6b6b6b", margin: "3px 0 0 14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{c.snip}</div></div></Fragment>))}</div></>)}
      {box.inbox && (<><div style={{padding: "56px 24px", textAlign: "center"}}><div style={{fontWeight: "500", fontSize: "16px"}}>You're all caught up</div><div style={{color: "#6b6b6b", margin: "6px 0 16px", lineHeight: "1.5"}}>Hot leads awaiting your reply appear here. Replying, or changing a lead's status, clears them.</div><span onClick={goSent} role="button" tabIndex={0} onKeyDown={press} style={{border: "1px solid #0a0a0a", borderRadius: "7px", padding: "7px 12px", fontWeight: "500", cursor: "pointer"}}>See who replied →</span></div></>)}
    </div>
  </div>
  <div style={{display: "flex", flexDirection: "column", minHeight: "0", minWidth: "0"}}>
    {box.sent && (<><div style={{display: "flex", flexDirection: "column", flex: "1", minHeight: "0"}}>
      <div style={{padding: "14px 22px", borderBottom: "1px solid #eeeeec", display: "flex", justifyContent: "space-between", alignItems: "center"}}><span style={{fontWeight: "600", fontSize: "15px"}}>Larksilk × {cur.co}</span><span style={{display: "flex", gap: "6px", fontSize: "12px"}}><span style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "4px 9px"}}>Mark as hot</span><span style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "4px 9px"}}>Not interested</span></span></div>
      <div style={{padding: "22px", overflow: "auto", flex: "1", lineHeight: "1.65", display: "grid", gap: "18px", alignContent: "start"}}>
        <div style={{border: "1px solid #eeeeec", borderRadius: "10px", padding: "16px 18px"}}><div style={{display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "10px"}}><span ><b style={{fontWeight: "600"}}>Maya Ortiz</b> <span style={{color: "#8a8a8a"}}>to {cur.email}</span></span><span style={{fontFamily: "var(--font-mono)", fontSize: "11.5px", color: "#9a9a9a"}}>Oct 11 · 08:01</span></div>Hi {cur.first},<br  /><br  />Saw that {cur.co} designs full-scale event installs. At that pace fresh florals get expensive fast and wilt under venue lights. Larksilk ships premium silk by the box, so one buy carries across events.<br  /><br  />Want a sample box to compare against your last fresh order?<br  /><br  />Maya</div>
        <div style={{border: "1px solid #eeeeec", borderRadius: "10px", padding: "16px 18px", background: "#fbfbfa"}}><div style={{display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "10px"}}><b style={{fontWeight: "600"}}>{cur.n}</b><span style={{fontFamily: "var(--font-mono)", fontSize: "11.5px", color: "#9a9a9a"}}>Oct 22 · 11:01</span></div>{cur.reply}</div>
        <div style={{display: "flex", alignItems: "center", gap: "10px", fontSize: "12.5px", color: "#6b6b6b"}}><span style={{flex: "1", height: "1px", background: "#eeeeec"}}></span>Auto-reply drafted · sends in 21h unless you edit<span style={{flex: "1", height: "1px", background: "#eeeeec"}}></span></div>
      </div>
      <div style={{margin: "0 18px 18px", border: "1px solid #0a0a0a", borderRadius: "10px"}}><div style={{padding: "12px 14px", color: "#9a9a9a", minHeight: "48px"}}>Write your reply…</div><div style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", borderTop: "1px solid #eeeeec"}}><span style={{display: "flex", gap: "12px", color: "#6b6b6b", fontSize: "12.5px"}}><span >Attach</span><span >Cc</span><span >Booking link</span></span><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "6px", padding: "6px 14px", fontWeight: "500"}}>Send <span style={{fontFamily: "var(--font-mono)", opacity: "0.6", fontSize: "11px"}}>⌘↵</span></span></div></div>
    </div></>)}
    {box.inbox && (<><div style={{flex: "1", display: "grid", placeItems: "center", color: "#8a8a8a"}}>No conversation selected</div></>)}
  </div>
  <div style={{borderLeft: "1px solid #eeeeec", padding: "18px", background: "#fbfbfa", overflow: "auto"}}>
    {box.sent && (<><div >
      <span style={{width: "40px", height: "40px", borderRadius: "50%", background: "#e7e7e5", display: "grid", placeItems: "center", font: "500 13px var(--font-mono)"}}>{cur.i}</span>
      <div style={{fontWeight: "600", fontSize: "15px", marginTop: "10px"}}>{cur.n}</div><div style={{color: "#6b6b6b"}}>{cur.role}</div>
      {leadFacts.map((f, f_i) => (<Fragment key={f_i}><div style={{display: "flex", justifyContent: "space-between", gap: "10px", padding: "10px 0", borderBottom: "1px solid #eeeeec", fontSize: "12.5px"}}><span style={{color: "#8a8a8a"}}>{f.l}</span><span style={{textAlign: "right", fontWeight: "500"}}>{f.v}</span></div></Fragment>))}
    </div></>)}
  </div>
</div>
</>)}

{v.settings && (<>
<div style={{maxWidth: "860px", margin: "0 auto"}}>
  <h1 style={{fontWeight: "500", fontSize: "34px", letterSpacing: "-0.04em", margin: "0"}}>{pageTitle}</h1><div style={{color: "#6b6b6b", marginTop: "6px"}}>{pageSub}</div>

  {page.docs && (<><div style={{marginTop: "24px", display: "grid", gap: "20px"}}>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff"}}>
      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 20px", borderBottom: "1px solid #eeeeec"}}><span style={{display: "flex", gap: "12px", alignItems: "center"}}><span style={{width: "40px", height: "40px", borderRadius: "8px", background: "#0a0a0a", color: "#fff", display: "grid", placeItems: "center", fontWeight: "600", fontSize: "17px"}}>L</span><span ><b style={{fontWeight: "600"}}>Larksilk</b><div style={{font: "12px var(--font-mono)", color: "#8a8a8a"}}>larksilk.com · not verified</div></span></span><span style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "7px 12px"}}>Refresh from website</span></div>
      <div style={{padding: "6px 20px 8px"}}>{fields.map((f, f_i) => (<Fragment key={f_i}><div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "14px 0", borderBottom: "1px solid #f3f3f1", alignItems: "center"}}><span style={{color: "#6b6b6b"}}>{f.l}</span><span style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "8px 11px", lineHeight: "1.5"}}>{f.v}</span></div></Fragment>))}
        <div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "14px 0", alignItems: "center"}}><span style={{color: "#6b6b6b"}}>Competitors</span><span style={{display: "flex", gap: "6px", flexWrap: "wrap"}}><span style={{font: "12px var(--font-mono)", border: "1px solid #e7e7e5", borderRadius: "5px", padding: "3px 8px"}}>afloral.com ×</span><span style={{font: "12px var(--font-mono)", border: "1px solid #e7e7e5", borderRadius: "5px", padding: "3px 8px"}}>nearlynatural.com ×</span><span style={{font: "12px var(--font-mono)", border: "1px solid #e7e7e5", borderRadius: "5px", padding: "3px 8px"}}>floralsupply.com ×</span><span style={{fontSize: "12px", color: "#8a8a8a", padding: "3px 4px"}}>+11</span></span></div></div>
      <div style={{padding: "12px 20px", borderTop: "1px solid #eeeeec", background: "#fbfbfa", display: "flex", justifyContent: "flex-end", borderRadius: "0 0 10px 10px"}}><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "7px", padding: "7px 14px", fontWeight: "500"}}>Save changes</span></div>
    </div>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", padding: "18px 20px"}}><b style={{fontWeight: "600"}}>Reply facts</b><div style={{color: "#6b6b6b", margin: "2px 0 14px"}}>What auto-replies may say about pricing, capabilities and proof.</div><div style={{borderLeft: "2px solid #0a0a0a", padding: "2px 0 2px 14px", lineHeight: "1.55"}}><div style={{display: "flex", alignItems: "center", gap: "8px", fontWeight: "500"}}>Capabilities <span style={{font: "10.5px var(--font-mono)", border: "1px solid #e7e7e5", borderRadius: "4px", padding: "1px 6px", color: "#6b6b6b"}}>extracted</span></div>Premium silk flowers shipped by the box from NJ. One purchase carries across events, with no wilting under venue lighting.<div style={{fontSize: "12px", color: "#8a8a8a", marginTop: "4px"}}>From 4 replies you sent, Oct 13</div></div></div>
  </div></>)}

  {page.targeting && (<><div style={{marginTop: "24px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff"}}>
    <div style={{padding: "18px 20px", borderBottom: "1px solid #eeeeec"}}><div style={{font: "11px var(--font-mono)", color: "#8a8a8a", letterSpacing: "0.06em", marginBottom: "10px"}}>GEOGRAPHY</div><div style={{display: "flex", gap: "6px", flexWrap: "wrap"}}>{geo.map((g, g_i) => (<Fragment key={g_i}><span className="sample-hover-border" onClick={g.rm} role="button" tabIndex={0} onKeyDown={press} style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "5px 10px", cursor: "pointer", background: "#fbfbfa"}}>{g.n} <span style={{color: "#9a9a9a"}}>×</span></span></Fragment>))}</div><div style={{marginTop: "12px", border: "1px solid #e7e7e5", borderRadius: "7px", padding: "9px 11px", color: "#9a9a9a"}}>Add a country, state or city</div></div>
    <div style={{padding: "18px 20px", borderBottom: "1px solid #eeeeec"}}><div style={{font: "11px var(--font-mono)", color: "#8a8a8a", letterSpacing: "0.06em", marginBottom: "10px"}}>COMPANY SIZE</div><div style={{display: "flex", gap: "6px", flexWrap: "wrap"}}>{sizes.map((z, z_i) => (<Fragment key={z_i}><span onClick={z.go} role="button" tabIndex={0} onKeyDown={press} style={{border: `1px solid ${z.bd}`, background: z.bg, color: z.col, borderRadius: "6px", padding: "6px 11px", cursor: "pointer"}}>{z.l}</span></Fragment>))}</div></div>
    <div style={{padding: "12px 20px", background: "#fbfbfa", display: "flex", justifyContent: "space-between", alignItems: "center", borderRadius: "0 0 10px 10px"}}><span style={{color: "#6b6b6b", fontSize: "12.5px"}}>Re-search finds new leads for 6 campaigns.</span><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "7px", padding: "7px 14px", fontWeight: "500"}}>Save and re-search</span></div>
  </div></>)}

  {page.schedule && (<><div style={{marginTop: "24px", border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", overflowX: "auto"}}>
    <div style={{display: "grid", gridTemplateColumns: "minmax(150px,1.6fr) repeat(7,52px) 110px", padding: "10px 20px", borderBottom: "1px solid #eeeeec", color: "#8a8a8a", fontSize: "12px", background: "#fbfbfa", minWidth: "680px"}}><span >Country</span>{days.map((d, d_i) => (<Fragment key={d_i}><span style={{textAlign: "center"}}>{d}</span></Fragment>))}<span style={{textAlign: "right"}}>Local hours</span></div>
    {sched.map((r, r_i) => (<Fragment key={r_i}><div style={{display: "grid", gridTemplateColumns: "minmax(150px,1.6fr) repeat(7,52px) 110px", padding: "0 20px", borderBottom: "1px solid #f3f3f1", alignItems: "center", minWidth: "680px"}}><span style={{padding: "11px 0", fontWeight: "500"}}>{r.c} <span style={{font: "11px var(--font-mono)", color: "#9a9a9a", fontWeight: "400"}}>{r.z}</span></span>{r.cells.map((x, x_i) => (<Fragment key={x_i}><span onClick={x.flip} role="button" tabIndex={0} onKeyDown={press} style={{display: "grid", placeItems: "center", height: "40px", cursor: "pointer"}}><span style={{width: "16px", height: "16px", borderRadius: "4px", border: `1px solid ${x.bd}`, background: x.bg, color: "#fff", fontSize: "10px", display: "grid", placeItems: "center"}}>{x.m}</span></span></Fragment>))}<span style={{textAlign: "right", font: "12px var(--font-mono)", color: "#6b6b6b"}}>{r.t}</span></div></Fragment>))}
    <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", padding: "16px 20px", minWidth: "680px"}}><span ><b style={{fontWeight: "500"}}>Smart sending days</b><div style={{color: "#6b6b6b", fontSize: "12.5px"}}>Respects local weekends and recommends Sundays, which convert like weekdays.</div></span><span onClick={tg.smart.flip} role="button" tabIndex={0} onKeyDown={press} style={{width: "34px", height: "20px", borderRadius: "10px", background: tg.smart.bg, position: "relative", cursor: "pointer", flex: "none"}}><span style={{position: "absolute", top: "2px", left: `${tg.smart.left}px`, width: "16px", height: "16px", borderRadius: "50%", background: "#fff", boxShadow: "0 1px 2px #0003"}}></span></span></div>
  </div></>)}

  {page.auto && (<><div style={{marginTop: "24px", display: "grid", gap: "20px"}}>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))"}}>
      <div style={{padding: "18px 20px", borderRight: "1px solid #eeeeec"}}><b style={{fontWeight: "600"}}>Instructions</b><div style={{color: "#6b6b6b", fontSize: "12.5px", margin: "2px 0 12px"}}>Optional. Combined with proven practices; facts come from your company profile.</div><div style={{border: "1px solid #e7e7e5", borderRadius: "7px", height: "130px", padding: "10px 12px", color: "#9a9a9a"}}>e.g. Keep it under 80 words. Offer a sample box before a call.</div><div style={{display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "10px"}}><span style={{fontSize: "12px", border: "1px dashed #d4d4d0", borderRadius: "5px", padding: "3px 8px"}}>+ Send booking link</span><span style={{fontSize: "12px", border: "1px dashed #d4d4d0", borderRadius: "5px", padding: "3px 8px"}}>+ No pressure</span><span style={{fontSize: "12px", border: "1px dashed #d4d4d0", borderRadius: "5px", padding: "3px 8px"}}>+ Only true facts</span></div></div>
      <div style={{padding: "18px 20px", background: "#fbfbfa"}}><div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}><b style={{fontWeight: "600"}}>Preview</b><span style={{display: "flex", gap: "4px"}}>{arLeads.map((p, p_i) => (<Fragment key={p_i}><span onClick={p.go} role="button" tabIndex={0} onKeyDown={press} style={{width: "24px", height: "24px", borderRadius: "50%", display: "grid", placeItems: "center", font: "500 10px var(--font-mono)", cursor: "pointer", background: p.bg, color: p.col}}>{p.n}</span></Fragment>))}</span></div><div style={{marginTop: "14px", background: "#fff", border: "1px solid #eeeeec", borderRadius: "8px", padding: "10px 12px", lineHeight: "1.5", maxWidth: "85%"}}>Hi, can you share pricing?</div><div style={{margin: "8px 0 0 auto", background: "#0a0a0a", color: "#fff", borderRadius: "8px", padding: "10px 12px", lineHeight: "1.5", maxWidth: "90%"}}>Hi {arName}, pricing is per box and drops with volume. I can send a sample box to compare against your last order. Here's a time if easier: calendly.com/larksilk/30min</div></div>
    </div>
    <div style={{border: "1px solid #e7e7e5", borderRadius: "10px", background: "#fff", padding: "4px 20px"}}>
      <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0", borderBottom: "1px solid #f3f3f1"}}><span ><b style={{fontWeight: "500"}}>Reply automatically</b><div style={{color: "#6b6b6b", fontSize: "12.5px"}}>Drafts wait 24h for your review, then send.</div></span><span onClick={tg.arEmail.flip} role="button" tabIndex={0} onKeyDown={press} style={{width: "34px", height: "20px", borderRadius: "10px", background: tg.arEmail.bg, position: "relative", cursor: "pointer", flex: "none"}}><span style={{position: "absolute", top: "2px", left: `${tg.arEmail.left}px`, width: "16px", height: "16px", borderRadius: "50%", background: "#fff", boxShadow: "0 1px 2px #0003"}}></span></span></div>
      <div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "14px 0", borderBottom: "1px solid #f3f3f1", alignItems: "center"}}><span style={{color: "#6b6b6b"}}>Booking link</span><span style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "8px 11px", font: "12.5px var(--font-mono)"}}>https://calendly.com/larksilk/30min</span></div>
      <div style={{display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: "20px", padding: "14px 0", alignItems: "center"}}><span style={{color: "#6b6b6b"}}>Cc on every reply</span><span style={{border: "1px solid #e7e7e5", borderRadius: "7px", padding: "8px 11px", color: "#9a9a9a"}}>Add email…</span></div>
    </div>
  </div></>)}
</div>
</>)}

  </main>
</div>
</div>
  );
}

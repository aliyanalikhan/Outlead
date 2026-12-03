/* eslint-disable */
// @ts-nocheck
// Generated once from the owner's design file `Outlead.dc.html`, word for word, for local development only:
// its offer, price and figures are not confirmed, so builds show the real landing page instead.
"use client";

import { Fragment, useState } from "react";

class Page {
  state = { domain: 'larksilk.com', budget: 20, faq: 0 };
  faqData = [['How does Outlead work?','Give it your website. It learns what you sell and who is likely to buy, writes to each lead, follows up, and stays within your daily budget. When a lead asks for a call, it sends your booking link.'],['Will it work for my business?','Yes, if you sell to other businesses. Enter your website above and the free preview shows who the agent would contact.'],['Why do you ask for a card?','You get $30 in credits when you set up billing. The card is only verified. After the credits are used you pay per email sent, within your daily budget.'],['Will emails land in spam?','Emails go out from pre-warmed mailboxes, not your company domain, each with SPF, DKIM and DMARC. Mailboxes that are blocklisted or bounce too much are paused.'],['Where do leads come from?','A database of 105M+ companies and their decision-makers. You can also upload a CSV and the agent emails every contact that passes the same verification checks.'],['Which countries and languages?','Any country or state, and cities where the company location is known. Emails are written in the recipient\u2019s language when supported, or you choose from 30.']];
  renderVals() {
    const s = this.state;
    const clean = (s.domain.trim() || 'yourcompany.com').replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/.*$/,'');
    const fmt = n => n.toLocaleString('en-US');
    const ini = t => t.split(/[\s.]+/).filter(Boolean).map(w => w[0]).join('').slice(0,2).toUpperCase();
    const R = (arr, w) => arr.map(r => ({ i: ini(r[0]), a: r[0], b: r[1], c: r[2], w: r[3] == null ? 0 : r[3], cc: r[4] || '#555' }));
    return {
      domain: s.domain, clean, initial: clean[0].toUpperCase(), onDomain: e => this.setState({ domain: e.target.value }),
      kpis: [['Emails sent','662','+212 this week','#0a0a0a'],['Inbox rate','97.4%','last 30 days','#8a8a8a'],['Hot leads','6','+4 this week','#0b8a5a'],['Cost per lead','$4.41','median $9','#8a8a8a']].map(k => ({ l: k[0], v: k[1], d: k[2], c: k[3] })),
      mockRows: [['Hotel buyers','Scaling','#0a0a0a','214','3','$1.69'],['Restaurant groups','Scaling','#0a0a0a','188','2','$1.87'],['Boutique hotels','Working','#8a8a8a','158','1','$2.02'],['Venue managers','Paused','#d4d4d0','61','0','—'],['Property managers','Paused','#d4d4d0','41','0','—']].map(r => ({ n: r[0], s: r[1], c: r[2], sent: r[3], hot: r[4], cpl: r[5] })),
      steps: [
        { n: '1.1', t: 'Learns what you sell', b: 'It reads your site, studies the competitors you overlap with, and writes a plain summary of your offer. You can correct anything before it goes further.', head: 'Studying ' + clean, tag: 'researching', dot: '#0b8a5a', isRows: true, rad: '6px', rows: R([['afloral.com','Silk and dried florals, retail','','',''],['nearlynatural.com','Artificial plants, retail + trade','','',''],['silksareforever.com','Silk arrangements, retail','','',''],['floralsupply.com','Wholesale florist supply','','',''],['save-on-crafts.com','Event and craft supply','','','']].map(r => [r[0],r[1],'mapped',null,'#8a8a8a'])) },
        { n: '1.2', t: 'Works out who buys it', b: 'Segments are proposed and scored on fit, so outreach starts with the buyers most likely to say yes.', head: 'Customer segments', tag: '5 proposed', dot: '#0a0a0a', isRows: true, rad: '6px', rows: R([['Hotel buyers','2,140 companies','92%',92],['Restaurant groups','1,860 companies','88%',88],['Florist shops','3,410 companies','85%',85],['Venue managers','920 companies','79%',79],['Boutique hotels','1,280 companies','74%',74]]) },
        { n: '1.3', t: 'Finds those exact people', b: 'It searches by industry, role, size and location, and only keeps addresses that pass verification.', head: 'Decision makers', tag: '8,206 verified', dot: '#0a0a0a', isRows: true, rad: '50%', rows: R([['Rachel Whitfield','Owner · Sweet Pea Events','verified',null],['Dana Okafor','Lead Designer · Tupelo Honey','verified',null],['Mia Castellanos','Founder · The Bloom Lab','verified',null],['Priya Raman','Event Producer · Verde & Vine','verified',null],['Jack Delaney','Owner · Delaney Floral Co.','verified',null]]) },
        { n: '1.4', t: 'Writes each a personal email', b: 'Every email opens with something specific about the recipient\u2019s company, in their language, with follow-ups scheduled.', head: 'Draft · Dana Okafor', tag: 'ready to send', dot: '#0a0a0a', isMail: true },
        { n: '1.5', t: 'Handles replies, books meetings', b: 'It answers questions from your company facts and sends your booking link when someone wants to talk.', head: 'Thread · Tupelo Honey', tag: 'meeting booked', dot: '#0b8a5a', isThread: true },
        { n: '1.6', t: 'Moves budget to what works', b: 'Each segment is scored on cost per hot lead. Winners get more of the daily budget and the rest are paused.', head: 'Campaign performance', tag: 'auto-optimising', dot: '#0a0a0a', isRows: true, rad: '6px', rows: R([['Hotel buyers','Scaling','$1.69',90,'#0a0a0a'],['Restaurant groups','Scaling','$1.87',80,'#0a0a0a'],['Florist shops','Working','$2.02',60,'#0a0a0a'],['Houses of worship','Paused','$6.33',18,'#9a9a9a'],['Property managers','Paused','$5.80',20,'#9a9a9a']]) }
      ],
      figures: [['105M','companies in the database'],['400M','people profiles'],['97%','inbox placement'],['30','languages written natively']].map(f => ({ v: f[0], l: f[1] })),
      budget: s.budget, onBudget: e => this.setState({ budget: +e.target.value }),
      calc: [['Monthly spend','$' + fmt(s.budget*30)],['Emails sent','~' + fmt(Math.round(s.budget*30/0.04))],['Hot leads (est.)','~' + fmt(Math.round(s.budget*30/9))],['Subscription','$0']].map(c => ({ l: c[0], v: c[1] })),
      faqs: this.faqData.map((f,i) => ({ q: f[0], a: f[1], sign: s.faq===i ? '\u2212' : '+', display: s.faq===i ? 'block' : 'none', toggle: () => this.setState({ faq: s.faq===i ? -1 : i }) }))
    };
  }
}

function usePage() {
  const [patch, setPatch] = useState({});
  const page = new Page();
  page.state = { ...page.state, ...patch };
  page.setState = (update) => setPatch((previous) => ({ ...previous, ...update }));
  return page.renderVals();
}

const press = (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.currentTarget.click();
};

export function LandingExact() {
  const { budget, calc, clean, domain, faqs, figures, initial, kpis, mockRows, onBudget, onDomain, steps } = usePage();
  return (
    <div className="landing-exact"><div style={{background: "#fafaf9", color: "#0a0a0a", fontFamily: "var(--font-sans),sans-serif"}}>
<div style={{maxWidth: "1320px", margin: "0 auto", borderLeft: "1px solid #e7e7e5", borderRight: "1px solid #e7e7e5"}}>

<header style={{display: "flex", alignItems: "center", gap: "40px", padding: "0 32px", height: "64px", borderBottom: "1px solid #e7e7e5", position: "sticky", top: "0", background: "#fafaf9ee", backdropFilter: "blur(8px)", zIndex: "5"}}>
  <a href="#top" style={{display: "flex", alignItems: "center", gap: "8px", textDecoration: "none", fontWeight: "600", fontSize: "19px", letterSpacing: "-0.03em"}}>Outlead<span style={{width: "6px", height: "6px", background: "#0b8a5a", marginTop: "7px"}}></span></a>
  <nav style={{display: "flex", gap: "28px", fontSize: "14px", flex: "1"}}><a href="#how" style={{textDecoration: "none", color: "#555"}}>Product</a><a href="#data" style={{textDecoration: "none", color: "#555"}}>Data</a><a href="#price" style={{textDecoration: "none", color: "#555"}}>Pricing</a><a href="#faq" style={{textDecoration: "none", color: "#555"}}>FAQ</a></nav>
  <a href="/login" style={{textDecoration: "none", fontSize: "14px"}}>Sign in</a>
  <a className="landing-hover" href="/signup" style={{textDecoration: "none", fontSize: "14px", background: "#0a0a0a", color: "#fff", padding: "9px 16px", borderRadius: "999px"}}>Start free →</a>
</header>

<section id="top" style={{padding: "96px 32px 0"}}>
  <div style={{display: "flex", justifyContent: "space-between", font: "12px var(--font-mono),monospace", color: "#6b6b6b", textTransform: "uppercase", letterSpacing: "0.06em"}}><span >Autonomous B2B outbound</span><span style={{display: "flex", alignItems: "center", gap: "8px"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: "#0b8a5a"}}></span>Agents running now</span></div>
  <h1 style={{fontWeight: "500", fontSize: "clamp(56px,9.4vw,138px)", lineHeight: "0.92", letterSpacing: "-0.055em", margin: "36px 0 0", textWrap: "balance"}}>Outbound that<br  />runs itself.</h1>
  <div style={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "48px", marginTop: "56px", alignItems: "end"}}>
    <p style={{fontSize: "21px", lineHeight: "1.45", color: "#3a3a3a", margin: "0", maxWidth: "520px", letterSpacing: "-0.01em", textWrap: "pretty"}}>Enter your website. Outlead learns what you sell, finds the people who buy it, writes each one a researched email, follows up, and books the meeting on your calendar.</p>
    <div >
      <div style={{display: "flex", background: "#fff", border: "1px solid #0a0a0a", borderRadius: "999px", padding: "5px", boxShadow: "0 1px 0 #0a0a0a"}}>
        <span style={{display: "flex", alignItems: "center", paddingLeft: "18px", font: "15px var(--font-mono),monospace", color: "#9a9a9a"}}>https://</span>
        <input value={domain} onChange={onDomain} placeholder="yourcompany.com" style={{flex: "1", minWidth: "0", border: "0", outline: "none", padding: "0 6px", font: "500 15px var(--font-mono),monospace", background: "transparent", color: "#0a0a0a"}} />
        <a className="landing-hover" href="/signup" style={{border: "0", background: "#0a0a0a", color: "#fff", font: "500 15px var(--font-sans)", padding: "13px 22px", borderRadius: "999px", cursor: "pointer", whiteSpace: "nowrap", textDecoration: "none"}}>Find my leads</a>
      </div>
      <div style={{display: "flex", gap: "24px", marginTop: "14px", fontSize: "13px", color: "#6b6b6b", paddingLeft: "18px", flexWrap: "wrap"}}><span >$30 free credit</span><span >No domains to set up</span><span >First replies in ~24h</span></div>
    </div>
  </div>

  <div style={{margin: "72px -1px 0", border: "1px solid #e7e7e5", borderBottom: "0", background: "#fff", borderRadius: "12px 12px 0 0", overflow: "hidden", boxShadow: "0 30px 80px -30px #0000002e", height: "560px", position: "relative"}}>
    <div style={{display: "flex", alignItems: "center", gap: "6px", height: "38px", padding: "0 14px", borderBottom: "1px solid #eeeeec", background: "#fbfbfa"}}><span style={{width: "10px", height: "10px", borderRadius: "50%", background: "#e3e3e0"}}></span><span style={{width: "10px", height: "10px", borderRadius: "50%", background: "#e3e3e0"}}></span><span style={{width: "10px", height: "10px", borderRadius: "50%", background: "#e3e3e0"}}></span><span style={{margin: "0 auto", font: "11.5px var(--font-mono),monospace", color: "#8a8a8a", background: "#f1f1ef", padding: "4px 40px", borderRadius: "6px"}}>app.outlead.com/{clean}</span></div>
    <div style={{display: "grid", gridTemplateColumns: "200px minmax(0,1fr)", height: "100%"}}>
      <div style={{borderRight: "1px solid #eeeeec", padding: "16px 12px", fontSize: "12.5px", display: "flex", flexDirection: "column", gap: "2px", background: "#fbfbfa"}}>
        <div style={{display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px 14px", fontWeight: "600"}}><span style={{width: "18px", height: "18px", borderRadius: "4px", background: "#0a0a0a", color: "#fff", display: "grid", placeItems: "center", fontSize: "10px"}}>{initial}</span>{clean}</div>
        <div style={{padding: "6px 8px", borderRadius: "5px", background: "#efefed", fontWeight: "500"}}>Overview</div><div style={{padding: "6px 8px", color: "#555"}}>Campaigns</div><div style={{padding: "6px 8px", color: "#555", display: "flex", justifyContent: "space-between"}}>Inbox<span style={{font: "11px var(--font-mono)", color: "#0b8a5a"}}>3</span></div><div style={{padding: "6px 8px", color: "#555"}}>Sent</div>
        <div style={{padding: "14px 8px 4px", font: "10.5px var(--font-mono)", color: "#9a9a9a", letterSpacing: "0.06em"}}>SETUP</div><div style={{padding: "6px 8px", color: "#555"}}>Company profile</div><div style={{padding: "6px 8px", color: "#555"}}>Targeting</div><div style={{padding: "6px 8px", color: "#555"}}>Schedule</div><div style={{padding: "6px 8px", color: "#555"}}>Auto-replies</div>
      </div>
      <div style={{padding: "22px 26px", overflow: "hidden"}}>
        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}><div style={{fontSize: "17px", fontWeight: "600", letterSpacing: "-0.02em"}}>Overview</div><div style={{display: "flex", gap: "6px", fontSize: "11.5px"}}><span style={{border: "1px solid #e7e7e5", borderRadius: "6px", padding: "5px 10px"}}>Last 7 days</span><span style={{background: "#0a0a0a", color: "#fff", borderRadius: "6px", padding: "5px 10px"}}>New campaign</span></div></div>
        <div style={{display: "grid", gridTemplateColumns: "repeat(4,1fr)", border: "1px solid #eeeeec", borderRadius: "8px", marginTop: "16px"}}>
          {kpis.map((k, k_i) => (<Fragment key={k_i}><div style={{padding: "12px 14px", borderRight: "1px solid #eeeeec"}}><div style={{fontSize: "11px", color: "#8a8a8a"}}>{k.l}</div><div style={{fontSize: "22px", fontWeight: "500", letterSpacing: "-0.03em", marginTop: "2px"}}>{k.v}</div><div style={{font: "10.5px var(--font-mono)", color: k.c, marginTop: "2px"}}>{k.d}</div></div></Fragment>))}
        </div>
        <div style={{border: "1px solid #eeeeec", borderRadius: "8px", marginTop: "14px", padding: "12px 14px"}}>
          <div style={{display: "flex", justifyContent: "space-between", fontSize: "11.5px"}}><span style={{fontWeight: "500"}}>Replies by day</span><span style={{fontFamily: "var(--font-mono)", color: "#8a8a8a"}}>21 total</span></div>
          <svg viewBox="0 0 600 90" preserveAspectRatio="none" style={{width: "100%", height: "90px", marginTop: "8px", display: "block"}}><polyline points="0,80 100,76 200,70 300,58 400,40 500,30 600,12" fill="none" stroke="#0a0a0a" strokeWidth="1.5"></polyline><polyline points="0,86 100,85 200,84 300,80 400,74 500,70 600,62" fill="none" stroke="#c9c9c6" strokeWidth="1.5" stroke-dasharray="3 3"></polyline></svg>
        </div>
        <div style={{border: "1px solid #eeeeec", borderRadius: "8px", marginTop: "14px", fontSize: "12px"}}>
          <div style={{display: "grid", gridTemplateColumns: "minmax(0,2fr) 1fr 60px 60px 70px", padding: "8px 14px", color: "#8a8a8a", fontSize: "11px", borderBottom: "1px solid #eeeeec"}}><span >Campaign</span><span >Status</span><span style={{textAlign: "right"}}>Sent</span><span style={{textAlign: "right"}}>Hot</span><span style={{textAlign: "right"}}>Cost/lead</span></div>
          {mockRows.map((r, r_i) => (<Fragment key={r_i}><div style={{display: "grid", gridTemplateColumns: "minmax(0,2fr) 1fr 60px 60px 70px", padding: "9px 14px", borderBottom: "1px solid #f3f3f1", alignItems: "center"}}><span style={{fontWeight: "500"}}>{r.n}</span><span style={{display: "flex", alignItems: "center", gap: "6px", color: "#555"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: r.c}}></span>{r.s}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{r.sent}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{r.hot}</span><span style={{textAlign: "right", fontFamily: "var(--font-mono)"}}>{r.cpl}</span></div></Fragment>))}
        </div>
      </div>
    </div>
    <div style={{position: "absolute", left: "0", right: "0", bottom: "0", height: "120px", background: "linear-gradient(transparent,#fafaf9)"}}></div>
  </div>
</section>

<section id="how" style={{borderTop: "1px solid #e7e7e5"}}>
  <div style={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", borderBottom: "1px solid #e7e7e5"}}>
    <div style={{padding: "96px 32px 64px"}}><div style={{font: "12px var(--font-mono),monospace", color: "#6b6b6b", letterSpacing: "0.06em"}}>01 — THE PIPELINE</div><h2 style={{fontWeight: "500", fontSize: "64px", lineHeight: "0.98", letterSpacing: "-0.045em", margin: "20px 0 0"}}>Six jobs.<br  />One agent.<br  />No handoffs.</h2></div>
    <div style={{padding: "96px 32px 64px", borderLeft: "1px solid #e7e7e5", display: "flex", alignItems: "flex-end"}}><p style={{fontSize: "19px", lineHeight: "1.5", color: "#3a3a3a", margin: "0", maxWidth: "460px", textWrap: "pretty"}}>Most outbound tools give you one piece: a database, a sender, a writer. Outlead does the whole job and learns from every reply. Below is a real run for a silk-flower wholesaler.</p></div>
  </div>
  {steps.map((s, s_i) => (<Fragment key={s_i}>
    <div style={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", borderBottom: "1px solid #e7e7e5"}}>
      <div style={{padding: "56px 32px", display: "flex", flexDirection: "column", gap: "16px"}}>
        <div style={{font: "12px var(--font-mono),monospace", color: "#6b6b6b"}}>{s.n}</div>
        <h3 style={{fontWeight: "500", fontSize: "38px", lineHeight: "1.05", letterSpacing: "-0.035em", margin: "0"}}>{s.t}</h3>
        <p style={{fontSize: "17px", lineHeight: "1.55", color: "#4a4a4a", margin: "0", maxWidth: "440px", textWrap: "pretty"}}>{s.b}</p>
      </div>
      <div style={{padding: "40px 32px", borderLeft: "1px solid #e7e7e5", background: "#f4f4f2"}}>
        <div style={{background: "#fff", border: "1px solid #e7e7e5", borderRadius: "10px", boxShadow: "0 12px 30px -18px #00000030", fontSize: "13px", overflow: "hidden"}}>
          <div style={{display: "flex", justifyContent: "space-between", padding: "11px 16px", borderBottom: "1px solid #eeeeec", fontSize: "12px"}}><span style={{fontWeight: "500"}}>{s.head}</span><span style={{fontFamily: "var(--font-mono)", color: "#8a8a8a", display: "flex", alignItems: "center", gap: "6px"}}><span style={{width: "5px", height: "5px", borderRadius: "50%", background: s.dot}}></span>{s.tag}</span></div>
          {s.isMail && (<><div style={{padding: "16px 18px", lineHeight: "1.6", color: "#2a2a2a"}}><div style={{fontSize: "12px", color: "#8a8a8a", borderBottom: "1px solid #f1f1ef", paddingBottom: "10px", marginBottom: "12px"}}>Subject <span style={{color: "#0a0a0a", fontWeight: "500", marginLeft: "8px"}}>Larksilk × Tupelo Honey</span></div>Hi Dana,<br  /><br  />Saw that <span style={{background: "#e6f4ee", borderBottom: "1px solid #0b8a5a"}}>Tupelo Honey designs full-scale event installs</span>. At that pace fresh florals get expensive fast and wilt under venue lights. Larksilk ships premium silk by the box from NJ, so one buy carries across events.<br  /><br  />Want a sample box to compare against your last fresh order?</div></>)}
          {s.isThread && (<><div style={{padding: "16px", display: "flex", flexDirection: "column", gap: "10px"}}><div style={{alignSelf: "flex-start", background: "#f1f1ef", borderRadius: "10px 10px 10px 2px", padding: "9px 12px", maxWidth: "75%"}}>How do these hold up under venue lighting?</div><div style={{alignSelf: "flex-end", background: "#0a0a0a", color: "#fff", borderRadius: "10px 10px 2px 10px", padding: "9px 12px", maxWidth: "75%"}}>They keep their colour under stage and LED light. Happy to send a sample box.</div><div style={{alignSelf: "flex-start", background: "#f1f1ef", borderRadius: "10px 10px 10px 2px", padding: "9px 12px", maxWidth: "75%"}}>Interesting. Can you do Tuesday 2pm?</div><div style={{alignSelf: "flex-end", border: "1px solid #e7e7e5", borderRadius: "8px", padding: "9px 12px", fontSize: "12px", display: "flex", gap: "8px", alignItems: "center"}}><span style={{width: "6px", height: "6px", borderRadius: "50%", background: "#0b8a5a"}}></span>Meeting booked · Tue 14:00 · invite sent</div></div></>)}
          {s.isRows && (<><div >
            {s.rows.map((r, r_i) => (<Fragment key={r_i}><div style={{display: "grid", gridTemplateColumns: "28px minmax(0,1.5fr) minmax(0,1fr) 72px", gap: "12px", alignItems: "center", padding: "10px 16px", borderBottom: "1px solid #f3f3f1"}}><span style={{width: "26px", height: "26px", borderRadius: s.rad, background: "#f1f1ef", display: "grid", placeItems: "center", font: "500 10.5px var(--font-mono)", color: "#555"}}>{r.i}</span><span style={{minWidth: "0"}}><div style={{fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{r.a}</div><div style={{fontSize: "11.5px", color: "#8a8a8a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{r.b}</div></span><span style={{height: "4px", background: "#f1f1ef", borderRadius: "2px", position: "relative"}}><span style={{position: "absolute", left: "0", top: "0", bottom: "0", width: `${r.w}%`, background: "#0a0a0a", borderRadius: "2px"}}></span></span><span style={{textAlign: "right", font: "12px var(--font-mono)", color: r.cc}}>{r.c}</span></div></Fragment>))}
          </div></>)}
        </div>
      </div>
    </div>
  </Fragment>))}
</section>

<section id="data" style={{background: "#0a0a0a", color: "#fafaf9"}}>
  <div style={{padding: "96px 32px 40px", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "40px", flexWrap: "wrap"}}><div ><div style={{font: "12px var(--font-mono),monospace", color: "#8a8a8a", letterSpacing: "0.06em"}}>02 — DATA AND DELIVERY</div><h2 style={{fontWeight: "500", fontSize: "64px", lineHeight: "0.98", letterSpacing: "-0.045em", margin: "20px 0 0"}}>Its own data.<br  />Its own mailboxes.</h2></div><p style={{fontSize: "17px", lineHeight: "1.55", color: "#a3a3a3", maxWidth: "420px", margin: "0", textWrap: "pretty"}}>Emails go from pre-warmed mailboxes with SPF, DKIM and DMARC set, never from your company domain. Any mailbox that is blocklisted or bounces too much is paused.</p></div>
  <div style={{display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", borderTop: "1px solid #262626"}}>
    {figures.map((f, f_i) => (<Fragment key={f_i}><div style={{padding: "36px 32px 56px", borderRight: "1px solid #262626"}}><div style={{fontWeight: "500", fontSize: "clamp(44px,5.5vw,80px)", letterSpacing: "-0.05em", lineHeight: "1"}}>{f.v}</div><div style={{fontSize: "14px", color: "#a3a3a3", marginTop: "14px"}}>{f.l}</div></div></Fragment>))}
  </div>
</section>

<section id="price" style={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", borderBottom: "1px solid #e7e7e5"}}>
  <div style={{padding: "96px 32px"}}><div style={{font: "12px var(--font-mono),monospace", color: "#6b6b6b", letterSpacing: "0.06em"}}>03 — PRICING</div><h2 style={{fontWeight: "500", fontSize: "64px", lineHeight: "0.98", letterSpacing: "-0.045em", margin: "20px 0 24px"}}>Four cents<br  />an email.</h2><p style={{fontSize: "18px", lineHeight: "1.5", color: "#3a3a3a", maxWidth: "420px", margin: "0", textWrap: "pretty"}}>No subscription and no seats. Finding leads is free. You set a daily budget, change it whenever you like, and pay only for emails already sent.</p></div>
  <div style={{padding: "96px 32px", borderLeft: "1px solid #e7e7e5", background: "#fff"}}>
    <div style={{display: "flex", justifyContent: "space-between", alignItems: "baseline"}}><span style={{fontSize: "14px", color: "#6b6b6b"}}>Daily budget</span><span style={{fontWeight: "500", fontSize: "44px", letterSpacing: "-0.04em"}}>${budget}</span></div>
    <input type="range" min="5" max="100" step="5" value={budget} onChange={onBudget} style={{width: "100%", margin: "18px 0 28px"}} />
    <div style={{borderTop: "1px solid #0a0a0a"}}>
      {calc.map((c, c_i) => (<Fragment key={c_i}><div style={{display: "flex", justifyContent: "space-between", padding: "16px 0", borderBottom: "1px solid #eeeeec", fontSize: "16px"}}><span style={{color: "#4a4a4a"}}>{c.l}</span><span style={{fontFamily: "var(--font-mono)", fontWeight: "500"}}>{c.v}</span></div></Fragment>))}
    </div>
    <div style={{fontSize: "12px", color: "#8a8a8a", marginTop: "12px"}}>Estimates per month, using a median of $9 per hot lead.</div>
    <a className="landing-hover" href="#top" style={{display: "block", textAlign: "center", marginTop: "28px", textDecoration: "none", background: "#0a0a0a", color: "#fff", padding: "15px", borderRadius: "999px", fontWeight: "500"}}>Start with $30 free</a>
  </div>
</section>

<section id="faq" style={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)"}}>
  <div style={{padding: "96px 32px"}}><div style={{font: "12px var(--font-mono),monospace", color: "#6b6b6b", letterSpacing: "0.06em"}}>04 — FAQ</div><h2 style={{fontWeight: "500", fontSize: "48px", lineHeight: "1", letterSpacing: "-0.04em", margin: "20px 0 0"}}>Questions.</h2></div>
  <div style={{padding: "96px 32px", borderLeft: "1px solid #e7e7e5"}}>
    <div style={{borderTop: "1px solid #0a0a0a"}}>
      {faqs.map((f, f_i) => (<Fragment key={f_i}><div style={{borderBottom: "1px solid #e7e7e5"}}><div onClick={f.toggle} role="button" tabIndex={0} onKeyDown={press} style={{display: "flex", justifyContent: "space-between", gap: "24px", padding: "22px 0", cursor: "pointer", fontSize: "19px", fontWeight: "500", letterSpacing: "-0.015em"}}>{f.q}<span style={{font: "400 20px var(--font-mono)", color: "#6b6b6b"}}>{f.sign}</span></div><div style={{display: f.display, padding: "0 0 24px", fontSize: "16px", lineHeight: "1.6", color: "#4a4a4a", maxWidth: "640px", textWrap: "pretty"}}>{f.a}</div></div></Fragment>))}
    </div>
  </div>
</section>

<section style={{borderTop: "1px solid #e7e7e5", padding: "120px 32px 96px"}}>
  <h2 style={{fontWeight: "500", fontSize: "clamp(56px,9vw,132px)", lineHeight: "0.92", letterSpacing: "-0.055em", margin: "0"}}>Your first replies<br  />by tomorrow<span style={{color: "#0b8a5a"}}>.</span></h2>
  <div style={{display: "flex", gap: "12px", marginTop: "44px", flexWrap: "wrap"}}><a className="landing-hover" href="#top" style={{textDecoration: "none", background: "#0a0a0a", color: "#fff", padding: "16px 28px", borderRadius: "999px", fontWeight: "500"}}>Find my leads →</a><a href="#how" style={{textDecoration: "none", border: "1px solid #0a0a0a", padding: "16px 28px", borderRadius: "999px", fontWeight: "500"}}>See how it works</a></div>
</section>

<footer style={{borderTop: "1px solid #e7e7e5", display: "grid", gridTemplateColumns: "minmax(0,2fr) repeat(3,minmax(0,1fr))", fontSize: "14px"}}>
  <div style={{padding: "40px 32px"}}><div style={{display: "flex", alignItems: "center", gap: "8px", fontWeight: "600", fontSize: "19px", letterSpacing: "-0.03em"}}>Outlead<span style={{width: "6px", height: "6px", background: "#0b8a5a", marginTop: "7px"}}></span></div><div style={{color: "#8a8a8a", marginTop: "10px"}}>© 2026 Outlead</div></div>
  <div style={{padding: "40px 32px", borderLeft: "1px solid #e7e7e5", display: "flex", flexDirection: "column", gap: "10px"}}><span style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>PRODUCT</span><a href="#how" style={{textDecoration: "none"}}>How it works</a><a href="#price" style={{textDecoration: "none"}}>Pricing</a><a href="#data" style={{textDecoration: "none"}}>Data</a></div>
  <div style={{padding: "40px 32px", borderLeft: "1px solid #e7e7e5", display: "flex", flexDirection: "column", gap: "10px"}}><span style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>COMPANY</span><a href="#top" style={{textDecoration: "none"}}>About</a><a href="#top" style={{textDecoration: "none"}}>Affiliates</a><a href="#top" style={{textDecoration: "none"}}>Support</a></div>
  <div style={{padding: "40px 32px", borderLeft: "1px solid #e7e7e5", display: "flex", flexDirection: "column", gap: "10px"}}><span style={{font: "11px var(--font-mono)", color: "#8a8a8a"}}>LEGAL</span><a href="/terms" style={{textDecoration: "none"}}>Terms</a><a href="/privacy" style={{textDecoration: "none"}}>Privacy</a><a href="/acceptable-use" style={{textDecoration: "none"}}>Compliance</a></div>
</footer>

</div>
</div></div>
  );
}

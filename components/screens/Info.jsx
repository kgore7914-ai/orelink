'use client'
import { WA_CHANNEL, SUPPORT, FEES, COMPANY, LEGAL_UPDATED, whoRuns } from '../../lib/constants.js'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from '../../lib/nav.js'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFeed, evData } from '../../lib/feed.js'
import FeedForm, { FeedDelete } from '../feed/FeedForm.jsx'
import { NewsItem } from './Feed.jsx'
import { SkRows } from '../Loader.jsx'

// Simple pages copied from the prototype.
export function BackHome() {
  const nav = useNavigate()
  return <button className="lnk" onClick={() => nav('/')}>{'←'} Home</button>
}

export function About() {
  return <div className="pgn">
    <h2 style={{ margin: '10px 0' }}>About us</h2>
    <div className="card lg">
      <p>OreLink is Zimbabwe{'’'}s marketplace for the mining trade, built in Zimbabwe for miners, buyers, equipment suppliers and service providers.</p>
      <p>Small-scale miners lose money every day to fake buyers, wrong weights and unpaid loads. OreLink fixes that in three ways:</p>
      <ul>
        <li><b>Every member is checked.</b> ID, address, a live selfie and licences are reviewed before anyone can list, buy or chat.</li>
        <li><b>Deals run on record.</b> Offers are agreed in the chat and signed by both sides. Then OreLink tests the grade, holds the payment, weighs the load and pays the seller on delivery.</li>
        <li><b>Your details stay private.</b> Phone numbers are never shared, and maps show only the district.</li>
      </ul>
      <p className="sub">{whoRuns()}</p>
    </div>
    <Contact />
  </div>
}

function Contact() {
  return <div className="card lg">
    <b>Talk to a person</b>
    <p className="sub">Stuck on verification, a listing or a deal? Our team answers {SUPPORT.hours}.</p>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      <a className="btn s" href={SUPPORT.wa} target="_blank" rel="noopener noreferrer">WhatsApp {SUPPORT.phone}</a>
      <a className="btn s g" href={'mailto:' + SUPPORT.email}>{SUPPORT.email}</a>
    </div>
  </div>
}

const usd = (n) => 'USD ' + n
const HELP = [
  ['start', 'Getting started', [
    ['What is OreLink?', 'A marketplace for Zimbabwe’s mining trade. Verified members buy and sell minerals, mines, equipment, fuel and services, and OreLink runs each agreed deal from signing to delivery.'],
    ['Is it free?', 'Browsing is free. To list, buy, make offers or chat, you verify your account once: ' + usd(FEES.person) + ' for a person or ' + usd(FEES.company) + ' for a company. Any costs for a deal, such as the assay and transport, are shown in the deal before you pay.'],
    ['Do I need to download an app?', 'No. OreLink works in the browser on any phone or computer. You can add it to your home screen so it opens like an app.'],
    ['Who can join?', 'Anyone aged 18 or older who trades in, or supplies, Zimbabwe’s mining sector. Buyers from outside Zimbabwe can join, but they need the right permits for international trade.'],
  ]],
  ['verify', 'Verification', [
    ['Why do I need to be verified?', 'So every member is a real, identified person or company. You can browse without verifying, but you can’t list, buy or chat until you’re verified.'],
    ['What do I need?', ['Your National ID, passport or driver’s licence, front and back.', 'Proof of address dated within the last 3 months, such as a utility bill, bank statement, council bill or tenancy agreement.', 'A live selfie: you blink and turn your head, and the app compares your face with your ID photo on your own phone.', 'Your mining or trading document: a claim, special grant or lease for sellers, or a buyer’s or dealer’s licence for buyers.', 'Your company registration, if you register as a company.', 'An export or import permit if you trade across borders.']],
    ['How much does it cost?', usd(FEES.person) + ' for a person, ' + usd(FEES.company) + ' for a company, paid once by EcoCash, OneMoney or card through Paynow.'],
    ['How long does it take?', 'Our team checks most applications within one working day. You get the result in the app and on WhatsApp.'],
    ['Why was I declined?', 'The most common reasons are a blurry or cut-off photo, an expired document, a name that doesn’t match, or a selfie that doesn’t match your ID. The message tells you which one applies. Fix it and send it again; you don’t pay twice.'],
    ['What does the badge mean?', 'A verified badge means our team checked the member’s ID and documents. It doesn’t guarantee the grade or quality of what they sell. OreLink’s deal checks cover that.'],
  ]],
  ['listing', 'Listing and buying', [
    ['How do I list something?', 'Tap Post, choose the market (minerals, mines, equipment, fuel and energy, or services), and add photos, the grade or condition, the quantity, the price and the district. Your listing goes live straight away.'],
    ['What is a buyer request?', 'A post that says what you want to buy, for example “Chrome concentrate 42%, 30 t”. Sellers who have it reply with offers in the chat.'],
    ['Why does the map only show the district?', 'To protect sites and stockpiles. Exact locations are never shown.'],
    ['What can’t I list?', 'Anything you don’t own or aren’t licensed to sell; minerals from illegal mining; gold except through licensed channels; diamonds and other precious stones without a licence; and anything the law doesn’t allow you to export. See the Terms of use for the full list.'],
  ]],
  ['deals', 'Deals and payment', [
    ['How does a deal work?', ['Agree the mineral, grade, quantity and price in the chat with an offer card.', 'Both sides sign the OreLink agreement on their phone.', 'An OreLink sampler takes and seals a sample, and a partner lab tests it.', 'The buyer pays the full amount into the OreLink holding account.', 'The load is weighed at the site, transported, and weighed again on arrival.', 'OreLink pays the seller, and both sides rate the deal.'], true],
    ['What does a deal cost?', 'The assay and transport costs for your deal are shown in the deal before you pay. Nothing is charged without being shown to you first.'],
    ['What if the grade is lower than stated?', 'The price goes down in proportion, or the buyer can cancel without penalty.'],
    ['When does the seller get paid?', 'After delivery is weighed and confirmed, usually within two working days.'],
    ['Can I deal outside OreLink?', 'No. Once you sign, the deal stays inside OreLink. Dealing outside means you lose OreLink’s checks and the held payment, and your account may be suspended.'],
    ['What if something goes wrong?', 'Open the deal and tap Report a problem. OreLink looks into it first. If it can’t be settled, it goes to mediation, then to the courts of Zimbabwe.'],
  ]],
  ['safety', 'Safety tips', [
    ['How do I stay safe?', ['Never pay anyone directly. Pay only into the OreLink holding account shown in your deal.', 'OreLink staff will never ask for your password or a code we’ve sent you.', 'Be careful with prices far below market; they’re a common sign of a scam.', 'Don’t share your phone number or meet alone to hand over goods. OreLink arranges collection and delivery.', 'Report anyone who asks you to leave OreLink, pay up front, or skip the assay.']],
    ['I think someone is a scammer', 'Open their profile and tap Report this member. Our team reviews every report, and members who break the rules are suspended.'],
  ]],
  ['account', 'Your account', [
    ['Can I get the other person’s number?', 'No. Phone numbers are never shared. You talk inside OreLink, and OreLink contacts you on WhatsApp only about your account and deals.'],
    ['Is my information safe?', 'Only the OreLink team sees your ID, documents and phone number. The Privacy policy explains the details.'],
    ['How do I delete my account?', 'Go to Profile, then Settings, then Delete account. Some records are kept for the time the law requires; the Privacy policy explains which ones.'],
  ]],
]

function Answer({ a, ol }) {
  if (Array.isArray(a)) {
    const L = ol ? 'ol' : 'ul'
    return <L className="sub">{a.map((x) => <li key={x}>{x}</li>)}</L>
  }
  return <p className="sub">{a}</p>
}

// Opens the section named in the address (e.g. /help#verify) and scrolls to it.
function useHashScroll() {
  useEffect(() => {
    const go = () => {
      const id = (window.location.hash || '').slice(1)
      const el = id && document.getElementById(id)
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    }
    go()
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])
}

export function Help() {
  useHashScroll()
  return <div className="pgn">
    <h2 style={{ margin: '10px 0' }}>Help and support</h2>
    <a className="card wa-ch" href={WA_CHANNEL} target="_blank" rel="noopener noreferrer">
      <span className="wa-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18.3L5 19z" /></svg></span>
      <span><b>Follow OreLink on WhatsApp</b><span className="sub">Price moves, news and app updates, straight to your WhatsApp.</span></span>
      <span className="wa-go">Follow</span>
    </a>
    <div className="hp-jump" role="navigation">{HELP.map((s) => <a key={s[0]} href={'#' + s[0]}>{s[1]}</a>)}</div>
    {HELP.map((s) => <section key={s[0]} id={s[0]} className="hp-sec">
      <h3>{s[1]}</h3>
      {s[2].map((x) => <details key={x[0]} className="card"><summary><b>{x[0]}</b></summary><Answer a={x[1]} ol={x[2]} /></details>)}
    </section>)}
    <Contact />
    <div className="sub" style={{ margin: '12px 0' }}><a className="lnk" href="/terms">Terms of use</a> · <a className="lnk" href="/privacy">Privacy policy</a> · <a className="lnk" href="/disclaimer">Disclaimer</a></div>
  </div>
}

function Legal({ title, items, intro }) {
  return <div className="pgn">
    <h2 style={{ margin: '10px 0 2px' }}>{title}</h2>
    <div className="sub" style={{ marginBottom: 10 }}>Last updated {LEGAL_UPDATED}</div>
    <div className="card lg">
      {intro && <p>{intro}</p>}
      {items.map((x) => <div key={x[0]} className="lg-it"><b>{x[0]}</b><Answer a={x[1]} /></div>)}
    </div>
    <div className="sub" style={{ margin: '12px 0' }}>Questions? WhatsApp <a className="lnk" href={SUPPORT.wa} target="_blank" rel="noopener noreferrer">{SUPPORT.phone}</a> or email <a className="lnk" href={'mailto:' + SUPPORT.email}>{SUPPORT.email}</a>.
      <br /><a className="lnk" href="/terms">Terms of use</a> · <a className="lnk" href="/privacy">Privacy policy</a> · <a className="lnk" href="/disclaimer">Disclaimer</a></div>
  </div>
}

const owner = () => COMPANY.legal || 'OreLink'
export function Terms() {
  return <Legal title="Terms of use" items={[
    ['1. Who we are', whoRuns() + ' These terms are an agreement between you and OreLink (“OreLink”, “we”).'],
    ['2. Who can use OreLink', 'You must be 18 or older and legally able to enter into contracts. If you act for a company, you confirm that you’re authorised to do so.'],
    ['3. Your account', 'Give true, current information and keep it up to date. Keep your password private. You’re responsible for everything done through your account. One person or company may have only one account.'],
    ['4. Verification', 'You can browse without verifying. To list, buy, make offers or chat, you must pass OreLink’s checks of your identity, address and licences, and pay the one-off verification fee: ' + usd(FEES.person) + ' for a person or ' + usd(FEES.company) + ' for a company. We may refuse, pause or remove verification if documents are false, expired or don’t match, or if you registered as a person while trading for a company.'],
    ['5. Listings', 'You may list only goods and services that you own or are authorised to sell. Descriptions, grades, quantities and photos must be true. We may edit, hide or remove any listing that breaks these terms or the law.'],
    ['6. What isn’t allowed', ['Minerals from unlicensed or illegal mining.', 'Gold or silver traded outside the channels the law requires (Fidelity Gold Refinery and its licensed agents, or another licensed refinery).', 'Diamonds and other precious stones without the required licence.', 'Minerals offered for export when their export is banned or needs a permit you don’t hold, including raw (unprocessed) minerals and lithium concentrate.', 'Stolen goods, false documents, fake grades or weights.', 'Sharing contact details to move a deal outside OreLink.', 'Harassment, threats, or misleading other members.']],
    ['7. How deals work', 'When two members sign the OreLink deal agreement, OreLink manages the deal: sampling and assay, the held payment, transport, weighing and delivery, as set out in that agreement. The sale is between the buyer and the seller. OreLink is not the buyer or the seller, and doesn’t own the goods.'],
    ['8. Payments held by OreLink', 'The buyer pays into the OreLink holding account. We hold the money for the deal and release it to the seller after delivery is weighed and confirmed, or return it to the buyer if the deal is cancelled under the agreement. Held money doesn’t earn interest. Payments are processed by Paynow and our bank.'],
    ['9. Fees', 'Verification: ' + usd(FEES.person) + ' for a person or ' + usd(FEES.company) + ' for a company, paid once. Assay and transport costs are shown in the deal. Fees are shown before you pay and aren’t refundable once the service has been provided, unless the law requires it.'],
    ['10. Following the law', 'You’re responsible for holding the licences, permits and tax registrations your trade needs, and for paying any royalties and taxes. We may ask for proof at any time, and we may report suspected illegal trade to the authorities.'],
    ['11. Communication', 'Members talk inside OreLink. We contact you by WhatsApp, email or SMS about your account, your verification and your deals. The WhatsApp channel is optional, and you can leave it at any time.'],
    ['12. Content and prices', 'News headlines link to the publisher’s own website. Metal prices come from outside sources, may be delayed, and are a guide only. Nothing on OreLink is financial, legal or investment advice.'],
    ['13. Suspension and closing accounts', 'We may suspend or close an account that breaks these terms or the law, or that puts other members at risk. You may close your account at any time. Deals already signed must still be completed or cancelled under the deal agreement.'],
    ['14. Liability', 'We run our checks with reasonable care, but we can’t guarantee every member’s honesty or every document. To the extent the law allows, ' + owner() + ' isn’t liable for indirect losses, lost profits, or losses caused by a member’s own false information. Nothing in these terms limits rights you have under the Consumer Protection Act.'],
    ['15. Disputes', 'Tell us first through Report a problem. If we can’t settle it within 30 days, either side may refer it to mediation, then to the courts of Zimbabwe.'],
    ['16. Changes', 'We may update these terms. We’ll tell you in the app before major changes take effect. If you keep using OreLink after that, you accept the new terms.'],
    ['17. Law', 'These terms are governed by the laws of Zimbabwe.'],
  ]} />
}

export function Privacy() {
  return <Legal title="Privacy policy" intro={'This policy explains what OreLink collects, why, and the choices you have, under Zimbabwe’s Cyber and Data Protection Act [Chapter 12:07].'} items={[
    ['Who is responsible', whoRuns() + ' OreLink is the data controller for your information. Contact us about your data at ' + SUPPORT.email + '.'],
    ['What we collect', ['Account: name, phone number, Gmail address, password (stored only in scrambled form), role and district.', 'Verification: ID photos, proof of address, your live selfie, licences, permits and company documents.', 'Activity: listings, offers, chats, deal records, ratings and reports.', 'Payments: amounts and payment references. We never see your card or mobile money PIN.', 'Device: basic usage data, such as the pages you open, to keep OreLink working and secure.']],
    ['Why we use it', 'To verify members, prevent fraud, run deals, process payments, send you updates, keep the records the law requires, and improve OreLink. We don’t sell your data.'],
    ['Your face check', 'The blink, head-turn and face-match checks run on your own phone. Our team sees the selfie only to confirm your verification.'],
    ['Who can see what', ['Other members see your name or business name, your district, your badge, your listings and your ratings. They never see your phone number, email, ID or documents.', 'The OreLink team sees what it needs for checks, deals and support.', 'Service providers that process data for us: Supabase (database and file storage), Paynow (payments), Meta (WhatsApp messages), Brevo (email codes), and the assay labs and transporters on deals you sign, who see only what they need, such as the lot and the collection district.', 'The authorities, when the law requires it.']],
    ['Data stored outside Zimbabwe', 'Some of our service providers store data on servers outside Zimbabwe. We choose providers with strong security and follow the Act’s rules for sending data abroad.'],
    ['How long we keep it', 'As long as your account is open. After you close it, we keep verification and deal records for five years, as anti-money-laundering law requires, then delete them. Other data, such as chats not linked to a deal, is deleted within 90 days.'],
    ['Your rights', 'You can ask to see the data we hold about you, correct it, or have it deleted where the law allows. You can also object to marketing. Contact ' + SUPPORT.email + '. If you’re not happy with our answer, you can complain to POTRAZ, the Data Protection Authority.'],
    ['Security', 'Data is encrypted in transit, documents are kept in private storage, and staff access is limited. If a breach affects you, we’ll tell you and POTRAZ as the law requires.'],
    ['Children', 'OreLink is for people aged 18 and over. We delete accounts we find belong to anyone younger.'],
  ]} />
}

export function Disclaimer() {
  return <Legal title="Disclaimer" items={[
    ['Not advice', 'Prices, news and market information on OreLink are general information. They aren’t financial, investment, legal or tax advice.'],
    ['Prices', 'Metal prices come from outside sources and may be delayed or differ from what Fidelity Gold Refinery, MMCZ or buyers actually pay.'],
    ['News', 'Headlines and summaries come from each publisher’s public feed. The full story belongs to the publisher and opens on their website. OreLink doesn’t check or endorse outside news.'],
    ['Members', 'The verified badge confirms identity and documents. It doesn’t guarantee a member’s honesty or the quality of what they sell. Check every offer, and use OreLink’s deal process.'],
    ['The law', 'Mineral trading in Zimbabwe is regulated. Gold and silver are marketed through Fidelity Gold Refinery and licensed channels, other minerals for export through the Minerals Marketing Corporation of Zimbabwe (MMCZ), and the export of raw minerals and lithium concentrate is currently banned. Make sure you’re licensed before you buy, sell or move minerals.'],
    ['Events', 'Event details come from organisers. Confirm dates and venues with the organiser before you travel.'],
  ]} />
}

function Pk({ n, pr, ds, on, soon }) {
  return (
    <div className={'pk' + (on ? ' on' : '') + (soon ? ' soon' : '')}>
      <span className="rd" />
      <span><b>{n}</b> <span className="sub">{pr}</span>{ds && <div className="sub">{ds}</div>}</span>
      {soon && <span className="tag">Coming soon</span>}
    </div>
  )
}
export function Subscription() {
  const nav = useNavigate()
  const { profile, isV } = useAuth()
  return <div className="pgn">
    <h2 style={{ margin: '10px 0 4px' }}>Subscription</h2>
    <div className="sub" style={{ marginBottom: 10 }}>Your package depends on how you joined OreLink.</div>
    <Pk n={((profile && profile.plan) || 'Member') + ' registration'} pr={'USD ' + FEES.person + ' · company USD ' + FEES.company} ds="One-off fee. Verification badge, listing, buying and chat." on />
    {isV ? <div className="note">{'✅'} Your registration is active.</div> : <button className="btn" onClick={() => nav('/me')}>Pay and get verified</button>}
  </div>
}

export function Notifications() {
  const nav = useNavigate()
  const { user } = useAuth()
  const [list, setList] = useState(null)
  const load = useCallback(async () => {
    if (!user) return
    const { data } = await supabase.from('notices').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100)
    setList(data || [])
  }, [user])
  useEffect(() => {
    load()
    if (!user) return
    const ch = supabase.channel('notices-' + user.id + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notices', filter: 'user_id=eq.' + user.id }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [user, load])
  async function open(n) {
    if (!n.read) await supabase.from('notices').update({ read: true }).eq('id', n.id)
    if (n.thread_id) nav('/chats?t=' + n.thread_id)
    else if (n.data && n.data.sym) nav('/feed?m=' + encodeURIComponent(n.data.sym))
    else if (n.data && n.data.url) { window.open(n.data.url, '_blank', 'noopener'); load() }
    else load()
  }
  async function allRead() {
    await supabase.from('notices').update({ read: true }).eq('user_id', user.id).eq('read', false)
    load()
  }
  const unread = (list || []).filter((n) => !n.read).length
  return <div className="pgn">
    <div className="row"><h2 style={{ margin: '10px 0' }}>Notifications</h2>{unread > 0 && <button className="btn s g" onClick={allRead}>Mark all read</button>}</div>
    {!list ? <SkRows n={5} />
      : list.length ? list.map((n) => (
        <button key={n.id} className={'nt ' + (n.read ? 'rd' : 'un')} onClick={() => open(n)}>
          <i className="dot" />
          <span style={{ flex: 1, minWidth: 0 }}><b>{n.title}</b><span>{n.body}</span><span style={{ display: 'block', fontSize: 12, marginTop: 4 }}>{new Date(n.created_at).toLocaleString()}</span></span>
        </button>
      )) : <div className="note">No notifications yet. Updates on your deals, from OreLink, will appear here and on WhatsApp.</div>}
  </div>
}

export function News() {
  const { feed } = useFeed()
  const n = feed.filter((x) => x.type === 'news')
  return <div className="pgn">
    <BackHome />
    <h2 style={{ margin: '10px 0' }}>News</h2>
    <FeedForm type="news" />
    {n.length ? n.map((x) => <NewsItem key={x.id} x={x} />) : <div className="note">No news yet.</div>}
  </div>
}

export function Events() {
  const { feed } = useFeed()
  const d = evData(feed)
  return <div className="pgn">
    <h2 style={{ margin: '10px 0' }}>Events</h2>
    <div className="sub">Mining expos, trade fairs, workshops and meetups across Zimbabwe.</div>
    <FeedForm type="event" />
    {d.length ? d.map((x, i) => (
      <div className="card" key={x.id || i}>
        <div className="evr">
          <div className="edt"><b>{x.d.getDate()}</b><span>{x.d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</span></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <span className="ntag amb">{x.smp ? 'SAMPLE EVENT' : 'UPCOMING EVENT'}</span>
            <div className="big" style={{ marginTop: 6 }}>{x.t}</div>
            <div className="sub">{'📍'} {(x.place || 'Zimbabwe') + ' · ' + x.d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
            {x.img && <img className="ph" style={{ marginTop: 8 }} src={x.img} alt="" />}
            <div style={{ marginTop: 6 }}>{x.b || ''}</div>
            {x.id && <FeedDelete id={x.id} />}
          </div>
        </div>
      </div>
    )) : <div className="note">No upcoming events yet. Check back soon.</div>}
  </div>
}

export function ComingSoon({ title }) {
  return <div className="pgn">
    <BackHome />
    <h2 style={{ margin: '10px 0' }}>{title}</h2>
    <div className="note">This part of OreLink is being built. It arrives in a coming update.</div>
  </div>
}

import type { Metadata } from "next";
import Script from "next/script";
import Image from "next/image";
import { absoluteUrl, breadcrumbJsonLd, faqJsonLd, jsonLdGraph, serviceJsonLd, siteName } from "../seo";
import Calculator from "./Calculator";
import DemoForm from "./DemoForm";
import Icon, { type IconName } from "./Icon";
import { CONTACT_EMAIL, PLANS, money } from "./plans";
import s from "./ai-front-desk.module.css";

const SRC_411 = "https://411locals.us/small-business-owners-dont-answer-62-of-phone-calls/";
const SRC_QUO = "https://www.quo.com/blog/why-callers-dont-leave-voicemail/";
const SRC_PIPEDA = "https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/";

const title = "AI Front Desk for Ottawa Businesses | Never Miss Another Call";
const description =
  "An AI voice receptionist for Ottawa clinics, trades and local businesses. Answers calls 24/7, books appointments, texts back missed calls and follows up with leads. From $997 setup + $197/mo (CAD).";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ai-front-desk" },
  openGraph: { title, description, url: absoluteUrl("/ai-front-desk"), siteName, type: "website", locale: "en_CA" },
  twitter: { card: "summary_large_image", title, description }
};

const steps = [
  { title: "We learn your business", body: "A short call to capture your services, hours, pricing rules, FAQs and how you want bookings handled. We do the writing and setup." },
  { title: "We build and test it with you", body: "We set up your AI receptionist, connect your calendar and number, then you listen to test calls and we tune it until you’re happy." },
  { title: "It answers, books and follows up", body: "Calls get answered, appointments land in your calendar, missed calls get a text-back, and you get a summary of every conversation." }
];

const features: { icon: IconName; title: string; body: string }[] = [
  { icon: "phone", title: "Answers every call, 24/7", body: "Nights, weekends, holidays, and while you’re with a customer. Callers get a real answer, not a voicemail beep." },
  { icon: "calendar", title: "Books appointments", body: "Checks your availability and books straight into your calendar, using the rules you set." },
  { icon: "phoneMissed", title: "Missed-call text-back", body: "If a call can’t be taken, the caller gets a text within moments so they can reply instead of moving on." },
  { icon: "repeat", title: "Follows up with leads", body: "Callers who didn’t book get a polite follow-up message so warm leads don’t go cold." },
  { icon: "file", title: "Call summaries", body: "A short summary of each call texted or emailed to you, with name, number and what they need." },
  { icon: "phoneForward", title: "Hands off to you when needed", body: "Urgent or complex? It can transfer to your cell or take a message, as you decide." }
];

const segments: { icon: IconName; title: string; body: string }[] = [
  { icon: "stethoscope", title: "Clinics", body: "Handles hours, location and booking questions and new-patient requests so your staff can focus on the people in front of them. Admin tasks only: it doesn’t give medical advice." },
  { icon: "wrench", title: "Trades & home services", body: "Catches calls while you’re on the tools: collects the address and the problem, flags urgent jobs, and books quotes or call-outs." },
  { icon: "store", title: "Family-owned & neighbourhood businesses", body: "Salons, restaurants, shops and service businesses where the owner is also the one answering the phone. The AI front desk keeps customers from falling through the cracks." }
];

const starterFeatures = [
  "AI voice receptionist, 24/7",
  "Answers your FAQs, hours and services",
  "Books appointments in your calendar",
  "Missed-call text-back",
  "Lead follow-up messages",
  "Call summaries by text or email",
  "Standard monthly call-minute allowance",
  "Done-for-you setup and testing"
];
const proExtras: { icon: IconName; text: string }[] = [
  { icon: "clock", text: "More call minutes each month" },
  { icon: "plug", text: "CRM integration" },
  { icon: "star", text: "Review requests after appointments" },
  { icon: "chart", text: "Monthly performance report" }
];

const faqs: { q: string; a: React.ReactNode; text: string }[] = [
  {
    q: "Will it sound robotic? How good is the call quality?",
    text: "Modern AI voices sound natural and respond in real time, but it is still an AI and it is not perfect. It can occasionally mishear a name or a street, or get thrown by heavy background noise or a strong accent. We test it with you on real scenarios before go-live, give you call summaries to review, and let you set it to transfer or take a message when it is not sure. The best way to judge is to hear it in the free demo.",
    a: "Modern AI voices sound natural and respond in real time, but it’s still an AI and it isn’t perfect. It can occasionally mishear a name or a street, or get thrown by heavy background noise or a strong accent. That’s why we test it with you on real scenarios before go-live, give you call summaries to review, and let you set it to transfer or take a message when it isn’t sure. The best way to judge is to hear it in the free demo."
  },
  {
    q: "How long does setup take?",
    text: "Most businesses go live within about two weeks of our kickoff call. We write the call flow from your answers, connect your calendar and phone line, and run test calls with you. The pace mostly depends on how fast we can get calendar access and set up call forwarding.",
    a: "Most businesses go live within about two weeks of our kickoff call. We do the setup: we write the call flow from your answers, build and connect it to your calendar and phone line, and run test calls with you. The pace mostly depends on how fast we can get calendar access and set up call forwarding."
  },
  {
    q: "What about privacy and PIPEDA?",
    text: "Callers' names, numbers and what they say are personal information, so Canadian privacy law (PIPEDA, or Ontario's PHIPA for health custodians) applies to how you handle them. We design the system to collect only what is needed to answer, book and follow up, to tell callers they are speaking with an automated assistant, and to give you a way to delete records on request. Some of the underlying service providers may process data outside Canada; we will tell you which providers are used and where, in writing, before you sign. This is general information, not legal advice.",
    a: (
      <>
        Callers’ names, numbers and what they say are personal information, so Canadian privacy law (PIPEDA, or Ontario’s PHIPA for health custodians) applies to how you handle them. We design the system to collect only what’s needed to answer, book and follow up, to tell callers they’re speaking with an automated assistant, and to give you a way to delete records on request. Some of the underlying service providers may process data outside Canada; we’ll tell you which providers are used and where, in writing, before you sign. Read the{" "}
        <a href={SRC_PIPEDA} target="_blank" rel="noopener noreferrer">Office of the Privacy Commissioner’s PIPEDA overview</a>. This is general information, not legal advice.
      </>
    )
  },
  {
    q: "Is it suitable for a medical or health clinic?",
    text: "For administrative tasks, yes: hours, directions, new-patient and appointment requests, and taking messages. It does not give medical advice and should not be used for emergencies; we set it to tell callers to hang up and call 911 for emergencies. You remain responsible for your own privacy obligations as a health-information custodian, and we will walk through what data the system collects.",
    a: "For administrative tasks, yes: hours, directions, new-patient and appointment requests, and taking messages. It does not give medical advice and shouldn’t be used for emergencies; we set it to tell callers to hang up and call 911 for emergencies. You’re responsible for your own privacy obligations as a health-information custodian, and we’ll walk through what data the system collects so you can make that call."
  },
  {
    q: "Is the text-back and follow-up compliant with anti-spam rules?",
    text: "Texts are sent as direct replies to people who contacted your business, and we configure follow-ups around consent and easy opt-out. Canada's anti-spam law (CASL) has specific rules for commercial electronic messages, so we will review your use case with you.",
    a: (
      <>
        Texts are sent as direct replies to people who contacted your business, and we configure follow-ups around consent and easy opt-out. Canada’s anti-spam law (CASL) has specific rules for commercial electronic messages, so we’ll review your use case with you. See{" "}
        <a href="https://fightspam.gc.ca" target="_blank" rel="noopener noreferrer">fightspam.gc.ca</a> for the official guidance.
      </>
    )
  },
  {
    q: "What if the AI can’t answer a question?",
    text: "It will not make things up. You decide the fallback: transfer the call to your cell, take a detailed message, or book a callback. Either way you get a text or email summary so nothing slips through.",
    a: "It won’t make things up. You decide the fallback: transfer the call to your cell, take a detailed message, or book a callback. Either way you get a text or email summary so nothing slips through."
  },
  {
    q: "Do I need to change my phone number?",
    text: "No. In most cases you keep your number and forward calls to the AI when you are busy or closed, or all the time. We will confirm the best setup for your phone provider during onboarding.",
    a: "No. In most cases you keep your number and forward calls to the AI when you’re busy or closed, or all the time. We’ll confirm the best setup for your phone provider during onboarding."
  },
  {
    q: "Does it handle other languages?",
    text: "English, with French available on request after testing. If many of your callers speak French, tell us and we will test it with your real questions in your demo before anything goes live. We will be honest about what works well and what does not.",
    a: "English, with French available on request after testing. If many of your callers speak French, tell us and we’ll test it with your real questions in your demo before anything goes live. We’ll be honest about what works well and what doesn’t."
  },
  {
    q: "Is there a contract? What does it cost in total?",
    text: "Pricing is a one-time setup fee plus a flat monthly fee: Starter $997 + $197/mo, Pro $1,997 + $397/mo (CAD, plus applicable taxes). Contract terms are in your written proposal; we will go through them with you before you commit.",
    a: "Pricing is a one-time setup fee plus a flat monthly fee: Starter $997 + $197/mo, Pro $1,997 + $397/mo (CAD, plus applicable taxes). Contract terms are in your written proposal; we’ll go through them with you before you commit."
  }
];

const structuredData = jsonLdGraph([
  breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: "AI Front Desk", path: "/ai-front-desk" }
  ]),
  serviceJsonLd("AI Front Desk (AI voice receptionist)", description, "/ai-front-desk"),
  faqJsonLd("/ai-front-desk#faq", faqs.map((f) => ({ question: f.q, answer: f.text })))
]);

function Head({ eyebrow, title: t, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div className={s.head}>
      <span className={s.eyebrow}><i /> {eyebrow}</span>
      <h2>{t}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

export default function AIFrontDeskPage() {
  return (
    <main className={s.page}>
      <Script
        id="marketech-ai-front-desk-structured-data"
        type="application/ld+json"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* HERO */}
      <section className={s.hero} aria-labelledby="afd-title">
        <div className={`${s.wrap} ${s.heroGrid}`}>
          <div>
            <span className={s.pill}><i /> AI Front Desk · for Ottawa local businesses</span>
            <h1 id="afd-title">Never miss <span className={s.accent}>another call.</span></h1>
            <p className={s.lede}>
              An AI receptionist that answers your phone 24/7, books appointments, texts back missed calls and follows up with leads, so the next customer doesn’t hang up and call your competitor.
            </p>
            <div className={s.actions}>
              <a href="#demo" className={s.btn}>Book a free demo <Icon name="arrow" size={18} /></a>
              <a href="#calculator" className={s.btnGhost}>What are missed calls costing me?</a>
            </div>
            <ul className={s.ticks}>
              {["Built for clinics, trades & family-owned shops", "Setup done for you", "From $197/mo + setup (CAD)"].map((t) => (
                <li key={t}><Icon name="check" size={16} className={s.tick} /> {t}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className={`${s.card} ${s.call}`}>
              <div className={s.callBar}>
                <span><Icon name="phone" size={15} className={s.tick} /> Incoming call · 9:47 PM</span>
                <span>AI answering</span>
              </div>
              <div className={s.chat}>
                <p className={s.bubble} style={{ margin: 0 }}><b>AI Front Desk</b>Hi, thanks for calling Capital City Plumbing. I’m the automated assistant. How can I help?</p>
                <p className={`${s.bubble} ${s.bubbleMe}`} style={{ margin: 0 }}>My water heater is leaking. Can someone come tomorrow?</p>
                <p className={s.bubble} style={{ margin: 0 }}><b>AI Front Desk</b>I can book you for 8:30 AM tomorrow. Can I get your name and address?</p>
                <div className={s.booked}><Icon name="calendar" size={20} className={s.tick} /><span><strong>Booked:</strong> 8:30 AM · Leak call-out. Summary texted to the owner.</span></div>
              </div>
            </div>
            <p className={s.note}>Illustrative example of how a call can go. Not a real customer.</p>
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <section className={`${s.section} ${s.wrap}`} aria-labelledby="afd-problem">
        <div className={s.head}>
          <span className={s.eyebrow}><i /> The problem</span>
          <h2 id="afd-problem">Every missed call is a customer who called someone else.</h2>
          <p>Most people don’t leave a voicemail. They hang up and try the next business on the list. If you’re on a job site, with a patient or closed for the night, that call is gone.</p>
        </div>
        <div className={s.grid3}>
          <div className={`${s.card} ${s.stat}`}>
            <span className={s.iconBox}><Icon name="phoneMissed" /></span>
            <p className={s.big}>62%<sup><a href="#afd-sources" aria-label="Source 1">1</a></sup></p>
            <p>of calls to the small businesses in one 30-day study went unanswered: 37.8% to voicemail and 24.3% with no response at all.</p>
          </div>
          <div className={`${s.card} ${s.stat}`}>
            <span className={s.iconBox}><Icon name="message" /></span>
            <p className={s.big}>~85%<sup><a href="#afd-sources" aria-label="Source 2">2</a></sup></p>
            <p>of callers hang up instead of leaving a voicemail. Only 15% left one across 18 million missed calls analysed (Jul–Sep 2026).</p>
          </div>
          <div className={`${s.card} ${s.stat} ${s.statCta}`}>
            <span className={s.iconBox}><Icon name="clock" /></span>
            <h3>What’s your number?</h3>
            <p>Your own call volume and job value matter more than any industry stat. Plug them into the calculator below.</p>
            <a href="#calculator" className={s.link}>Estimate my missed-call cost <Icon name="arrow" size={16} /></a>
          </div>
        </div>
      </section>

      {/* HOW */}
      <section id="how" className={`${s.section} ${s.band}`} aria-labelledby="afd-how">
        <div className={s.wrap}>
          <div className={s.head}>
            <span className={s.eyebrow}><i /> How it works</span>
            <h2 id="afd-how">Live in three simple steps</h2>
            <p>You don’t need to be technical. We handle the setup.</p>
          </div>
          <ol className={s.grid3} style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {steps.map((st, i) => (
              <li key={st.title} className={`${s.card} ${s.step}`}>
                <span className={s.stepN}>{i + 1}</span>
                <h3>{st.title}</h3>
                <p>{st.body}</p>
              </li>
            ))}
          </ol>
          <p className={s.fine}>Most businesses go live within about two weeks of the kickoff call, depending on how quickly we can connect your calendar and phone number.</p>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className={`${s.section} ${s.wrap}`} aria-labelledby="afd-features">
        <div className={s.head}>
          <span className={s.eyebrow}><i /> What you get</span>
          <h2 id="afd-features">A front desk that never goes home</h2>
        </div>
        <div className={s.grid3}>
          {features.map((f) => (
            <div key={f.title} className={`${s.card} ${s.feat}`}>
              <span className={s.iconBox}><Icon name={f.icon} /></span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
        <div className={`${s.grid3} ${s.segRow}`}>
          {segments.map((g) => (
            <div key={g.title} className={s.seg}>
              <Icon name={g.icon} size={28} className={s.segIcon} />
              <h3>{g.title}</h3>
              <p>{g.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CALCULATOR */}
      <section id="calculator" className={`${s.section} ${s.wrap}`} aria-labelledby="afd-calc">
        <div className={s.head}>
          <span className={s.eyebrow}><i /> Calculator</span>
          <h2 id="afd-calc">What are missed calls costing you?</h2>
          <p>Move the sliders to match your business. It takes 20 seconds.</p>
        </div>
        <Calculator />
      </section>

      {/* PRICING */}
      <section id="pricing" className={`${s.section} ${s.band}`} aria-labelledby="afd-pricing">
        <div className={s.wrap}>
          <div className={s.head}>
            <span className={s.eyebrow}><i /> Pricing</span>
            <h2 id="afd-pricing">Simple pricing in Canadian dollars</h2>
            <p>A one-time setup fee, then a flat monthly fee. No payment is taken on this page.</p>
          </div>
          <div className={s.priceGrid}>
            <div className={`${s.card} ${s.plan}`}>
              <h3>{PLANS.starter.name}</h3>
              <p className="sub" style={{ margin: "6px 0 0", color: "rgba(246,248,252,.65)" }}>For single-location businesses getting started.</p>
              <p className={s.price}>{money(PLANS.starter.monthly)}<small> /month</small></p>
              <p className={s.setup}>+ {money(PLANS.starter.setup)} one-time setup</p>
              <ul className={s.list}>
                {starterFeatures.map((f) => <li key={f}><Icon name="check" size={20} className={s.tick} /> <span>{f}</span></li>)}
              </ul>
              <a href="#demo" className={s.btnGhost}>Book a free demo</a>
            </div>
            <div className={`${s.card} ${s.plan} ${s.planPro}`}>
              <span className={s.badge}>Most complete</span>
              <h3>{PLANS.pro.name}</h3>
              <p className="sub" style={{ margin: "6px 0 0", color: "rgba(246,248,252,.65)" }}>For busier businesses that want to track and grow.</p>
              <p className={s.price}>{money(PLANS.pro.monthly)}<small> /month</small></p>
              <p className={s.setup}>+ {money(PLANS.pro.setup)} one-time setup</p>
              <p className={s.plusHead}>Everything in Starter, plus:</p>
              <ul className={s.list} style={{ marginTop: 12 }}>
                {proExtras.map((x) => <li key={x.text}><Icon name={x.icon} size={20} className={s.tick} /> <span>{x.text}</span></li>)}
              </ul>
              <a href="#demo" className={s.btn}>Book a free demo</a>
            </div>
          </div>
          <p className={s.fine}>Prices in CAD, plus applicable taxes. Exact call-minute allowances, supported calendar/CRM tools and terms are confirmed in your written proposal. Not sure which fits? We’ll recommend one on your demo.</p>
        </div>
      </section>

      {/* RESULTS PLACEHOLDER */}
      <section id="results" className={`${s.section} ${s.narrow}`}>
        <div className={`${s.card} ${s.placeholder}`}>
          <h2>Results from our first clients (coming soon)</h2>
          <p>We’re onboarding our first Ottawa businesses now. We’ll share real numbers here, such as calls answered and appointments booked, only once they’ve been measured and the client has agreed. No made-up testimonials, ever.</p>
          <a href="#demo" className={s.link}>Interested in being one of our first clients? Book a demo <Icon name="arrow" size={16} /></a>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className={`${s.section} ${s.band}`} aria-labelledby="afd-faq">
        <div className={s.narrow}>
          <div className={s.head}>
            <span className={s.eyebrow}><i /> FAQ</span>
            <h2 id="afd-faq">Questions we’d ask, too</h2>
          </div>
          <div className={s.faq}>
            {faqs.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}</summary>
                <div className={s.ans}>{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section className={`${s.section} ${s.narrow}`} style={{ paddingBottom: 24 }}>
        <div className={`${s.card} ${s.about}`}>
          <Image src="/founder.webp" alt="Basit Abbasi, founder of Marketech Digital" width={140} height={140} loading="eager" />
          <div>
            <span className={s.eyebrow}><i /> Who’s behind it</span>
            <h2>Ottawa-based and founder-led</h2>
            <p>Marketech Digital is run by Basit Abbasi, a software engineer based in Ottawa. We help local businesses get more calls, bookings and customers with practical websites, automation and AI systems. When you call us, you get a person who knows your setup.</p>
          </div>
        </div>
      </section>

      <section id="afd-sources" className={`${s.narrow} ${s.sources}`} style={{ padding: "24px 0 8px" }}>
        <h2>Sources</h2>
        <ol>
          <li>411 Locals, “Small Business Owners Don’t Answer 62% Of Phone Calls” (Jan 2016): 85 businesses across 58 industries monitored for 30 days; 37.8% answered, 37.8% to voicemail, 24.3% no response. Study by a local-SEO vendor, and a decade old, so treat it as a rough guide. <a href={SRC_411} target="_blank" rel="noopener noreferrer">Link</a></li>
          <li>Quo, “Why only 15% of callers leave a voicemail” (Nov 2, 2026): analysis of 18M+ missed calls in Quo, Jul–Sep 2026; 15% of callers left a voicemail. Vendor data from one phone platform’s customers. <a href={SRC_QUO} target="_blank" rel="noopener noreferrer">Link</a></li>
        </ol>
      </section>

      {/* DEMO */}
      <section id="demo" className={s.demo} aria-labelledby="afd-demo">
        <div className={`${s.wrap} ${s.demoGrid}`}>
          <div>
            <span className={s.eyebrow}><i /> Free demo</span>
            <h2 id="afd-demo">Hear it answer <span className={s.accent}>your</span> phone.</h2>
            <p className={s.lede}>Book a free demo and we’ll show you an AI receptionist set up for a business like yours. Bring your toughest caller questions.</p>
            <ul className={s.ticks} style={{ flexDirection: "column", gap: 12, marginTop: 24 }}>
              {["A short call, about 20–30 minutes", "See and hear a live example for your type of business", "Get a clear recommendation on Starter vs Pro", "No payment details. No obligation."].map((t) => (
                <li key={t}><Icon name="check" size={18} className={s.tick} /> {t}</li>
              ))}
            </ul>
            <p className={s.fine} style={{ textAlign: "left", marginLeft: 0 }}>
              <Icon name="shield" size={16} className={s.segIcon} style={{ verticalAlign: "-3px" }} /> We only use your details to arrange your demo. Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
          </div>
          <DemoForm />
        </div>
      </section>
    </main>
  );
}

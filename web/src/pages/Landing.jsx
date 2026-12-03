import React from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons.jsx';
import { Logo, VerifiedDot } from '../components/ui.jsx';

const FEATURES = [
  {
    icon: 'quote',
    title: 'Grounded, not generated',
    body: 'Every extracted medicine, allergy and symptom carries a verbatim quote from your note. The server re-checks that quote against the source; anything it cannot find is quarantined for human review instead of being shown as fact.',
  },
  {
    icon: 'shield',
    title: 'Safety rules the model cannot overrule',
    body: 'A deterministic engine checks interactions, allergy conflicts, paediatric and pregnancy risks, red flags and social deadlines — on every case. It can raise the urgency above the AI’s read, never lower it.',
  },
  {
    icon: 'mic',
    title: 'Any shape of input',
    body: 'Type it, dictate it, photograph it. Mixed languages, shorthand, and half-remembered dosages are normal. Relay keeps the original wording, translates nothing silently, and labels every uncertainty.',
  },
];

const STEPS = [
  ['Capture', 'Paste, dictate or photograph the messy note — a discharge letter, a voice memo, a replay of what the pharmacist said.'],
  ['Extract', 'Gemini reads the language and returns a strict schema. No diagnosis, no invented doses, no advice.'],
  ['Verify', 'Each claim is matched back to the source text; unsupported claims move to “needs review” with a reason.'],
  ['Act', 'A deterministic safety pass ranks the risk and proposes actions with an approval step, an audit trail and an expiring handoff link.'],
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="land-nav">
        <div className="wrap land-nav-inner">
          <Link to="/" aria-label="Relay home">
            <Logo />
          </Link>
          <nav className="land-links" aria-label="Page sections">
            <a href="#problem">Problem</a>
            <a href="#safety">Why it’s different</a>
            <a href="#how">How it works</a>
            <a href="#impact">Impact</a>
          </nav>
          <div className="row" style={{ marginLeft: 'auto' }}>
            <Link to="/login" className="btn btn-quiet">Sign in</Link>
            <Link to="/signup" className="btn btn-primary">Start free</Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <span className="hero-badge">
              <b>Gemini</b> grounded intake · deterministic safety
            </span>
            <h1>
              Messy life in.<br />
              <em>Verified action</em> out.
            </h1>
            <p className="hero-sub">
              Relay is the bridge between human intent and the care system. It turns a garbled voice note, a phone
              photo of discharge papers or a stack of half-remembered history into a structured, source-verified
              handoff — and a plan that knows when to say “call an ambulance”.
            </p>
            <div className="hero-cta">
              <Link to="/login?demo=1" className="btn btn-primary btn-lg">
                Open the live demo <Icon name="arrowRight" size={17} />
              </Link>
              <a href="#safety" className="btn btn-ghost btn-lg">See the safety layer</a>
            </div>
            <div className="hero-note">
              <span><Icon name="check" size={14} /> No API key needed to try it</span>
              <span><Icon name="lock" size={14} /> Your note stays in your account</span>
              <span><Icon name="clock" size={14} /> 2-minute evaluation</span>
            </div>
          </div>

          <div>
            <div className="convert" role="img" aria-label="Example: a messy note converted into verified fields">
              <div className="convert-head">
                <span className="row"><Icon name="camera" size={14} /> discharge-letter.jpg · 41 words</span>
                <span className="chip chip-verified">87% grounded</span>
              </div>
              <div className="convert-body">
                <div className="messy">
                  “Mum is 78, on <span className="hl-warf">warfarin 5mg</span>. Knee pain so she’s been taking
                  ibuprofen 400mg three times a day. Allergy: penicillin. This morning
                  <span className="hl-chest"> tight chest, clammy, short of breath</span> walking to the bathroom.”
                </div>
                <div className="convert-arrow">Extraction · grounded</div>
                <div className="convert-row">
                  <VerifiedDot verified />
                  <div>
                    <strong>Warfarin 5 mg · nightly</strong>
                    <small>Quote found in source, character 48–63</small>
                  </div>
                </div>
                <div className="convert-row">
                  <VerifiedDot verified />
                  <div>
                    <strong>Ibuprofen 400 mg · three times daily</strong>
                    <small>Interaction rule INTERACTION-ANTICOAG-NSAID fired</small>
                  </div>
                </div>
                <div className="convert-row" style={{ borderColor: '#e8d2ab' }}>
                  <VerifiedDot verified={false} />
                  <div>
                    <strong>Dose of bisoprolol</strong>
                    <small style={{ color: 'var(--amber)' }}>No quote in source — quarantined, not shown as fact</small>
                  </div>
                </div>
                <div className="convert-alert">
                  <Icon name="alert" size={16} />
                  <span>
                    <strong>Safety engine overrode the model.</strong> AI read: routine. Final: emergency —
                    chest pain with sweating, on an anticoagulant.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="trust-strip">
        <div className="wrap trust-inner">
          <span className="meta">Built for the handoff, not the demo</span>
          <div className="trust-items">
            <span><Icon name="shield" size={15} /> Peer-checked session auth</span>
            <span><Icon name="eye" size={15} /> Read-only, expiring links</span>
            <span><Icon name="quote" size={15} /> Every claim traceable</span>
            <span><Icon name="lock" size={15} /> Prompt-injection resistant</span>
          </div>
        </div>
      </div>

      <section className="land-section" id="problem">
        <div className="wrap pain-grid">
          <div>
            <p className="eyebrow">The problem</p>
            <h2 className="serif" style={{ fontSize: 'clamp(30px, 3.4vw, 42px)', marginBottom: 26 }}>
              The most important information in healthcare arrives as a mess.
            </h2>
            <div className="pain-list">
              <div className="pain-item">
                <span className="num">01</span>
                <div>
                  <h3>The story is retold, and it degrades</h3>
                  <p>
                    A caregiver repeats a week of observations in four minutes, to three different people. Doses blur.
                    Dates collapse. The one detail that mattered — the new NSAID, the missed inhaler — disappears.
                  </p>
                </div>
              </div>
              <div className="pain-item">
                <span className="num">02</span>
                <div>
                  <h3>Systems demand structure that nobody has</h3>
                  <p>
                    Intake forms, portals and triage lines want fields. Real life comes as a voice note in two
                    languages, a photo of a discharge letter, and a child asleep on your arm.
                  </p>
                </div>
              </div>
              <div className="pain-item">
                <span className="num">03</span>
                <div>
                  <h3>AI summaries feel confident and can be wrong</h3>
                  <p>
                    A fluent summary with one hallucinated medicine is worse than no summary. Clinical trust needs
                    provenance, not prose — and a check that survives a bad model day.
                  </p>
                </div>
              </div>
            </div>
          </div>
          <figure className="quote-card">
            <Icon name="quote" size={26} />
            <blockquote>
              “She told me to keep the Tuesday appointment. Nobody asked whether the ibuprofen was safe with the
              warfarin.”
            </blockquote>
            <figcaption>— the gap Relay is built for: a correct plan attached to an incomplete picture.</figcaption>
            <div className="quote-stats">
              <div><strong>1 in 9</strong><span>handoffs omit a medicine</span></div>
              <div><strong>4 min</strong><span>average retelling window</span></div>
              <div><strong>0</strong><span>citations in a verbal handoff</span></div>
            </div>
          </figure>
        </div>
      </section>

      <section className="land-section tinted">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">The solution</p>
              <h2>One bridge: capture → structure → verify → act.</h2>
              <p className="section-body">
                Relay is not a chatbot and not a symptom checker. It is a verification and routing layer that sits
                between a person’s description and the system that has to act on it.
              </p>
            </div>
            <Link to="/signup" className="btn btn-ghost">Create an account</Link>
          </div>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <article className="feature" key={f.title}>
                <div className="feature-icon"><Icon name={f.icon} size={19} /></div>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="land-section dark" id="safety">
        <div className="wrap wow-grid">
          <div>
            <p className="eyebrow">The differentiating idea</p>
            <h2 className="serif" style={{ fontSize: 'clamp(30px, 3.6vw, 44px)', marginBottom: 18 }}>
              The model reads.<br />The rules decide.
            </h2>
            <p className="section-body" style={{ maxWidth: 470 }}>
              Language models are excellent at messy human text and unreliable at knowing what is dangerous.
              So Relay separates the two. Gemini extracts and routes. A deterministic, auditable rule set checks
              interactions, allergies, ages, pregnancy, red flags and deadlines — and holds a veto over urgency.
            </p>
            <p className="section-body" style={{ marginTop: 14 }}>
              That is why every case can answer the only question a clinician actually asks:
              <strong style={{ color: 'var(--paper)' }}> “why did you say this was urgent?”</strong>
            </p>
            <div className="row" style={{ marginTop: 24, gap: 10, flexWrap: 'wrap' }}>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.16)', color: '#d6e6e1' }}>
                <Icon name="shield" size={13} /> 33 deterministic rules
              </span>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.16)', color: '#d6e6e1' }}>
                <Icon name="quote" size={13} /> Quote-level provenance
              </span>
            </div>
          </div>

          <div className="override-card">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="meta" style={{ color: '#9fb8b2' }}>Case · Margaret H.</span>
              <span className="override-badge">Overridden</span>
            </div>
            <div className="override-row">
              <span className="label">Model intent</span>
              <span className="value">routine → book appointment</span>
            </div>
            <div className="override-row">
              <span className="label">Rule: anticoagulant + NSAID</span>
              <span className="value" style={{ color: '#ffb4aa' }}>critical</span>
            </div>
            <div className="override-row">
              <span className="label">Rule: chest pain + sweating</span>
              <span className="value" style={{ color: '#ffb4aa' }}>critical</span>
            </div>
            <div className="override-row">
              <span className="label">Final risk</span>
              <span className="risk risk-emergency" style={{ height: 24 }}>Emergency</span>
            </div>
            <div className="override-rule">
              INTERACTION-ANTICOAG-NSAID · REDFLAG-CARDIAC<br />
              evidence: “tight chest, clammy, short of breath”
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <span className="btn btn-emergency btn-sm" style={{ pointerEvents: 'none' }}>
                <Icon name="phone" size={14} /> Call emergency services
              </span>
              <span className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.08)', color: '#e6f0ec', borderColor: 'rgba(255,255,255,0.18)', pointerEvents: 'none' }}>
                Create handoff
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="land-section tinted" id="how">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">How it works</p>
              <h2>Four steps, all of them visible.</h2>
              <p className="section-body">
                No black box in the middle. Each stage has a named artefact: the sanitised note, the schema-validated
                draft, the grounding report, the risk decision, the action.
              </p>
            </div>
          </div>
          <div className="steps">
            {STEPS.map(([title, body], index) => (
              <div className="step" key={title}>
                <div className="step-num">0{index + 1}</div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="land-section" id="impact">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="eyebrow">Measurable by design</p>
              <h2>What “better” means here.</h2>
              <p className="section-body">
                Relay is a prototype, so these are properties of the system you can verify in the product — not
                invented outcome statistics.
              </p>
            </div>
            <Link to="/login?demo=1" className="btn btn-ghost">Check them live</Link>
          </div>
          <div className="impact-grid">
            <div className="impact">
              <strong>100%</strong>
              <span>of displayed clinical claims carry a source quote, or are visibly quarantined for review.</span>
            </div>
            <div className="impact">
              <strong>&lt;1s</strong>
              <span>for the offline extraction and safety pass when no model key is configured.</span>
            </div>
            <div className="impact">
              <strong>72h</strong>
              <span>default lifetime of a read-only handoff link, revocable at any moment.</span>
            </div>
            <div className="impact">
              <strong>2 layers</strong>
              <span>of prompt-injection defence: instruction neutralisation, then an output contract.</span>
            </div>
          </div>

          <div className="cta-band" style={{ marginTop: 54 }}>
            <div>
              <h2>Bring a messy note.</h2>
              <p>See the handoff, the override and the audit trail in under two minutes.</p>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <Link to="/login?demo=1" className="btn btn-primary btn-lg">
                Try the demo account <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/signup" className="btn btn-ghost btn-lg">Create my own</Link>
            </div>
          </div>
        </div>
      </section>

      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <div>
            <Logo />
            <p style={{ marginTop: 10 }}>
              A hackathon prototype for the messy middle of care. Relay organises what you provide, flags known
              risks and prepares actions for your approval. It is not a diagnosis, a prescription, or a substitute
              for a clinician. In an emergency, call your local emergency number.
            </p>
          </div>
          <div className="footer-links">
            <Link to="/login">Sign in</Link>
            <Link to="/signup">Create account</Link>
            <a href="#problem">Problem</a>
            <a href="#safety">Safety</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

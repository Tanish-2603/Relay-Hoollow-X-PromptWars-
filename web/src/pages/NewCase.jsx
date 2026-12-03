import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Icon } from '../components/Icons.jsx';
import { Field, Spinner, useToast } from '../components/ui.jsx';
import { SAMPLES, getSample } from '../lib/samples.js';

const STAGES = [
  ['Sanitising the note', 'Embedded instructions removed, text length checked.'],
  ['Extracting claims', 'Model or offline extractor returns the strict schema.'],
  ['Grounding each claim', 'Every quote re-checked against your source text.'],
  ['Running safety rules', 'Interactions, allergies, red flags, social deadlines.'],
  ['Preparing actions', 'Approval steps, handoff packet, audit entry.'],
];

export default function NewCase() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { push } = useToast();

  const [channel, setChannel] = useState('text');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const textareaRef = useRef(null);

  /** One place that knows how a sample fills the form. */
  const applySample = (sample) => {
    setText(sample.text);
    setTitle(sample.title);
    setChannel(sample.channel === 'photo' ? 'text' : sample.channel);
  };

  useEffect(() => {
    const sample = getSample(params.get('sample'));
    if (sample) applySample(sample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (!busy) return undefined;
    setStage(0);
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 900);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(
    () => () => {
      recognitionRef.current?.stop?.();
    },
    [],
  );

  const toggleMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError('This browser does not expose speech recognition. Chrome or Edge can dictate; typing works everywhere.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const recognition = new SR();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = user?.locale === 'Arabic' ? 'ar-SA' : user?.locale === 'Urdu' ? 'ur-PK' : 'en-GB';
      // Everything already in the box when dictation starts is kept as the base;
      // the live transcript is rebuilt from the engine's full result set on each
      // event, which avoids appending the same final phrase twice.
      const base = text.trim();
      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += `${event.results[i][0].transcript.trim()} `;
        }
        setText(`${base}${base ? ' ' : ''}${transcript}`.trim());
      };
      recognition.onerror = (event) => {
        setVoiceError(
          event.error === 'not-allowed'
            ? 'Microphone permission was denied. Allow it in the browser, or type the note.'
            : `Dictation stopped (${event.error}). You can keep typing.`,
        );
        setListening(false);
      };
      recognition.onend = () => setListening(false);
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
      setVoiceError('');
      setChannel('voice');
    } catch {
      setVoiceError('Could not start dictation. Typing is always available.');
    }
  };

  const onFile = async (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Use a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > 3.6 * 1024 * 1024) {
      setError('That image is over 3.5 MB. Take a tighter photo or crop it.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setImage({ mimeType: file.type, data: dataUrl.split(',')[1], preview: dataUrl, name: file.name });
      setChannel('photo');
    };
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (text.trim().length < 20) {
      setError('Add at least a sentence or two — 20 characters minimum.');
      textareaRef.current?.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const payload = {
        text: text.trim(),
        title: title.trim() || undefined,
        channel,
        locale: user?.locale || 'English',
      };
      if (image) payload.image = { mimeType: image.mimeType, data: image.data };
      const data = await api('/api/cases', { method: 'POST', body: payload });
      push('Case analysed and grounded. Opening the handoff.', 'success');
      navigate(`/app/cases/${data.case.id}`, { state: { flash: true } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="page fade-in">
      <div className="page-head">
        <div>
          <p className="eyebrow">New intake</p>
          <h1 className="page-title">Bring the mess.</h1>
          <p className="page-sub">
            Paste the discharge note, dictate what the pharmacist said, or upload the letter. Nothing is rejected
            for being informal — only for being empty.
          </p>
        </div>
      </div>

      <div className="studio">
        <form onSubmit={submit} className="card" aria-busy={busy}>
          <div className="capture-tabs" role="group" aria-label="Input channel">
            {[
              ['text', 'Type or paste', 'file'],
              ['voice', 'Dictate', 'mic'],
              ['photo', 'Photo', 'camera'],
            ].map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={channel === value}
                className={`capture-tab ${channel === value ? 'active' : ''}`}
                onClick={() => setChannel(value)}
              >
                <Icon name={icon} size={15} /> {label}
              </button>
            ))}
          </div>

          <div style={{ marginTop: 18 }} className="stack">
            <Field label="Case label (optional)" htmlFor="case-title" hint="If you leave it blank, Relay names the case from its contents.">
              <input
                id="case-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={90}
                placeholder="e.g. Mum’s discharge papers"
              />
            </Field>

            {channel === 'photo' ? (
              <div>
                <span className="field-label">Photo of the document</span>
                <label className="upload-zone" style={{ marginTop: 7 }}>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => onFile(e.target.files?.[0])}
                  />
                  <Icon name="camera" size={22} />
                  <p>{image ? image.name : 'Choose a photo of the letter, repeat prescription or red book'}</p>
                  <span className="tiny dim">JPEG, PNG or WebP · up to 3.5 MB. Images are sent to the model, never written to disk.</span>
                </label>
                {image ? (
                  <div>
                    <img className="preview-img" src={image.preview} alt="Attached document preview" />
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => setImage(null)}>
                      <Icon name="x" size={14} /> Remove photo
                    </button>
                  </div>
                ) : null}
                <div className="notice notice-warn" style={{ marginTop: 12 }}>
                  <Icon name="alert" size={16} />
                  <span>
                    Photo reading needs a vision-capable model. If no model key is configured, Relay still records
                    the attachment and asks you to add the text — it will never invent contents from an image.
                  </span>
                </div>
              </div>
            ) : null}

            <Field
              label={channel === 'voice' ? 'Transcript (edit freely)' : 'The note, exactly as you have it'}
              htmlFor="case-text"
              hint="Mixed languages, shorthand and typos are fine. Do not add information that is not in the source."
            >
              <textarea
                id="case-text"
                ref={textareaRef}
                className="textarea capture-textarea"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={20000}
                placeholder={
                  channel === 'voice'
                    ? 'Press the microphone and speak. The transcript appears here so you can correct it before analysis.'
                    : 'Paste or type here. e.g. “Mum is 78, on warfarin 5mg. Knee pain so she’s been taking ibuprofen 400mg three times a day…”'
                }
              />
            </Field>

            <div className="capture-meta">
              <span>{text.length.toLocaleString()} / 20,000 characters</span>
              <span>{text.trim().split(/\s+/).filter(Boolean).length} words</span>
            </div>

            {channel === 'voice' ? (
              <div className="stack-sm">
                <div className="row-wrap">
                  <button type="button" className={`btn ${listening ? 'btn-danger' : 'btn-ghost'}`} onClick={toggleMic}>
                    <Icon name="mic" size={16} /> {listening ? 'Stop dictation' : 'Start dictation'}
                  </button>
                  {listening ? (
                    <span className="mic-live">
                      <span className="mic-dot" /> Listening — speak naturally
                    </span>
                  ) : (
                    <span className="tiny dim">Uses your browser’s speech engine. Nothing is uploaded until you analyse.</span>
                  )}
                </div>
                {voiceError ? (
                  <div className="notice notice-warn">
                    <Icon name="alert" size={15} /> <span>{voiceError}</span>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <span className="field-label">Or load a realistic sample</span>
              <div className="sample-row" style={{ marginTop: 7 }}>
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    className="sample-btn"
                    onClick={() => {
                      applySample(sample);
                      setError('');
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <div className="notice notice-danger" role="alert">
                <Icon name="alert" size={16} /> <span>{error}</span>
              </div>
            ) : null}

            {busy ? (
              <div className="analyzing" role="status" aria-live="polite">
                <div className="row-between">
                  <strong style={{ fontSize: 13.5 }}>Analysing with care…</strong>
                  <span className="tiny dim">{stage + 1} of {STAGES.length}</span>
                </div>
                <div className="analyzing-track">
                  <div className="analyzing-fill" style={{ width: `${((stage + 1) / STAGES.length) * 100}%` }} />
                </div>
                <div className="analyzing-stages">
                  {STAGES.map(([label], i) => (
                    <div key={label} className={`analyzing-stage ${i < stage ? 'done' : i === stage ? 'active' : ''}`}>
                      {i < stage ? <Icon name="check" size={14} /> : i === stage ? <Spinner size={12} /> : <span style={{ width: 14 }} />}
                      {label}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
                <Icon name="spark" size={17} /> Analyse and verify
              </button>
            )}
            <p className="tiny dim">
              Relay organises what you provide and flags known risks. It does not diagnose or prescribe. If this is
              an emergency, stop and call your local emergency number.
            </p>
          </div>
        </form>

        <aside className="stack">
          <section className="card">
            <div className="card-header">
              <div>
                <h2>What happens to your note</h2>
                <p>Five stages, each inspectable afterwards.</p>
              </div>
            </div>
            <div className="pipeline-steps">
              {STAGES.map(([label, body], i) => (
                <div className="pipeline-step" key={label}>
                  <span className="num">{i + 1}</span>
                  <div>
                    <h4>{label}</h4>
                    <p>{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-header"><div><h2>Guardrails</h2><p>On every case, without exception.</p></div></div>
            <div className="stack-sm">
              <div className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
                <Icon name="shield" size={16} style={{ color: 'var(--teal)', marginTop: 2 }} />
                <span className="tiny">Deterministic rules can escalate the urgency. They never lower it.</span>
              </div>
              <div className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
                <Icon name="quote" size={16} style={{ color: 'var(--teal)', marginTop: 2 }} />
                <span className="tiny">An extracted item without a matching quote is quarantined, not trusted.</span>
              </div>
              <div className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
                <Icon name="lock" size={16} style={{ color: 'var(--teal)', marginTop: 2 }} />
                <span className="tiny">Embedded instructions in the note are neutralised before extraction.</span>
              </div>
              <div className="row" style={{ gap: 9, alignItems: 'flex-start' }}>
                <Icon name="user" size={16} style={{ color: 'var(--teal)', marginTop: 2 }} />
                <span className="tiny">Nothing is sent to another person without your explicit approval.</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

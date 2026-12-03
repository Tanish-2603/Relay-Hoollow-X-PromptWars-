/**
 * The handoff packet: the artefact a clinician actually reads.
 * Plain text so it prints, pastes into any EHR note field and survives email.
 */
export function buildPacket(item, { includeRaw = false } = {}) {
  const line = '─'.repeat(64);
  const out = [];
  const created = new Date(item.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const risk = item.riskLevel.toUpperCase();

  out.push('RELAY — VERIFIED INTAKE HANDOFF');
  out.push(line);
  out.push(`Case:      ${item.title}`);
  out.push(`Created:   ${created}`);
  out.push(`Risk:      ${risk}${item.escalated ? ' (escalated by safety engine)' : ''}`);
  out.push(`Engine:    ${item.engine === 'llm' ? item.model : 'Relay offline extractor'} · ${item.latencyMs ?? 0} ms`);
  out.push(`Verified:  ${Math.round((item.confidence ?? 0) * 100)}% of extracted claims matched the source`);
  out.push('');
  out.push('WHY THIS RISK LEVEL');
  out.push(item.decisionReason || 'No rule fired.');
  out.push('');
  out.push('SUMMARY');
  out.push(item.summary || 'No summary.');
  out.push('');

  const byGroup = (kind) => item.extractions.filter((e) => e.kind === kind);
  const block = (title, kind) => {
    const rows = byGroup(kind);
    if (!rows.length) return;
    out.push(title.toUpperCase());
    for (const row of rows) {
      out.push(`  • ${row.value}${row.verified ? '' : '   [UNVERIFIED — needs human check]'}`);
    }
    out.push('');
  };
  block('Patient', 'patient');
  block('Do not take', 'guard');
  block('Allergies', 'allergy');
  block('Medications', 'medication');
  block('Conditions', 'condition');
  block('Symptoms', 'symptom');
  block('Vitals & care gaps', 'vital');
  block('Social needs', 'social');
  block('Other captured detail', 'gap');
  block('Other', 'document');

  if (item.findings.length) {
    out.push('SAFETY FINDINGS');
    for (const f of item.findings) {
      out.push(`  [${f.severity.toUpperCase()}] ${f.title}`);
      out.push(`      ${f.detail}`);
      out.push(`      Action: ${f.recommendedAction}`);
      if (f.evidence) out.push(`      Source: "${f.evidence}"`);
      out.push('');
    }
  }

  if (item.actions?.length) {
    out.push('PLANNED ACTIONS');
    for (const a of item.actions) {
      out.push(`  [${a.status}] ${a.title} (autonomy ${a.autonomy})`);
    }
    out.push('');
  }

  if (includeRaw) {
    out.push('SOURCE NOTE (as supplied — may contain transcription errors)');
    out.push(line);
    out.push(item.rawInput);
    out.push('');
  }

  out.push(line);
  out.push('Relay organises what was provided and flags known risks. It is not a');
  out.push('diagnosis and does not replace clinical judgement. Verify every entry.');
  return out.join('\n');
}

export function buildQuestions(item) {
  const questions = [];
  const meds = item.extractions.filter((e) => e.kind === 'medication').map((e) => e.value);
  if (meds.length >= 2) questions.push('Are any of these medicines interacting, and should any stop today?');
  const allergies = item.extractions.filter((e) => e.kind === 'allergy');
  if (allergies.length) questions.push(`Is the current prescription safe with the recorded ${allergies[0].value}?`);
  const critical = item.findings.find((f) => f.severity === 'critical');
  if (critical) questions.push(`You flagged "${critical.title}" — what should we do in the next hour?`);
  questions.push('What should we watch for at home, and when should we call back?');
  return questions.slice(0, 5);
}

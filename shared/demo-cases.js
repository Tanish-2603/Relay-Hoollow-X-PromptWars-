/**
 * Shared fictional demo dataset. Pure data — safe to import from the Node server
 * and from the Cloudflare Worker.
 */
export const DEMO_CASES = [
  {
    "title": "Discharge papers — Mum (78)",
    "channel": "photo",
    "language": "en",
    "risk": "emergency",
    "escalated": true,
    "intent": "medication_safety",
    "confidence": 0.82,
    "summary": "78-year-old with atrial fibrillation discharged yesterday on warfarin, also taking ibuprofen for knee pain. Warfarin + ibuprofen markedly raises bleeding risk, and she had an episode of chest tightness with sweating this morning.",
    "reason": "Safety engine escalated a \"routine\" AI read: anticoagulant + NSAID interaction and a cardio-pulmonary red flag are present in the source.",
    "raw": "Discharge summary — St. Aidan's, 2 Dec\nPatient: Margaret H., 78 F. AFib, hypertension, mild CKD (eGFR 52).\nNew med: warfarin 5mg nightly, INR target 2-3, clinic Tue.\nContinue: bisoprolol 5mg, amlodipine 10mg.\nFor knee pain she has been taking ibuprofen 400mg three times a day (started herself, not prescribed).\nAllergy: penicillin (rash).\nThis morning: tight chest, clammy, short of breath walking to the bathroom, settled after 10 min sitting.\nDaughter: \"do we just keep the Tuesday appointment?\"",
    "extractions": [
      [
        "patient",
        "Patient",
        "Margaret H., 78-year-old female",
        0.98,
        "Patient: Margaret H., 78 F."
      ],
      [
        "condition",
        "Conditions",
        "Atrial fibrillation (AFib), hypertension, mild CKD (eGFR 52)",
        0.94,
        "AFib, hypertension, mild CKD (eGFR 52)"
      ],
      [
        "medication",
        "Medication",
        "Warfarin 5 mg nightly",
        0.97,
        "warfarin 5mg nightly"
      ],
      [
        "medication",
        "Medication",
        "Ibuprofen 400 mg three times daily (self-initiated)",
        0.93,
        "ibuprofen 400mg three times a day"
      ],
      [
        "medication",
        "Medication",
        "Bisoprolol 5 mg",
        0.9,
        "bisoprolol 5mg"
      ],
      [
        "medication",
        "Medication",
        "Amlodipine 10 mg",
        0.9,
        "amlodipine 10mg"
      ],
      [
        "allergy",
        "Allergy",
        "Penicillin — rash",
        0.96,
        "penicillin (rash)"
      ],
      [
        "symptom",
        "Symptom",
        "Chest tightness with sweating and breathlessness this morning",
        0.89,
        "tight chest, clammy, short of breath"
      ],
      [
        "plan",
        "Plan",
        "INR check Tuesday at anticoagulation clinic",
        0.88,
        "INR target 2-3, clinic Tue"
      ]
    ],
    "findings": [
      [
        "critical",
        "INTERACTION-ANTICOAG-NSAID",
        "Warfarin + ibuprofen: major bleeding risk",
        "Ibuprofen inhibits platelets and irritates the stomach lining. With warfarin (INR 2–3) this combination raises the risk of gastrointestinal and intracranial bleeding several-fold. This is a well-documented major interaction.",
        "Stop ibuprofen now and speak to the prescriber or pharmacist today about a safer pain option.",
        "ibuprofen 400mg three times a day"
      ],
      [
        "critical",
        "REDFLAG-CARDIAC",
        "Chest tightness + sweating + breathlessness needs emergency assessment",
        "Exertional chest tightness with clamminess and breathlessness can be an acute coronary syndrome. It settled, but a resolved episode is still an emergency until assessed.",
        "Call emergency services now (999/911/112). Do not drive. If symptoms return, say \"chest pain\".",
        "tight chest, clammy, short of breath walking to the bathroom"
      ],
      [
        "high",
        "RENAL-NSAID",
        "NSAID with reduced kidney function",
        "eGFR 52 (mild CKD) plus an NSAID risks acute kidney injury, especially alongside blood pressure medication.",
        "Avoid NSAIDs; paracetamol at the lowest effective dose is usually preferred after clinician review.",
        "mild CKD (eGFR 52)"
      ]
    ],
    "actions": [
      [
        "emergency_call",
        "Call emergency services now",
        "Chest pain that has settled still needs same-day emergency assessment. This opens your phone dialler — Relay never places calls for you.",
        3
      ],
      [
        "handoff",
        "Send the verified handoff to the ER",
        "Packages the medication list, interaction warning and timeline into a one-page handoff with a link the triage nurse can open.",
        2
      ],
      [
        "hold_medication",
        "Flag ibuprofen as \"do not take\"",
        "Adds a stop note to the medication list and the printable packet so nobody restarts it at home.",
        2
      ]
    ]
  },
  {
    "title": "Amoxicillin rash — Layla (4)",
    "channel": "voice",
    "language": "en",
    "risk": "urgent",
    "escalated": true,
    "intent": "urgent",
    "confidence": 0.79,
    "summary": "4-year-old with a documented amoxicillin allergy was given amoxicillin by a locum, and has now had aspirin for a fever. Both are allergy/age safety issues that need a same-day clinician review.",
    "reason": "Two deterministic rules fired (documented allergy conflict, aspirin under 16). AI classified the note as urgent; the rules confirmed it.",
    "raw": "voice note, 41 seconds, translated from Urdu\n\"Layla is four, she had the rash with amoxicillin last year, the doctor wrote it in the red book. Yesterday the walk-in gave her amoxicillin syrup again because of her ear. Today she is hot, 38.8, and I gave her half an aspirin because we ran out of Calpol. She is drinking but sleepy. Her cheeks are red and there are little bumps on her chest.\"",
    "extractions": [
      [
        "patient",
        "Patient",
        "Layla, 4-year-old female",
        0.97,
        "Layla is four"
      ],
      [
        "allergy",
        "Allergy",
        "Amoxicillin — rash (documented in red book)",
        0.95,
        "rash with amoxicillin last year"
      ],
      [
        "medication",
        "Medication",
        "Amoxicillin syrup restarted at walk-in clinic",
        0.92,
        "gave her amoxicillin syrup again"
      ],
      [
        "medication",
        "Medication",
        "Aspirin (half a tablet) for fever",
        0.9,
        "gave her half an aspirin"
      ],
      [
        "symptom",
        "Symptom",
        "Fever 38.8 °C, sleepiness, rash on chest, flushed cheeks",
        0.91,
        "hot, 38.8 ... little bumps on her chest"
      ]
    ],
    "findings": [
      [
        "critical",
        "ALLERGY-CONFLICT",
        "Documented amoxicillin allergy vs an active amoxicillin prescription",
        "The note contains a recorded amoxicillin allergy and a current amoxicillin course. Re-exposure can cause a faster, more severe reaction than the first.",
        "Stop the antibiotic and get same-day clinical review. Tell the clinician the exact reaction and date.",
        "rash with amoxicillin last year"
      ],
      [
        "high",
        "PEDS-ASPIRIN",
        "Aspirin under 16 with a viral illness",
        "Aspirin in children with fever is associated with Reye syndrome, a rare but life-threatening liver and brain injury. It should not be used for fever in under-16s.",
        "Stop aspirin. Use weight-based paracetamol or ibuprofen instead, and confirm the dose with a clinician.",
        "gave her half an aspirin"
      ],
      [
        "high",
        "PEDS-FEVER-SLEEPY",
        "Fever with reduced alertness in a young child",
        "Sleepiness alongside fever can indicate sepsis or dehydration and outranks a routine appointment.",
        "Seek same-day paediatric assessment; go to emergency care if hard to wake, breathing fast, or not drinking.",
        "She is drinking but sleepy"
      ]
    ],
    "actions": [
      [
        "emergency_call",
        "Call the paediatric urgent line",
        "Same-day review for fever with reduced alertness and a suspected allergy reaction.",
        3
      ],
      [
        "handoff",
        "Create the clinic handoff",
        "One page: allergy, wrong prescription, stop list, temperature timeline, and questions to ask.",
        2
      ],
      [
        "hold_medication",
        "Flag amoxicillin and aspirin",
        "Both are marked do-not-take in the packet and at the top of the share view.",
        2
      ]
    ]
  },
  {
    "title": "Mum’s dizziness — Arabic voice note",
    "channel": "voice",
    "language": "ar",
    "risk": "review",
    "escalated": false,
    "intent": "routine",
    "confidence": 0.71,
    "summary": "68-year-old with type 2 diabetes on metformin reports two weeks of dizziness on standing, with missed doses and no recent HbA1c. Blood pressure medication timing and hydration are the likely contributors; routine review with a home BP log.",
    "reason": "No red flag or interaction rule fired. Routine follow-up is appropriate.",
    "raw": "رسالة صوتية من أمي (68 سنة)\n\"من أسبوعين وأنا بدوخ لما أقوم، وبحس إن راسي خفيف. بأخد ميتفورمين ٥٠٠ مرتين في اليوم، وضغطي ١٠٠ على ٦٥. نسيت الحبوب كذا مرة هذا الشهر. ما عملت تحليل السكر من ست شهور. بشرب ماء قليل في الشتاء.\"\n(translation: two weeks of dizziness on standing, light-headed; metformin 500 twice daily; BP 100/65; missed doses; no HbA1c for six months; drinks little water.)",
    "extractions": [
      [
        "patient",
        "Patient",
        "68-year-old female",
        0.96,
        "أمي (68 سنة)"
      ],
      [
        "medication",
        "Medication",
        "Metformin 500 mg twice daily",
        0.94,
        "ميتفورمين ٥٠٠ مرتين في اليوم"
      ],
      [
        "symptom",
        "Symptom",
        "Dizziness on standing for two weeks (orthostatic)",
        0.9,
        "بدوخ لما أقوم"
      ],
      [
        "vital",
        "Vital sign",
        "Blood pressure 100/65 mmHg",
        0.92,
        "ضغطي ١٠٠ على ٦٥"
      ],
      [
        "gap",
        "Care gap",
        "No HbA1c in 6 months; missed several metformin doses",
        0.86,
        "ما عملت تحليل السكر من ست شهور"
      ]
    ],
    "findings": [
      [
        "moderate",
        "ORTHOSTATIC",
        "Dizziness on standing with a low-normal blood pressure",
        "Symptoms on standing with 100/65 suggest orthostatic hypotension, which increases fall risk — especially with missed metformin doses and low fluid intake.",
        "Check BP lying and standing for 3 days, drink regularly, and book a routine review within a week.",
        "ضغطي ١٠٠ على ٦٥"
      ],
      [
        "info",
        "CARE-GAP",
        "Overdue diabetes monitoring",
        "No HbA1c in six months and self-reported missed doses makes the current control unknown.",
        "Request an HbA1c and a medication review at the same appointment.",
        "ما عملت تحليل السكر من ست شهور"
      ]
    ],
    "actions": [
      [
        "appointment",
        "Book a routine review with the GP",
        "Send the translated summary and a 3-day BP log request ahead of the appointment.",
        2
      ],
      [
        "handoff",
        "Share with her son",
        "Creates a read-only, expiring link with the translated plan and BP log instructions.",
        2
      ],
      [
        "reminder",
        "Set a medication reminder",
        "Shows a daily schedule you can add to the phone’s own reminder app.",
        1
      ]
    ]
  },
  {
    "title": "Eviction notice + inhaler running out",
    "channel": "text",
    "language": "en",
    "risk": "review",
    "escalated": false,
    "intent": "social_support",
    "confidence": 0.74,
    "summary": "Asthma patient with two days of inhaler left has received a 14-day eviction notice and cannot afford a refill. Steroid inhaler continuity plus housing referral are both needed within 48 hours.",
    "reason": "No clinical red flag. Social determinants flagged as the primary driver.",
    "raw": "Got a section 21 notice yesterday, 14 days to leave. I'm on universal credit, £40 left after rent. My blue inhaler runs out in 2 days and the brown one ran out last week. Two nights I woke up wheezy. I don't have a GP appointment until the 19th. I have a 9 year old.",
    "extractions": [
      [
        "condition",
        "Condition",
        "Asthma — preventer and reliever inhalers",
        0.85,
        "My blue inhaler ... and the brown one"
      ],
      [
        "medication",
        "Medication",
        "Reliever inhaler empty in 2 days; preventer already empty",
        0.92,
        "runs out in 2 days ... brown one ran out last week"
      ],
      [
        "symptom",
        "Symptom",
        "Night waking with wheeze (2 nights)",
        0.88,
        "Two nights I woke up wheezy"
      ],
      [
        "social",
        "Social need",
        "Section 21 eviction notice, 14 days; £40 left after rent",
        0.94,
        "section 21 notice ... £40 left after rent"
      ],
      [
        "social",
        "Household",
        "Single parent of a 9-year-old",
        0.9,
        "I have a 9 year old"
      ]
    ],
    "findings": [
      [
        "high",
        "ASTHMA-CONTINUITY",
        "Asthma inhalers running out with night-time symptoms",
        "Waking at night with wheeze and no preventer inhaler indicates uncontrolled asthma; running out of a reliever is a safety risk.",
        "Request an emergency inhaler supply today via a pharmacy or urgent GP line. Do not wait for the 19th.",
        "Two nights I woke up wheezy"
      ],
      [
        "high",
        "SOCIAL-HOUSING",
        "14-day eviction notice with a child in the household",
        "A section 21 notice creates a legal deadline. Local authority housing teams can advise and, for families, may owe a prevention duty.",
        "Contact the council housing team within 48 hours and keep proof of the notice.",
        "section 21 notice yesterday, 14 days to leave"
      ],
      [
        "moderate",
        "COST-BARRIER",
        "Medication cost barrier identified",
        "The note states £40 remains after rent, which is why the inhalers were not refilled.",
        "Ask about prescription prepayment or a pharmacy hardship scheme when requesting the supply.",
        "£40 left after rent"
      ]
    ],
    "actions": [
      [
        "social_referral",
        "Build a housing + health referral pack",
        "A dated checklist for the council housing team and the GP surgery, with the notice deadline and inhaler gap.",
        2
      ],
      [
        "handoff",
        "Share with a support worker",
        "Read-only expiring link so a caseworker can act without repeating the story.",
        2
      ],
      [
        "appointment",
        "Draft the GP message",
        "Short, factual message requesting an urgent inhaler supply before the 19th.",
        2
      ]
    ]
  }
];

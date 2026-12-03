import { z } from 'zod';

const item = z.object({
  name: z.string().min(1).max(160),
  detail: z.string().max(240).optional().default(''),
  evidence: z.string().min(2).max(300),
  confidence: z.number().min(0).max(1).optional().default(0.7),
});

export const DraftSchema = z.object({
  title: z.string().min(3).max(90),
  language: z.string().min(2).max(40).default('en'),
  intent: z.enum(['emergency', 'urgent', 'routine', 'medication_safety', 'social_support', 'caregiver_handoff']),
  summary: z.string().min(20).max(900),
  patient: z
    .object({
      age: z.number().int().min(0).max(120).nullable().optional(),
      sex: z.enum(['female', 'male', 'unknown']).optional().default('unknown'),
      pregnancy: z.boolean().nullable().optional(),
    })
    .default({}),
  symptoms: z.array(item).max(14).default([]),
  conditions: z.array(item).max(14).default([]),
  medications: z.array(item).max(24).default([]),
  allergies: z.array(item).max(10).default([]),
  socialNeeds: z.array(item).max(8).default([]),
  redFlags: z.array(item).max(8).default([]),
  questionsForClinician: z.array(z.string().min(4).max(240)).max(8).default([]),
});

export const GeminiSchema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    language: { type: 'STRING' },
    intent: {
      type: 'STRING',
      enum: ['emergency', 'urgent', 'routine', 'medication_safety', 'social_support', 'caregiver_handoff'],
    },
    summary: { type: 'STRING' },
    patient: {
      type: 'OBJECT',
      properties: {
        age: { type: 'INTEGER', nullable: true },
        sex: { type: 'STRING', enum: ['female', 'male', 'unknown'] },
        pregnancy: { type: 'BOOLEAN', nullable: true },
      },
      required: ['age', 'sex'],
    },
    symptoms: { type: 'ARRAY', items: itemSchema() },
    conditions: { type: 'ARRAY', items: itemSchema() },
    medications: { type: 'ARRAY', items: itemSchema() },
    allergies: { type: 'ARRAY', items: itemSchema() },
    socialNeeds: { type: 'ARRAY', items: itemSchema() },
    redFlags: { type: 'ARRAY', items: itemSchema() },
    questionsForClinician: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['title', 'language', 'intent', 'summary', 'symptoms', 'conditions', 'medications', 'allergies'],
};

function itemSchema() {
  return {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING' },
      detail: { type: 'STRING' },
      evidence: { type: 'STRING' },
      confidence: { type: 'NUMBER' },
    },
    required: ['name', 'evidence'],
  };
}

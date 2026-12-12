import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'use 1-64 letters, digits, "-" or "_"');
const hex64 = z.string().regex(/^[0-9a-f]{64}$/, 'expected 64 lowercase hex characters');
const km = z.number().finite().min(-1000).max(1000);

export const createRoundSchema = z.object({
  name: z.string().trim().min(1).max(100),
  commitment: hex64,
  proximityKm: z.number().finite().positive().max(50).default(1),
  sites: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(100),
        x: km,
        y: km,
        capacity: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(20)
    .refine(
      (sites) => new Set(sites.map((s) => s.id)).size === sites.length,
      'site ids must be unique',
    ),
});

export const submissionSchema = z.object({
  applicantId: id,
  x: km,
  y: km,
  yearsWaiting: z.number().int().min(0).max(80),
  resident: z.boolean(),
  // The core enforces the limit of three; the cap here only bounds the payload.
  ranking: z.array(id).max(10),
});

export const revealSchema = z.object({ seed: z.string() });

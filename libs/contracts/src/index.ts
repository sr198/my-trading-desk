import { z } from "zod";

export const SetupTypeSchema = z.enum(["1A", "1B", "1C", "2", "3", "4", "5A", "5B"]);
export type SetupType = z.infer<typeof SetupTypeSchema>;

export const SetupGradeSchema = z.enum(["A", "B", "C"]);
export type SetupGrade = z.infer<typeof SetupGradeSchema>;

export const ReviewTypeSchema = z.enum(["WEEKLY", "MONTHLY"]);
export type ReviewType = z.infer<typeof ReviewTypeSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("api")
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// ── Position ──────────────────────────────────────────────────────────────

export const OpenPositionSchema = z.object({
  ticker: z.string().trim().min(1).max(12),
  setupType: SetupTypeSchema,
  initialEntry: z.number().positive(),
  initialStop: z.number().positive(),
  openedAt: z.string(),
  shares: z.number().int().positive(),
  notes: z.string().trim().max(1000).optional()
});
export type OpenPosition = z.infer<typeof OpenPositionSchema>;

export const UpdatePositionSchema = z.object({
  currentStop: z.number().positive().optional(),
  setupGrade: SetupGradeSchema.optional(),
  ruleBreak: z.boolean().optional(),
  ruleBreakNote: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional()
});
export type UpdatePosition = z.infer<typeof UpdatePositionSchema>;

// ── Transaction ───────────────────────────────────────────────────────────

export const AddTransactionSchema = z.object({
  type: z.enum(["BUY", "SELL"]),
  date: z.string(),
  price: z.number().positive(),
  shares: z.number().int().positive(),
  notes: z.string().trim().max(500).optional()
});
export type AddTransaction = z.infer<typeof AddTransactionSchema>;

// ── Passed Setup ──────────────────────────────────────────────────────────

export const CreatePassedSetupSchema = z.object({
  ticker: z.string().trim().min(1).max(12),
  setupType: SetupTypeSchema,
  date: z.string(),
  notes: z.string().trim().max(1000).optional()
});
export type CreatePassedSetup = z.infer<typeof CreatePassedSetupSchema>;

// ── Reviews ───────────────────────────────────────────────────────────────

export const CreateReviewSchema = z.object({
  type: ReviewTypeSchema,
  periodStart: z.string(),
  periodEnd: z.string(),
  shortAnswers: z.record(z.string().trim().max(500)).default({})
});
export type CreateReview = z.infer<typeof CreateReviewSchema>;

// ── Account Settings ──────────────────────────────────────────────────────

export const UpdateAccountSettingsSchema = z.object({
  accountValue: z.number().positive()
});
export type UpdateAccountSettings = z.infer<typeof UpdateAccountSettingsSchema>;

// ── Day / Week Entry ──────────────────────────────────────────────────────

export const DayStanceSchema = z.enum(["ACTIVE", "REDUCED", "SIT_OUT"]);
export type DayStance = z.infer<typeof DayStanceSchema>;

export const UpsertDayEntrySchema = z.object({
  stance: DayStanceSchema.default("ACTIVE"),
  stanceNote: z.string().trim().max(200).nullish(),
  preMarket: z.string().trim().max(8000).nullish(),
  postMarket: z.string().trim().max(8000).nullish()
});
export type UpsertDayEntry = z.infer<typeof UpsertDayEntrySchema>;

export const UpsertWeekEntrySchema = z.object({
  content: z.string().trim().max(20000).nullish()
});
export type UpsertWeekEntry = z.infer<typeof UpsertWeekEntrySchema>;

// ── Market State ──────────────────────────────────────────────────────────

export const UpsertMarketStateSchema = z.object({
  regime: z.enum(["GREEN", "YELLOW", "RED"]),
  note: z.string().trim().max(500).nullish()
});
export type UpsertMarketState = z.infer<typeof UpsertMarketStateSchema>;

// ── Pinned Items ──────────────────────────────────────────────────────────

export const CreatePinnedItemSchema = z.object({
  category: z.enum(["PRINCIPLE", "REMINDER"]),
  text: z.string().trim().min(1).max(1000),
  sortOrder: z.number().int().default(0)
});
export type CreatePinnedItem = z.infer<typeof CreatePinnedItemSchema>;

export const UpdatePinnedItemSchema = z.object({
  text: z.string().trim().min(1).max(1000).optional(),
  sortOrder: z.number().int().optional()
});
export type UpdatePinnedItem = z.infer<typeof UpdatePinnedItemSchema>;
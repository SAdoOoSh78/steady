// Initial historical baseline (spec §2.2 and §20). These are self-reported past
// values, stored as editable history. They are never used as current measurements
// and never feed any score.

import type { BaselineItemInput } from "./validation";

export const DEFAULT_BASELINE: BaselineItemInput[] = [
  { category: "measurement", label: "Consumption frequency", value_text: "About 4 days per week", value_min: 4, value_max: 4, unit: "days/week", period_note: "Earlier baseline period", sort_order: 1 },
  { category: "measurement", label: "Urge intensity", value_text: "7–9 / 10", value_min: 7, value_max: 9, unit: "/10", period_note: "Earlier baseline period", sort_order: 2 },
  { category: "measurement", label: "Difficulty resisting", value_text: "7 / 10", value_min: 7, value_max: 7, unit: "/10", period_note: "Earlier baseline period", sort_order: 3 },
  { category: "measurement", label: "Impact on everyday life", value_text: "5 / 10", value_min: 5, value_max: 5, unit: "/10", period_note: "Earlier baseline period", sort_order: 4 },
  { category: "measurement", label: "Emotional distress", value_text: "2 / 10", value_min: 2, value_max: 2, unit: "/10", period_note: "Earlier baseline period", sort_order: 5 },
  { category: "measurement", label: "Difficulty keeping promises to myself", value_text: "7 / 10", value_min: 7, value_max: 7, unit: "/10", period_note: "Earlier baseline period", sort_order: 6 },
  { category: "measurement", label: "Typical session duration", value_text: "2–4 hours", value_min: 120, value_max: 240, unit: "minutes", period_note: "Earlier baseline period", sort_order: 7 },
  { category: "measurement", label: "Later typical session duration", value_text: "3–6 hours", value_min: 180, value_max: 360, unit: "minutes", period_note: "More recent reports", sort_order: 8 },
  { category: "measurement", label: "Longest reported sessions", value_text: "Up to about 8 hours", value_min: null, value_max: 480, unit: "minutes", period_note: "Occasional", sort_order: 9 },
  { category: "observation", label: "Multiple attempts to quit", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 1 },
  { category: "observation", label: "Difficulty maintaining abstinence beyond about one week", value_text: "", value_min: null, value_max: null, unit: null, period_note: "Earlier period", sort_order: 2 },
  { category: "observation", label: "Stronger cravings following unsuccessful attempts", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 3 },
  { category: "observation", label: "Sleep disruption", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 4 },
  { category: "observation", label: "Reduced concentration", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 5 },
  { category: "observation", label: "Procrastination", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 6 },
  { category: "observation", label: "Reduced study time", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 7 },
  { category: "observation", label: "Emotional emptiness and guilt after some sessions", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 8 },
  { category: "observation", label: "Sometimes split consumption into several sessions in one day", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 9 },
  { category: "attempt", label: "Trying to quit completely", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 1 },
  { category: "attempt", label: "Limiting sessions to two hours", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 2 },
  { category: "attempt", label: "Alternating consumption and non-consumption days", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 3 },
  { category: "attempt", label: "Creating daily schedules", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 4 },
  { category: "attempt", label: "Tracking consumption manually", value_text: "", value_min: null, value_max: null, unit: null, period_note: null, sort_order: 5 },
];

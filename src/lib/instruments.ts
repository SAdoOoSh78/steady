// Recognised screening instruments.
//
// Item wording, response values, scoring and cut-offs are reproduced from the
// published sources named on each instrument and were checked against the full
// text of those articles (Europe PMC). Nothing is prorated: the published
// scoring needs every item, so an incomplete questionnaire has no total.
// A screening result is NOT a diagnosis. It says whether a score is above the
// threshold the authors validated for a research or screening purpose.

export type ValidatedKey = "bps" | "csbd19";
export type ExternalKey = "ppcs18" | "other";

export interface ScaleOption { value: number; label: string }
export interface InstrumentItem { id: string; text: string; factor?: string }
export interface InstrumentFactor { key: string; label: string; meaning: string }

export interface Instrument {
  key: ValidatedKey;
  name: string;
  short: string;
  version: string;
  measures: string;
  /** Respondent instructions. */
  instructions: string;
  /** True when the instruction text is the published wording, false when it is the app's own. */
  instructionsVerbatim: boolean;
  instructionNote?: string;
  scale: ScaleOption[];
  items: InstrumentItem[];
  factors?: InstrumentFactor[];
  itemOrderNote?: string;
  range: [number, number];
  cutoff: number;
  positiveLabel: string;
  negativeLabel: string;
  accuracy: string;
  limitations: string[];
  citation: string;
  doi: string;
  license: string;
  minutes: number;
}

export const BPS: Instrument = {
  key: "bps",
  name: "Brief Pornography Screen",
  short: "BPS",
  version: "BPS-5 (2020)",
  measures: "Problematic pornography use over the last six months — a short, one-factor screen.",
  instructions: "In the last 6 months, have any of these situations happened to you in regards to your use of pornography?",
  instructionsVerbatim: true,
  scale: [
    { value: 0, label: "Never" },
    { value: 1, label: "Occasionally" },
    { value: 2, label: "Very often" },
  ],
  items: [
    { id: "bps1", text: "You find yourself using pornography more than you want to." },
    { id: "bps2", text: "You have attempted to “cut back” or stop using pornography, but were unsuccessful." },
    { id: "bps3", text: "You find it difficult to resist strong urges to use pornography." },
    { id: "bps4", text: "You find yourself using pornography to cope with strong emotions (e.g., sadness, anger, loneliness, etc.)." },
    { id: "bps5", text: "You continue to use pornography even though you feel guilty about it." },
  ],
  range: [0, 10],
  cutoff: 4,
  positiveLabel: "Positive screen — possible problematic pornography use",
  negativeLabel: "Below the screening threshold",
  accuracy:
    "At a cut-off of 4: sensitivity 58.4%, specificity 90.5% (men in treatment for CSBD compared with controls, Study 5). At 5: sensitivity 68.4%, specificity 83.8%.",
  limitations: [
    "With a sensitivity of about 58%, a score below 4 does not rule problematic use out: around four in ten people in the treatment sample scored below it.",
    "The cut-off was validated mainly in men (U.S. veterans, community samples and a Polish treatment sample).",
    "Item 5 refers to guilt. Guilt that comes only from moral or religious disapproval of pornography is not, on its own, a sign of compulsive use.",
  ],
  citation:
    "Kraus, S. W., Gola, M., Grubbs, J. B., Kowalewska, E., Hoff, R. A., Lew-Starowicz, M., Martino, S., Shirk, S. D., & Potenza, M. N. (2020). Validation of a Brief Pornography Screen across multiple samples. Journal of Behavioral Addictions, 9(2), 259–271.",
  doi: "10.1556/2006.2020.00038",
  license: "Open access, CC BY-NC 4.0 (non-commercial use with attribution).",
  minutes: 1,
};

export const CSBD19: Instrument = {
  key: "csbd19",
  name: "Compulsive Sexual Behavior Disorder Scale",
  short: "CSBD-19",
  version: "CSBD-19 (2020)",
  measures:
    "Compulsive sexual behaviour based on the ICD-11 guidelines for CSBD: control, salience, relapse, dissatisfaction and negative consequences. It covers sexual behaviour in general, not only pornography.",
  instructions:
    "Think about the past six months. Indicate how much you agree with each statement about your sexual behaviour, including masturbation and pornography use.",
  instructionsVerbatim: false,
  instructionNote:
    "The published version shows respondents a definition of “sex” before the items (Appendix 2 of the article), which this app could not reproduce verbatim. The instruction above is the app's own wording. The items, response scale and scoring are the published ones.",
  scale: [
    { value: 1, label: "Totally disagree" },
    { value: 2, label: "2" },
    { value: 3, label: "3" },
    { value: 4, label: "Totally agree" },
  ],
  factors: [
    { key: "control", label: "Control", meaning: "failure to control sexual impulses and urges" },
    { key: "salience", label: "Salience", meaning: "sexual behaviour becoming a central focus of life" },
    { key: "relapse", label: "Relapse", meaning: "unsuccessful efforts to reduce sexual behaviour" },
    { key: "dissatisfaction", label: "Dissatisfaction", meaning: "continuing with little or no satisfaction" },
    { key: "negative_consequences", label: "Negative consequences", meaning: "distress and impairment in important areas of life" },
  ],
  items: [
    { id: "c1", factor: "control", text: "Even though my sexual behavior was irresponsible or reckless, I found it difficult to stop." },
    { id: "c2", factor: "control", text: "I could not control my sexual cravings and desires." },
    { id: "c3", factor: "control", text: "My sexual desires controlled me." },
    { id: "s1", factor: "salience", text: "Sex has been the most important thing in my life." },
    { id: "s2", factor: "salience", text: "I would rather have had sex than to have done anything else." },
    { id: "s3", factor: "salience", text: "When I could have sex, everything else became irrelevant." },
    { id: "r1", factor: "relapse", text: "I was able to resist my sexual urges for only a little while before I surrendered to them." },
    { id: "r2", factor: "relapse", text: "Trying to reduce the amount of sex I had almost never worked." },
    { id: "r3", factor: "relapse", text: "I was not successful in reducing the amount of sex I had." },
    { id: "d1", factor: "dissatisfaction", text: "I had sex even when I did not enjoy it anymore." },
    { id: "d2", factor: "dissatisfaction", text: "Although sex was not as satisfying for me as before, I engaged in it." },
    { id: "d3", factor: "dissatisfaction", text: "Although my sex life was not as satisfying as it had been before, I had sex." },
    { id: "n1", factor: "negative_consequences", text: "I did not accomplish important tasks because of my sexual behavior." },
    { id: "n2", factor: "negative_consequences", text: "My sexual urges and impulses changed me in a negative way." },
    { id: "n3", factor: "negative_consequences", text: "My sexual activities interfered with my work and/or education." },
    { id: "n4", factor: "negative_consequences", text: "My sexual behaviors had negative impact on my relationships with others." },
    { id: "n5", factor: "negative_consequences", text: "I have been upset because of my sexual behaviors." },
    { id: "n6", factor: "negative_consequences", text: "My sexual activities interfered with my ability to experience healthy sex." },
    { id: "n7", factor: "negative_consequences", text: "I often found myself in an embarrassing situation because of my sexual behavior." },
  ],
  itemOrderNote: "Items are shown grouped by factor, as in Table 2 of the article. The total is a plain sum, so the order does not change the score.",
  range: [19, 76],
  cutoff: 50,
  positiveLabel: "At or above the high-risk threshold for CSBD",
  negativeLabel: "Below the high-risk threshold",
  accuracy:
    "At a cut-off of 50: sensitivity 98.5%, specificity 99.1%, positive predictive value 76.4% — against a statistically identified high-risk group in community samples, not against clinical interviews.",
  limitations: [
    "The threshold was derived in community samples (United States, Hungary, Germany), not in clinical samples. The authors state that self-report scales are only a first, screening step and should be followed by a clinical interview.",
    "It asks about sexual behaviour in general. Answer about all of your sexual behaviour, which for many people mainly means pornography use and masturbation.",
    "A positive predictive value of 76% means that about one in four people above the threshold were not in the high-risk group.",
  ],
  citation:
    "Bőthe, B., Potenza, M. N., Griffiths, M. D., Kraus, S. W., Klein, V., Fuss, J., & Demetrovics, Z. (2020). The development of the Compulsive Sexual Behavior Disorder Scale (CSBD-19): An ICD-11 based screening measure across three languages. Journal of Behavioral Addictions, 9(2), 247–258.",
  doi: "10.1556/2006.2020.00034",
  license: "Open access, CC BY 4.0 (use with attribution).",
  minutes: 4,
};

export const INSTRUMENTS: Record<ValidatedKey, Instrument> = { bps: BPS, csbd19: CSBD19 };

export interface ExternalInstrument {
  key: ExternalKey;
  name: string;
  short: string;
  range: [number, number] | null;
  cutoff: number | null;
  positiveLabel: string;
  citation: string;
  doi: string | null;
  note: string;
}

export const EXTERNAL_INSTRUMENTS: Record<ExternalKey, ExternalInstrument> = {
  ppcs18: {
    key: "ppcs18",
    name: "Problematic Pornography Consumption Scale",
    short: "PPCS-18",
    range: [18, 126],
    cutoff: 76,
    positiveLabel: "At or above the cut-off for problematic pornography use",
    citation:
      "Bőthe, B., Tóth-Király, I., Zsila, Á., Griffiths, M. D., Demetrovics, Z., & Orosz, G. (2018). The development of the Problematic Pornography Consumption Scale (PPCS). The Journal of Sex Research, 55(3), 395–406.",
    doi: "10.1080/00224499.2017.1291798",
    note:
      "18 items, past six months, each 1 (never) to 7 (all the time); six factors of three items (salience, mood modification, conflict, tolerance, relapse, withdrawal). The items are not reproduced here because their full wording could not be verified from an openly accessible copy — complete the original from the publication and enter the total.",
  },
  other: {
    key: "other",
    name: "Other recognised instrument",
    short: "Other",
    range: null,
    cutoff: null,
    positiveLabel: "At or above the cut-off you entered",
    citation: "",
    doi: null,
    note: "Enter the instrument's name, your total and — if the authors publish one — its cut-off and source.",
  },
};

export const PROFESSIONAL_ROLES = ["GP / physician", "Psychiatrist", "Clinical psychologist", "Sexologist / sex therapist", "Psychotherapist / counsellor", "Other"] as const;

export const PROFESSIONAL_OUTCOMES = [
  { value: "diagnosis_given", label: "A diagnosis was given" },
  { value: "no_diagnosis", label: "No diagnosis applies" },
  { value: "ongoing", label: "Assessment still ongoing" },
  { value: "other", label: "Other outcome" },
] as const;
export type ProfessionalOutcome = (typeof PROFESSIONAL_OUTCOMES)[number]["value"];

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export interface FactorScore {
  key: string;
  label: string;
  meaning: string;
  sum: number | null;
  mean: number | null;
  min: number;
  max: number;
  answered: number;
  items: number;
}

export interface InstrumentScore {
  answered: number;
  items: number;
  complete: boolean;
  total: number | null;
  /** Total on a 0–100 scale of the possible range, for display only. */
  percentOfRange: number | null;
  positive: boolean | null;
  factors: FactorScore[];
  interpretation: string;
}

function valid(inst: Instrument, v: unknown): v is number {
  return typeof v === "number" && inst.scale.some((o) => o.value === v);
}

/** Published scoring: the sum of all items; no reverse-scored items; no total unless every item is answered. */
export function scoreInstrument(inst: Instrument, answers: Record<string, unknown>): InstrumentScore {
  const values = inst.items.map((i) => (valid(inst, answers[i.id]) ? (answers[i.id] as number) : null));
  const answered = values.filter((v) => v != null).length;
  const complete = answered === inst.items.length;
  const total = complete ? values.reduce<number>((a, v) => a + (v as number), 0) : null;
  const [lo, hi] = inst.range;
  const minItem = Math.min(...inst.scale.map((s) => s.value));
  const maxItem = Math.max(...inst.scale.map((s) => s.value));

  const factors: FactorScore[] = (inst.factors ?? []).map((f) => {
    const its = inst.items.filter((i) => i.factor === f.key);
    const vs = its.map((i) => (valid(inst, answers[i.id]) ? (answers[i.id] as number) : null));
    const done = vs.filter((v) => v != null).length;
    const sum = done === its.length ? vs.reduce<number>((a, v) => a + (v as number), 0) : null;
    return {
      key: f.key, label: f.label, meaning: f.meaning, answered: done, items: its.length,
      sum, mean: sum == null ? null : Math.round((sum / its.length) * 100) / 100,
      min: its.length * minItem, max: its.length * maxItem,
    };
  });

  const positive = total == null ? null : total >= inst.cutoff;
  const interpretation = total == null
    ? `${answered} of ${inst.items.length} items answered. The published scoring needs every item, so no total is calculated.`
    : `${inst.short} total ${total} (possible ${lo}–${hi}; cut-off ${inst.cutoff}). ${positive ? inst.positiveLabel : inst.negativeLabel}. This is a screening result, not a diagnosis.`;

  return {
    answered, items: inst.items.length, complete, total,
    percentOfRange: total == null ? null : Math.round(((total - lo) / (hi - lo)) * 100),
    positive, factors, interpretation,
  };
}

/** Result of an instrument completed elsewhere, from its total. */
export function scoreExternal(key: ExternalKey, total: number, cutoff: number | null): { positive: boolean | null; interpretation: string; problem: string | null } {
  const inst = EXTERNAL_INSTRUMENTS[key];
  if (inst.range && (total < inst.range[0] || total > inst.range[1])) {
    return { positive: null, interpretation: "", problem: `${inst.short} totals range from ${inst.range[0]} to ${inst.range[1]}.` };
  }
  const c = inst.cutoff ?? cutoff;
  const positive = c == null ? null : total >= c;
  const interpretation = c == null
    ? `Total ${total}. No cut-off entered, so no screening classification is made.`
    : `Total ${total} (cut-off ${c}). ${positive ? inst.positiveLabel : "Below the cut-off"}. This is a screening result, not a diagnosis.`;
  return { positive, interpretation, problem: null };
}

export const SCREENING_KIND_LABEL = {
  validated: "Validated screening (answered in the app)",
  external: "Validated screening (completed elsewhere)",
  professional: "Professional assessment",
} as const;

export function instrumentLabel(instrument: string): string {
  if (instrument in INSTRUMENTS) return INSTRUMENTS[instrument as ValidatedKey].short;
  if (instrument in EXTERNAL_INSTRUMENTS) return EXTERNAL_INSTRUMENTS[instrument as ExternalKey].short;
  if (instrument === "professional") return "Professional assessment";
  return instrument;
}

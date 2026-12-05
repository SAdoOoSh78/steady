// Questionnaire definitions. Every item is scored 0-10, where 0 means "not at all"
// and 10 means "completely / extremely". Items are worded so that a higher number
// always means "more of what the item describes". Scoring is documented in docs/FORMULAS.md.

export interface QuestionItem {
  id: string;
  text: string;
  /** Optional anchors shown under the scale. */
  low?: string;
  high?: string;
}

export interface QuestionGroup {
  id: string;
  title: string;
  description?: string;
  items: QuestionItem[];
  /** Domains that may not apply (e.g. no job) can be marked not applicable. */
  allowNotApplicable?: boolean;
  /** Optional groups are recorded when answered but never required. */
  optional?: boolean;
}

export interface Questionnaire {
  id: string;
  title: string;
  intro: string;
  groups: QuestionGroup[];
}

// ---------------------------------------------------------------------------
// Section 9 — Emotional attachment
// ---------------------------------------------------------------------------
export const EMOTIONAL: Questionnaire = {
  id: "emotional",
  title: "Emotional attachment",
  intro:
    "How much femdom pornography meets emotional needs, beyond sexual ones. Answer for how things have been recently (roughly the last two weeks).",
  groups: [
    {
      id: "companionship",
      title: "Companionship",
      items: [
        { id: "c1", text: "I feel as though femdom pornography provides companionship." },
        { id: "c2", text: "I miss the experience when I am not watching." },
        { id: "c3", text: "The femdom world feels emotionally familiar." },
        { id: "c4", text: "I feel lonely when I cannot access it." },
        { id: "c5", text: "Imagining giving it up feels like losing a companion." },
      ],
    },
    {
      id: "comfort",
      title: "Emotional comfort",
      items: [
        { id: "m1", text: "How much emotional comfort femdom provides me." },
        { id: "m2", text: "I use it when I am feeling lonely." },
        { id: "m3", text: "I use it when I am feeling stressed." },
        { id: "m4", text: "It makes me temporarily forget everyday difficulties." },
        { id: "m5", text: "I depend on it to feel emotionally satisfied." },
      ],
    },
    {
      id: "separation",
      title: "Emotional separation",
      items: [
        { id: "s1", text: "How difficult it would be to stop watching permanently." },
        { id: "s2", text: "How sad I would feel if I could never access it again." },
        { id: "s3", text: "How much I would miss the emotional experience." },
        { id: "s4", text: "I would feel that something important was missing." },
        { id: "s5", text: "How strongly I resist the idea of giving it up." },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Section 10 — Identity attachment
// ---------------------------------------------------------------------------
export const IDENTITY: Questionnaire = {
  id: "identity",
  title: "Identity attachment",
  intro:
    "How much femdom is connected to your self-image. A high score describes how connected it feels right now — it is not evidence of a permanent or fixed identity.",
  groups: [
    {
      id: "identity",
      title: "Identity",
      items: [
        { id: "i1", text: "How strongly I associate femdom with my identity." },
        { id: "i2", text: "Femdom feels like an important part of who I am." },
        { id: "i3", text: "Abandoning it would feel like losing part of myself." },
        { id: "i4", text: "I feel that I belong to the femdom world." },
        { id: "i5", text: "I think about myself through a femdom-related identity." },
        { id: "i6", text: "The possibility of no longer identifying with femdom bothers me." },
        { id: "i7", text: "I interpret personal experiences through a femdom framework." },
      ],
    },
    {
      id: "distinctions",
      title: "Keeping things separate",
      optional: true,
      description:
        "These three are recorded separately and are NOT part of the identity score. Sexual interest, identifying with a community or fantasy, and difficulty controlling consumption are different things.",
      items: [
        { id: "d1", text: "How strong my sexual interest in femdom is." },
        { id: "d2", text: "How much I identify with a femdom community or fantasy world." },
        { id: "d3", text: "How difficult I currently find it to control my consumption." },
      ],
    },
  ],
};

export const IDENTITY_SCORE_ITEMS = ["i1", "i2", "i3", "i4", "i5", "i6", "i7"];
export const IDENTITY_ASSOCIATION_ITEMS = ["i1", "i2", "i5", "i7"];
export const IDENTITY_BELONGING_ITEMS = ["i4"];
export const IDENTITY_LOSS_ITEMS = ["i3", "i6"];

// ---------------------------------------------------------------------------
// Section 11 — Dependency and psychological reliance
// ---------------------------------------------------------------------------
export const DEPENDENCY: Questionnaire = {
  id: "dependency",
  title: "Dependency and psychological reliance",
  intro:
    "Four separate dimensions. They are reported separately and are never combined into a single diagnosis.",
  groups: [
    {
      id: "preoccupation",
      title: "Psychological preoccupation",
      items: [
        { id: "p1", text: "How frequently I think about femdom when I am not watching." },
        { id: "p2", text: "How often I anticipate my next session." },
        { id: "p3", text: "How difficult it is to concentrate on unrelated activities." },
        { id: "p4", text: "How frequently thoughts return after I redirect my attention." },
      ],
    },
    {
      id: "reliance",
      title: "Emotional reliance",
      items: [
        { id: "r1", text: "How much I rely on femdom for emotional comfort." },
        { id: "r2", text: "How much my mood depends on being able to access it." },
        { id: "r3", text: "How empty I feel when I cannot enter that world." },
        { id: "r4", text: "How much it fulfils my need for companionship." },
      ],
    },
    {
      id: "reward",
      title: "Reward comparison",
      description: "Higher numbers mean other things feel less rewarding by comparison.",
      items: [
        { id: "w1", text: "Ordinary activities feel less rewarding than femdom." },
        { id: "w2", text: "Other forms of entertainment feel less satisfying." },
        { id: "w3", text: "Social activities feel less rewarding." },
        { id: "w4", text: "I prefer spending time in the femdom world over doing other activities." },
      ],
    },
    {
      id: "need",
      title: "Perceived need",
      items: [
        { id: "n1", text: "How difficult it is to imagine life without femdom." },
        { id: "n2", text: "How strongly I feel that I need it." },
        { id: "n3", text: "How much I resist reducing consumption." },
        { id: "n4", text: "How much I genuinely want to preserve it in my life." },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Section 13 — Functional impact
// ---------------------------------------------------------------------------
export const FUNCTIONAL: Questionnaire = {
  id: "functional",
  title: "Functional impact",
  intro:
    "How much consumption (including time spent thinking about it) affected each area over the last two weeks. 0 = not affected at all, 10 = affected extremely. Mark a whole area as not applicable if it does not apply to you right now.",
  groups: [
    {
      id: "education",
      title: "Education",
      allowNotApplicable: true,
      items: [
        { id: "e1", text: "Study hours lost." },
        { id: "e2", text: "Concentration problems while studying." },
        { id: "e3", text: "Procrastination." },
        { id: "e4", text: "Missed or late assignments." },
        { id: "e5", text: "Reduced academic performance." },
        { id: "e6", text: "Difficulty attending classes." },
        { id: "e7", text: "Time spent thinking about femdom during study." },
      ],
    },
    {
      id: "work",
      title: "Work",
      allowNotApplicable: true,
      items: [
        { id: "k1", text: "Reduced concentration at work." },
        { id: "k2", text: "Fatigue at work." },
        { id: "k3", text: "Late arrivals." },
        { id: "k4", text: "Missed shifts." },
        { id: "k5", text: "Work postponed." },
        { id: "k6", text: "Interference with professional responsibilities." },
      ],
    },
    {
      id: "sleep",
      title: "Sleep",
      items: [
        { id: "l1", text: "Hours of sleep lost." },
        { id: "l2", text: "Delayed bedtime." },
        { id: "l3", text: "Late-night sessions." },
        { id: "l4", text: "Difficulty falling asleep." },
        { id: "l5", text: "Tiredness the following day." },
      ],
    },
    {
      id: "social",
      title: "Social life",
      items: [
        { id: "o1", text: "Cancelled social plans." },
        { id: "o2", text: "Reduced interest in meeting people." },
        { id: "o3", text: "Time spent alone consuming pornography instead of with others." },
        { id: "o4", text: "Difficulty being mentally present with friends." },
        { id: "o5", text: "Femdom thoughts interrupting social interactions." },
      ],
    },
    {
      id: "development",
      title: "Personal development",
      description: "Interference with each of your own goals.",
      items: [
        { id: "v1", text: "Fitness." },
        { id: "v2", text: "Islamic studies and Quran revision." },
        { id: "v3", text: "Dutch language learning." },
        { id: "v4", text: "English language learning." },
        { id: "v5", text: "Cybersecurity studies." },
        { id: "v6", text: "Forex education." },
        { id: "v7", text: "Python programming." },
        { id: "v8", text: "Driving lessons." },
        { id: "v9", text: "Personal responsibilities." },
      ],
    },
  ],
};

export const FUNCTIONAL_DOMAINS = ["education", "work", "sleep", "social", "development"] as const;
export type FunctionalDomain = (typeof FUNCTIONAL_DOMAINS)[number];
export const FUNCTIONAL_DOMAIN_LABEL: Record<FunctionalDomain, string> = {
  education: "Education",
  work: "Work",
  sleep: "Sleep",
  social: "Social life",
  development: "Personal development",
};

// ---------------------------------------------------------------------------
// Section 5.4 / 6 — Session completion questionnaire
// ---------------------------------------------------------------------------
export const OUTCOME_CORE: QuestionItem[] = [
  { id: "satisfaction", text: "Satisfaction" },
  { id: "sexual_fulfilment", text: "Sexual fulfilment" },
  { id: "emotional_comfort", text: "Emotional comfort" },
  { id: "emptiness", text: "Emptiness now that it has ended" },
  { id: "loneliness", text: "Loneliness" },
  { id: "guilt", text: "Guilt or frustration (e.g. about the time spent)" },
  { id: "desire_to_return", text: "Desire to return immediately" },
  { id: "desire_to_continue", text: "Desire to continue" },
];

export const OUTCOME_ORGASM: QuestionItem[] = [{ id: "relaxation", text: "Relaxation" }];

export const OUTCOME_GOONING: QuestionItem[] = [
  { id: "sexual_incompleteness", text: "Sexual incompleteness" },
  { id: "missing_fantasy_world", text: "Missing the fantasy world" },
  { id: "want_more_stimulation", text: "Wanting more stimulation and more time" },
];

export function allItemIds(q: Questionnaire): string[] {
  return q.groups.flatMap((g) => g.items.map((i) => i.id));
}

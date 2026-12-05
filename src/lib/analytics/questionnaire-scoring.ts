// Scoring for the questionnaires in lib/questionnaires.ts. See docs/FORMULAS.md.

import type { Answers } from "../types";
import {
  DEPENDENCY,
  EMOTIONAL,
  FUNCTIONAL,
  FUNCTIONAL_DOMAINS,
  type FunctionalDomain,
  IDENTITY_ASSOCIATION_ITEMS,
  IDENTITY_BELONGING_ITEMS,
  IDENTITY_LOSS_ITEMS,
  IDENTITY_SCORE_ITEMS,
  type Questionnaire,
} from "../questionnaires";
import { mean, round } from "./stats";

function groupMean(q: Questionnaire, groupId: string, answers: Answers): number {
  const g = q.groups.find((x) => x.id === groupId);
  if (!g) throw new Error(`Unknown group ${groupId}`);
  const m = mean(g.items.map((i) => answers[i.id]));
  if (m == null) throw new Error(`Group ${groupId} has no answers`);
  return round(m, 2)!;
}

function itemsMean(ids: string[], answers: Answers): number {
  const m = mean(ids.map((id) => answers[id]));
  if (m == null) throw new Error("No answers");
  return round(m, 2)!;
}

/** Throws when any required item is missing or out of range. */
export function assertComplete(q: Questionnaire, answers: Answers, skipGroups: string[] = []) {
  for (const g of q.groups) {
    if (skipGroups.includes(g.id)) continue;
    for (const i of g.items) {
      const v = answers[i.id];
      if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 10) {
        throw new Error(`Missing or invalid answer for "${i.text}"`);
      }
    }
  }
}

/** Companionship, comfort and separation are group means (0-10); the overall score is the mean of all 15 items. */
export function scoreEmotional(answers: Answers) {
  assertComplete(EMOTIONAL, answers);
  const all = EMOTIONAL.groups.flatMap((g) => g.items.map((i) => answers[i.id]));
  return {
    companionship_score: groupMean(EMOTIONAL, "companionship", answers),
    comfort_score: groupMean(EMOTIONAL, "comfort", answers),
    separation_score: groupMean(EMOTIONAL, "separation", answers),
    emotional_attachment_score: round(mean(all), 2)!,
  };
}

/**
 * Identity attachment = mean of the 7 identity items.
 * Association = items 1,2,5,7; belonging = item 4; loss concern = items 3,6.
 * The three "distinction" items are stored but never included in the score.
 */
export function scoreIdentity(answers: Answers) {
  for (const id of IDENTITY_SCORE_ITEMS) {
    const v = answers[id];
    if (typeof v !== "number" || v < 0 || v > 10) throw new Error("Please answer every identity question.");
  }
  return {
    identity_association_score: itemsMean(IDENTITY_ASSOCIATION_ITEMS, answers),
    belonging_score: itemsMean(IDENTITY_BELONGING_ITEMS, answers),
    identity_loss_concern: itemsMean(IDENTITY_LOSS_ITEMS, answers),
    identity_attachment_score: itemsMean(IDENTITY_SCORE_ITEMS, answers),
  };
}

/** Four separate group means (0-10). Deliberately no combined score. */
export function scoreDependency(answers: Answers) {
  assertComplete(DEPENDENCY, answers);
  return {
    preoccupation_score: groupMean(DEPENDENCY, "preoccupation", answers),
    emotional_reliance_score: groupMean(DEPENDENCY, "reliance", answers),
    reward_comparison_score: groupMean(DEPENDENCY, "reward", answers),
    perceived_need_score: groupMean(DEPENDENCY, "need", answers),
  };
}

export const FUNCTIONAL_COLUMN: Record<FunctionalDomain, string> = {
  education: "education_impact",
  work: "work_impact",
  sleep: "sleep_impact",
  social: "social_impact",
  development: "personal_development_impact",
};

/**
 * Each domain = mean of its items x 10 (0-100). Domains marked not applicable are null.
 * Overall = mean of the domains that apply.
 */
export function scoreFunctional(answers: Answers, notApplicable: string[]) {
  const na = notApplicable.filter((d) => FUNCTIONAL.groups.find((g) => g.id === d)?.allowNotApplicable);
  assertComplete(FUNCTIONAL, answers, na);
  const domain: Record<FunctionalDomain, number | null> = {} as Record<FunctionalDomain, number | null>;
  for (const d of FUNCTIONAL_DOMAINS) {
    domain[d] = na.includes(d) ? null : round(groupMean(FUNCTIONAL, d, answers) * 10, 2);
  }
  const overall = round(mean(Object.values(domain)), 2);
  return {
    education_impact: domain.education,
    work_impact: domain.work,
    sleep_impact: domain.sleep,
    social_impact: domain.social,
    personal_development_impact: domain.development,
    overall_impact: overall,
    notApplicable: na,
  };
}

export type ImpactCategory = "none" | "mild" | "moderate" | "significant" | "severe";

export const IMPACT_CATEGORY_LABEL: Record<ImpactCategory, string> = {
  none: "No reported impact",
  mild: "Mild impact",
  moderate: "Moderate impact",
  significant: "Significant impact",
  severe: "Severe impact",
};

/** Personal monitoring categories (not medical): <5 none, <25 mild, <50 moderate, <75 significant, else severe. */
export function impactCategory(score: number | null | undefined): ImpactCategory | null {
  if (score == null) return null;
  if (score < 5) return "none";
  if (score < 25) return "mild";
  if (score < 50) return "moderate";
  if (score < 75) return "significant";
  return "severe";
}

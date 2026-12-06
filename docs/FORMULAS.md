# Steady: how every number is calculated

Everything here is a **personal self-monitoring indicator**. None of it is a clinical measure, and nothing in the app diagnoses pornography addiction, compulsive sexual behaviour disorder or any other condition.

Two rules apply everywhere:

- **Missing data is never zero.** A day without a session or check-in is *unobserved*. It doesn't count as a day without consumption, and it doesn't count as a success. Averages use only the values that were recorded. Charts show gaps.
- **The historical baseline is never used in any calculation.** It's stored as editable history only.

Code references are in `src/lib/analytics/`.

---

## Sessions

| Value | Formula |
|---|---|
| Duration | `end_time − start_time` in minutes. If the end time is earlier than the start time, the session crossed midnight and 1440 minutes are added. This is computed by the database (generated column). |
| Exceeded intended duration | `duration > intended_duration` (only when an intended duration was entered). |
| Session date | The date the session started. Consumption is attributed to that date. |

## Dashboard (`consumption.ts`)

- **Today / this week / this month**: sum of session durations with `session_date` today / since Monday / since the 1st of the month, in your timezone.
- **Average session, longest session, orgasm / gooning counts, average difficulty stopping**: sessions inside the selected range.
- **Urge intensity, intrusive thoughts, sleep**: averages of the daily check-ins inside the range.
- **Emotional / identity attachment**: average of the assessments inside the range. If there are none, the latest assessment is shown and labelled with its date.
- **Chart buckets**: daily up to 92 days, weekly up to 400 days, monthly beyond that.

## Observations (`insights.ts`)

Each observation compares the selected period with the equally long period immediately before it, and is shown together with its numbers.

- A change counts when it is ≥ 10% (amounts) or ≥ 0.5 points (0–10 scales). Otherwise it is "roughly unchanged".
- Minimum data:
  - average duration: ≥ 2 sessions in each period
  - frequency: ≥ 3 recorded days in each period
  - urge after gooning: ≥ 3 check-ins after gooning days and ≥ 3 others
  - difficulty stopping: ≥ 2 rated sessions in each period
  - attachment trend: ≥ 2 assessments
  - sleep vs consumption: ≥ 4 weeks with ≥ 3 sleep records, split at the median weekly consumption
- Associations are described as associations, never as causes.

## Orgasm vs gooning (`comparison.ts`, `stats.ts`)

For each measure, the orgasm-session mean is compared with the gooning-session mean ("other" sessions are excluded). A difference is called **notable** only when all of these hold:

1. both groups have at least **5** values;
2. Welch's two-sided t-test gives **p < 0.05** (exact Student-t distribution);
3. Cohen's d (pooled SD) is at least **0.5** in absolute value.

"Sleep the following night" uses the check-in of the day after the session (a check-in records the night before it), and only days with a single session type.

## Questionnaires (`questionnaire-scoring.ts`)

All items are rated 0–10 and worded so that a higher number means "more of what the item describes".

| Score | Formula |
|---|---|
| Emotional: companionship, comfort, separation | Mean of the 5 items in each group |
| Emotional attachment | Mean of all 15 items |
| Identity attachment | Mean of the 7 identity items |
| Identity association | Mean of items 1, 2, 5, 7 |
| Belonging | Item 4 |
| Identity loss concern | Mean of items 3, 6 |
| Identity "keeping things separate" items | Stored and shown, **never** included in any score |
| Dependency: preoccupation, emotional reliance, reward comparison, perceived need | Mean of the 4 items in each group. No combined score exists. |
| Functional impact, per area | Mean of the area's items × 10 (0–100). Education and work can be marked not applicable and are then left out. |
| Functional impact, overall | Mean of the areas that apply |

**Impact categories** (personal, not medical):

| Category | Score |
|---|---|
| No reported impact | under 5 |
| Mild | 5–24 |
| Moderate | 25–49 |
| Significant | 50–74 |
| Severe | 75 and above |

## Personal control score (`control.ts`)

Calculated over sessions in a period. Components (each is shown separately):

| | Component | Formula |
|---|---|---|
| A | Within intended duration | sessions with `duration ≤ intended` ÷ sessions with an intended duration |
| B | Daily limit respected | consumption days with total ≤ the strictest active *max daily* goal ÷ consumption days that had such a goal |
| C | Sessions exceeding intended | count |
| D | Commitments broken | sessions flagged "broke a personal commitment" (count and % of sessions) |
| E | Unintended consumption | sessions answered "not planned" ÷ sessions where the question was answered |

**Control score = mean of the available components among A, B, (100 − D%), (100 − E).**

With no sessions in the period there is no score. Abstinence isn't rewarded automatically, and recording a session never lowers the score by itself.

## Personal monitoring estimate (`severity.ts`, formula version `severity-v3`)

A personal monitoring estimate from the user's own records. It is **not** a validated instrument, **not** a screening result and **never** a diagnosis.
Every saved estimate stores its `formula_version`, all dimension scores, each dimension's inputs, classification, confidence and explanation (`answers_json.dimensions`), the domain scores and the written report.
Changing a formula therefore never rewrites earlier estimates. v1 (8 dimensions) and v2 (14 dimensions) estimates stay readable; their dimensions are mapped by meaning when compared.

**Changes from v2:** gooning-related continuation is no longer a separate dimension — its measures are part of *Difficulty disengaging*, and only when there were gooning sessions. There are now four domains, per-dimension classification and confidence, plain-language explanations, and a comparison with validated screening results. An unused urge log no longer counts as "0 urges per day".

**Window:** the last `assessmentWindowDays` days (default 28). Questionnaires count if they are no older than `questionnaireMaxAgeDays` (default 45).
Every dimension is the **mean of its inputs that have data**, on a 0–100 scale. A dimension with no input data is **not scored**; it is never set to 0.

| Dimension | Domain | Inputs (each 0–100) | Weight |
|---|---|---|---|
| Sexual preoccupation | Use | dependency preoccupation × 10; check-in urges × 10; check-in "desire to enter the femdom world" × 10; logged urge intensity × 10; logged urges per recorded day (3 or more = 100; only with ≥ 7 recorded days and at least one logged urge) | 1.5 |
| Consumption intensity | Use | consumption days ÷ recorded days × 100; average minutes per recorded day ÷ `consumptionCeilingMinutes` × 100, capped (both need ≥ 7 recorded days); % sessions ≥ 3 h | 1.5 |
| Compulsive-pattern indicators | Control | % sessions over the intended duration; % consumption days with 2+ sessions; % sessions where time was lost track of; % logged urges that led to consumption (≥ 3 urges); % sessions that cost sleep, plans, study or work | 2 |
| Loss of control | Control | 100 − personal control score; check-in difficulty resisting × 10; latest control snapshot self-rated difficulty × 10 | 2 |
| Unsuccessful attempts to reduce | Control | unsuccessful attempts in control snapshots (4 = 100); returned-after-attempt ÷ reduction attempts × 100; 100 − mean success rate of active goals; % sessions that broke a commitment | 1.5 |
| Emotional attachment | Attachment | emotional attachment score × 10 | 0.5 |
| Companionship | Attachment | companionship score × 10; dependency item "fulfils my need for companionship" × 10; % sessions motivated by companionship, loneliness or comfort (≥ 3 sessions with motivations) | 0.5 |
| Identity attachment | Attachment | identity attachment score × 10 | 0.5 |
| Psychological reliance | Attachment | emotional reliance × 10; reward comparison × 10; emotional comfort score × 10; check-in desire for emotional comfort × 10 | 1 |
| Perceived dependency | Attachment | perceived need × 10; emotional separation × 10 | 1 |
| Difficulty disengaging | Control | session difficulty stopping × 10; post-session desire to continue × 10; unsuccessful stop attempts per session (3 = 100); % sessions where stopping was postponed; **only if there were gooning sessions:** wanting to continue or return after gooning × 10, missing the fantasy world after gooning × 10 | 1.5 |
| Intrusive thoughts | Use | check-in intensity, frequency, redirect difficulty and interference (each × 10); logged thought intensity × 10 | 1 |
| Functional impairment | Impact | overall functional impact; % sessions that cost sleep or postponed study/work; % check-ins reporting interference (≥ 3 answered); planner time displaced by consumption ÷ planned time with a recorded outcome (≥ 120 min) | 2 |

**Classification.** Each dimension, each domain (mean of its dimensions with data) and the overall score use the same bands: Minimal 0–19 · Mild 20–39 · Moderate 40–59 · High 60–79 · Very high 80–100.

**Per-dimension confidence.** Each input contributes 0 if it has no data, otherwise min(1, observations ÷ observations needed). Observations needed: 14 for check-in ratings and recorded-day measures, 10 for session measures and logged urges, 5 for logged thoughts, 1 for a questionnaire, control snapshot, goal set or planner window. Dimension confidence = mean over its inputs × 100: high ≥ 70, moderate 40–69, low < 40, none when not scored.

**Explanation.** Generated per dimension from its inputs: the band and score, how many measures had data, the two highest and the lowest measure with the records behind them ("7 of 12 sessions with an intention"), and how many inputs were not measured.

**Overall** = weighted mean of the dimensions with data. Attachment dimensions weigh least, because strong attachment, interest or identity is not in itself harm.
"High" additionally requires a control-related dimension (loss of control, unsuccessful attempts or difficulty disengaging) ≥ 50 **and** functional impairment ≥ 40; "Very high" requires ≥ 70 and ≥ 60. Otherwise the category is lowered one step at a time and the reason is recorded.

**Profile statement.** One descriptive sentence from the domain scores, using fixed rules (for example control ≥ 60 and impact ≥ 40; attachment ≥ 60 with control and impact < 40, which states that attachment alone is not a sign of a disorder).

**Progression rules** (Settings): at least `minCheckins` check-ins and `minObservedDays` recorded days in the window and at least `minDimensions` of 13 dimensions with data; at least `minDaysBetweenLevelChanges` days between changes; the overall score must clear a band boundary by `levelHysteresis` points. When a rule blocks a change, the previous category is kept and the reason is stored.

**Overall confidence** = mean of: the 13 dimension confidences (0 for unscored); check-ins ÷ (75% of window days), capped at 100%; recorded days ÷ window days; recent questionnaires ÷ 4. High ≥ 70, moderate 40–69, low < 40.

**Comparison with validated screening** (never an input). For the latest BPS, CSBD-19 and PPCS-18 result: records are "high" when loss of control, unsuccessful attempts or compulsive-pattern indicators ≥ 60 or functional impairment ≥ 60, and "low" when all of those control dimensions are < 40 and impairment is < 40 or missing. Positive screen + high records, or negative screen + low records = consistent; the opposite combinations = differs (with the likely reasons); otherwise mid-range. Results older than six months are flagged.

**Report** (stored with each estimate):

- **Warnings:** dimensions ≥ 60, with their confidence and their two strongest inputs as evidence.
- **Protective factors:**
  - non-attachment dimensions below 25;
  - at least 50% of ≥ 5 logged urges resisted or redirected;
  - at least 70% of ≥ 5 intended sessions kept within the intention;
  - average sleep at or above your minimum (over ≥ 5 nights);
  - schedule adherence ≥ 75% (over ≥ 10 h of planned time);
  - check-ins on ≥ 70% of days.
- **Changes:** per dimension against the previous saved estimate. A change of less than 5 points is "stable". Emotional, companionship and identity attachment are reported as higher or lower, never as better or worse.
- **Overall trend:** if consumption intensity is the only dimension that improved, the report says explicitly that lower consumption alone is not treated as overall improvement.
- **Missing information** (including low-confidence dimensions), **evidence from records**, **comparison with screening** and **next steps**, adapted to your goal mode. A professional is suggested only at High or Very high.

## Validated screening instruments (`instruments.ts`)

Kept strictly apart from the monitoring estimate. Items, response values, scoring and cut-offs were checked against the full text of the published articles. No answers are imputed: an incomplete questionnaire has no total.

| Instrument | Items and scale | Total | Cut-off | Reported accuracy | Source |
|---|---|---|---|---|---|
| Brief Pornography Screen (BPS) | 5 items, last 6 months; 0 never, 1 occasionally, 2 very often | sum, 0–10 | ≥ 4 "possible problematic pornography use" | sensitivity 58.4%, specificity 90.5% (treatment-seeking men vs controls) | Kraus et al. (2020), *J Behav Addict* 9(2), 259–271, doi:10.1556/2006.2020.00038, CC BY-NC 4.0 |
| Compulsive Sexual Behavior Disorder Scale (CSBD-19) | 19 items in 5 factors (control 3, salience 3, relapse 3, dissatisfaction 3, negative consequences 7); 1 totally disagree – 4 totally agree | sum, 19–76; factor sums shown descriptively | ≥ 50 "high risk of CSBD" | sensitivity 98.5%, specificity 99.1%, PPV 76.4% against a latent high-risk class in community samples | Bőthe et al. (2020), *J Behav Addict* 9(2), 247–258, doi:10.1556/2006.2020.00034, CC BY 4.0 |
| PPCS-18 (total entered from elsewhere) | 18 items, 1 never – 7 all the time (not reproduced in the app) | 18–126 | ≥ 76 | — | Bőthe et al. (2018), *J Sex Res* 55(3), 395–406, doi:10.1080/00224499.2017.1291798 |

Notes:

- CSBD-19 items are shown grouped by factor (Table 2 of the article); the published respondent instructions include a definition of "sex" (Appendix 2) that could not be reproduced verbatim, so the instruction text is the app's own and is labelled as such.
- PPCS-18 items are not reproduced because their full wording could not be verified from an openly accessible copy.
- Professional assessments are stored exactly as the user reports them and are never combined with any score.

## Goals (`goals.ts`)

A goal is evaluated only inside its active dates and only on recorded units.

| Goal | Unit | Kept when |
|---|---|---|
| Maximum session duration | session | duration ≤ target |
| Maximum daily consumption | consumption day | daily total ≤ target |
| Weekly minutes / weekly days | complete Mon–Sun week with ≥ 4 recorded days | total ≤ target |
| Non-consumption weekdays | recorded day on a chosen weekday | no session that day |
| Alternating days | consumption day | previous day had no session |
| Sleep protection | consumption day | no session that day ran past the protected time |
| Protected commitment | recorded day | no session flagged "postponed study/work" or "broke commitment", and no check-in reporting interference |
| Temporary break | recorded day during the break | no session that day |

**Success rate** = kept ÷ evaluated.

On Progress & trends, if consumption hours fell by more than 10% but urge intensity (+0.5), difficulty stopping (+0.5) or functional impact (+5) rose, a notice says that fewer hours alone is not the full picture.

## Reports (`report.ts`)

Each report covers its period plus the equally long previous period. It always shows:

- days in the period
- check-ins completed (count and %)
- days with any record

A warning appears when check-in coverage is under 70%, or when the previous period has less than half as many check-ins.

## AI analysis (optional)

The AI analysis runs only after you turn on consent in Settings and the server has an `ANTHROPIC_API_KEY`.

**What is sent:** aggregated statistics only, built by `src/lib/ai-summary.ts`:

- weekly totals and averages
- weekday totals
- trigger counts
- the orgasm/gooning comparison
- the control components
- goal results
- assessment scores with dates

Notes and other free text are never sent. The page shows the exact JSON before anything is sent.

## Routine planner (`src/lib/planner/`)

**Recurrence** (`recurrence.ts`):

- **Every day**: every date from the start date.
- **Weekdays**: Monday to Friday.
- **Weekends**: Saturday and Sunday.
- **Specific weekdays** (every N weeks): weeks counted from the Monday of the start date.
- **Every N days**: counted from the start date.

Exception dates are skipped. An end time at or before the start time ends the next day. Times are resolved in the series' own timezone.
Each occurrence is stored as a row (rule + date), created for the dates you view and at most 120 days ahead.
A changed occurrence becomes an exception that series edits leave alone. A deleted occurrence is hidden so it is not created again.

**Conflicts** (`conflicts.ts`):

- Protected activities are those in a protected category, those in the education, work, sleep or social groups, and anything with high or critical priority.
- **Overlap:** a planned session that overlaps a protected activity is a warning; any other overlap is a note.
- **Maximum duration:** if the session would only overlap when it runs to its maximum, that is also a warning.
- **Sleep left:** minutes from the session's end to the next target wake-up time (the same morning if it ends after midnight but before wake-up). Less than your minimum sleep is a warning, checked at the intended end and at the maximum.
- **Bedtime:** ending after your target bedtime is a note.

**Planned versus actual** (`summary.ts`):

- **Actual minutes** per status:
  - completed = actual duration, or the planned duration if none was entered;
  - partial = actual duration;
  - skipped or rescheduled = 0;
  - planned or in progress = unknown.
- **Unrecorded:** a block whose start has passed but still has the status "planned". It is listed separately and never counted as done or missed.
- **Adherence** = Σ min(actual, planned) ÷ Σ planned, over planned regular blocks marked completed, partial or skipped. Changes marked "unavoidable", rescheduled blocks and optional planned sessions are excluded.
- **Displaced time** combines two sources, counting each activity once:
  - minutes you marked as displaced by consumption (planned − actual);
  - minutes where a recorded session overlaps a planned activity that was not completed.
- **Planned versus actual consumption:** planned (optional) session time compared with recorded sessions. A linked planned block shows actual − intended minutes; sessions without a planned block are counted as not on the plan.
- **Weekly targets:** completed minutes ÷ target, for study (education + learning), work, household, exercise and any category with its own weekly target.
- **Sleep:** check-in sleep durations. Nights at or above your minimum are counted.
- **Reflections:** saving a daily or weekly reflection stores these totals with it, so later edits to the plan do not change what you reviewed.

## Routine and consumption analytics (`routine.ts`)

**Which days count:** only days with a record, meaning a check-in, a session, or a planned block with an outcome. Next-day measures come from the following day's check-in.

**Study minutes:** from the planner when that day has study blocks with an outcome, otherwise from the check-in. Optionally limited to one category.

**Associations** use Pearson's r. They need at least 7 days with both values, or 4 complete weeks / 4 assessments for the weekly and attachment comparisons.

| \|r\| | Wording |
|---|---|
| below 0.1 | no clear association |
| 0.1 to below 0.3 | weak |
| 0.3 to below 0.5 | moderate |
| 0.5 and above | strong |

**Group comparisons** use Welch's t-test with at least 5 days per group. They compare late-night session days (starting 22:00–05:00 or crossing midnight) with other days for next-day concentration and sleep quality, and gooning days with other days for next-day tiredness. A difference is called notable only when p < 0.05 and |d| ≥ 0.5.

Every result is described as an association in your records, never as a cause.

## Comparing dimensions on one chart

The "Compare dimensions" chart uses a single 0–100 scale:

- 0–10 ratings are multiplied by 10;
- percentages are shown as they are;
- hours are indexed to the highest value in the period (= 100).

There is never a second axis.

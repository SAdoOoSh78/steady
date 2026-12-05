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

## Self-assessment (`severity.ts`)

The window is the last *N* days (default 28). Questionnaires are used only if they're no older than the configured maximum age (default 45 days); the latest one is used. Each dimension is the **mean of its inputs that have data**, on a scale of 0–100.

| Dimension | Inputs |
|---|---|
| Consumption intensity | 50% × (consumption days ÷ recorded days × 100) + 50% × min(100, average minutes per recorded day ÷ ceiling × 100). Ceiling default 240 min. |
| Loss of control | 100 − control score; average difficulty stopping × 10; check-in difficulty resisting × 10 |
| Sexual preoccupation | Dependency preoccupation × 10; check-in thought frequency × 10; check-in intrusive-thought intensity × 10; check-in sexual urges × 10 |
| Emotional attachment | Emotional attachment score × 10 |
| Identity attachment | Identity attachment score × 10 |
| Psychological reliance | Emotional reliance, reward comparison and perceived need, each × 10 |
| Difficulty disengaging | Difficulty stopping × 10; % sessions where time was lost track of; % sessions over intended duration; post-session desire to continue × 10; desire to return × 10; check-in difficulty redirecting thoughts × 10 |
| Functional impairment | Overall functional impact |

**Overall score** = mean of the dimensions that have data.

**Level bands**:

| Level | Overall score |
|---|---|
| 1 | 0–19.9 |
| 2 | 20–39.9 |
| 3 | 40–59.9 |
| 4 | 60–79.9 |
| 5 | 80–100 |

**Gates.** The level-4 and level-5 descriptions centre on loss of control and interference with life:

- Level 4 also requires loss of control ≥ 50 **and** functional impairment ≥ 40.
- Level 5 requires loss of control ≥ 70 **and** functional impairment ≥ 60.

If a gate isn't met, the level drops by one and the reason is recorded.

**Progression rules** (all editable in Settings):

1. **Enough data.** At least `minCheckins` check-ins (default 7) and `minObservedDays` recorded days (default 14) in the window, and at least `minDimensions` dimensions with data (default 6). Otherwise the previous level is kept, or no level is assigned yet.
2. **Spacing.** A level can only change if the last change was at least `minDaysBetweenLevelChanges` days ago (default 14).
3. **Margin.** The overall score must be at least `levelHysteresis` points (default 3) past the band boundary.
4. **Reason.** Every saved assessment records its reason. A change lists the largest dimension movements (≥ 5 points).

History is never overwritten.

**Direction.** For loss of control, preoccupation, difficulty disengaging and functional impairment, a decrease is shown as moving towards your goals. For attachment and identity, changes are shown neutrally: they're never labelled as progress or decline.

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

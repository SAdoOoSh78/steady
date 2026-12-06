"use client";

import { ClientPage, type PageArgs } from "@/components/client-page";
import {
  getActivities, getCategories, getCheckins, getContext, getDependency, getEarliestDate, getEmotional, getFunctional, getGoals, getIdentity,
  getPreferences, getScreenings, getSessions, getSeverity, getUrges,
} from "@/lib/data";
import { instrumentLabel } from "@/lib/instruments";
import { addDays, bucketFor, bucketKeys, dateOfTimestamp, eachDay, formatDate, formatHours, formatMinutes, parseRange, RANGE_LABELS, rangeBounds, weekStart } from "@/lib/dates";
import { averageSeries, consumptionSeries, dashboardStats, durationDistribution } from "@/lib/analytics/consumption";
import { generateInsights } from "@/lib/analytics/insights";
import { assessmentSeries } from "@/lib/analytics/series";
import { computeControl } from "@/lib/analytics/control";
import { impactCategory, IMPACT_CATEGORY_LABEL } from "@/lib/analytics/questionnaire-scoring";
import { mean, round } from "@/lib/analytics/stats";
import { categoryOf, CATEGORY_NAME } from "@/lib/analytics/severity";
import { fromWall } from "@/lib/planner/recurrence";
import { summariseRoutine } from "@/lib/planner/summary";
import { fmt } from "@/components/page";
import { Dashboard, type CardDef, type ChartDef } from "./dashboard";
import { SERIES } from "@/lib/domain";

async function load({ searchParams }: PageArgs) {
  const { tz, today } = await getContext();
  const range = parseRange((await searchParams).range);
  const [sessions, checkins, urges, emotional, identity, dependency, functional, severity, earliest, goals, prefs, categories, screenings] = await Promise.all([
    getSessions(), getCheckins(), getUrges(), getEmotional(), getIdentity(), getDependency(), getFunctional(), getSeverity(), getEarliestDate(), getGoals(), getPreferences(), getCategories(), getScreenings(),
  ]);
  const lastScreen = screenings.rows.find((s) => s.kind !== "professional" && s.total != null) ?? null;
  const { start, end } = rangeBounds(range, today, earliest);
  const activities = await getActivities({ fromIso: fromWall(`${start}T00:00`, tz), toIso: fromWall(`${addDays(end, 1)}T00:00`, tz) });
  const bucket = bucketFor(start, end);
  const st = dashboardStats(sessions, checkins, today, start, end);
  const now = new Date().toISOString();

  const inR = <T extends { assessment_date: string }>(rows: T[]) => rows.filter((r) => r.assessment_date >= start && r.assessment_date <= end);
  const emoAvg = mean(inR(emotional).map((e) => Number(e.emotional_attachment_score)));
  const idAvg = mean(inR(identity).map((e) => Number(e.identity_attachment_score)));
  const lastEmo = emotional[0] ?? null, lastId = identity[0] ?? null, lastDep = dependency[0] ?? null, lastFun = functional[0] ?? null;
  const lastSev = severity.find((s) => s.overall_monitoring_level != null) ?? null;
  const control = computeControl(sessions, goals, start, end);
  const week = summariseRoutine({ activities, categories, sessions, checkins, prefs, tz, now }, weekStart(today), today);
  const rangeRoutine = summariseRoutine({ activities, categories, sessions, checkins, prefs, tz, now }, start, end);
  const reliance = lastDep ? round(mean([lastDep.emotional_reliance_score, lastDep.reward_comparison_score, lastDep.perceived_need_score].map(Number)), 1) : null;

  const cards: CardDef[] = [
    { key: "today", label: "Today", value: formatHours(st.minutesToday), sub: "consumption", href: `/sessions?date=${today}`, how: "Total duration of sessions recorded with today's date." },
    { key: "week", label: "This week", value: formatHours(st.minutesThisWeek), sub: `${st.sessionsThisWeek} sessions since Monday`, href: `/sessions?from=${weekStart(today)}&to=${today}`, how: "Sum of session durations from Monday to today." },
    { key: "month", label: "This month", value: formatHours(st.minutesThisMonth), sub: "consumption", href: `/sessions?from=${today.slice(0, 8)}01&to=${today}`, how: "Sum of session durations from the 1st of the month to today." },
    { key: "sessions", label: "Sessions", value: st.rangeSessions, sub: RANGE_LABELS[range], href: "/sessions", how: "Number of recorded sessions in the selected period." },
    { key: "avg", label: "Average session", value: formatMinutes(st.avgSessionMinutes), sub: RANGE_LABELS[range], href: "/sessions/analysis", how: "Mean duration of sessions in the selected period." },
    { key: "longest", label: "Longest session", value: formatMinutes(st.longestSession?.duration_minutes), sub: st.longestSession ? formatDate(st.longestSession.session_date) : "none recorded", href: st.longestSession ? `/sessions/view?id=${st.longestSession.id}` : undefined },
    { key: "orgasm", label: "Orgasm sessions", value: st.orgasmSessions, sub: RANGE_LABELS[range], href: "/sessions/analysis" },
    { key: "gooning", label: "Gooning (no orgasm)", value: st.goonSessions, sub: RANGE_LABELS[range], href: "/sessions/analysis" },
    { key: "urge", label: "Urge intensity", value: fmt(st.avgUrge, 1, "/10"), sub: `check-ins (${st.checkinsInRange} of ${st.daysInRange} days)`, href: "/urges", how: "Average 'sexual urges' rating in daily check-ins. Days without a check-in are left out, not counted as 0." },
    { key: "intrusive", label: "Intrusive thoughts", value: fmt(st.avgIntrusive, 1, "/10"), sub: "average intensity", href: "/urges", how: "Average intrusive-thought intensity in daily check-ins." },
    { key: "emotional", label: "Emotional attachment", value: fmt(emoAvg ?? (lastEmo ? Number(lastEmo.emotional_attachment_score) : null), 1, "/10"), sub: emoAvg != null ? "average in range" : lastEmo ? `last: ${formatDate(lastEmo.assessment_date)}` : "not assessed yet", href: "/attachment", how: "Average of all 15 emotional attachment items (0–10)." },
    { key: "identity", label: "Identity attachment", value: fmt(idAvg ?? (lastId ? Number(lastId.identity_attachment_score) : null), 1, "/10"), sub: idAvg != null ? "average in range" : lastId ? `last: ${formatDate(lastId.assessment_date)}` : "not assessed yet", href: "/identity", how: "Average of the 7 identity items (0–10)." },
    { key: "reliance", label: "Psychological reliance", value: fmt(reliance, 1, "/10"), sub: lastDep ? `last: ${formatDate(lastDep.assessment_date)}` : "not assessed yet", href: "/dependency", how: "Average of emotional reliance, reward comparison and perceived need from the latest dependency assessment." },
    { key: "stopping", label: "Difficulty stopping", value: fmt(st.avgDifficultyStopping, 1, "/10"), sub: "sessions average", href: "/control", how: "Average 'difficulty stopping' rating of sessions in the period." },
    { key: "control", label: "Personal control score", value: control.controlScore == null ? "—" : `${fmt(control.controlScore, 0)}/100`, sub: control.sessions ? `${control.exceededIntended} over intention` : "no sessions in range", href: "/control", how: "Average of: % within intended duration, % days within daily limit, % without a broken commitment, % planned. No sessions = no score." },
    { key: "functional", label: "Functional impact", value: lastFun?.overall_impact == null ? "—" : `${round(Number(lastFun.overall_impact), 0)}/100`, sub: lastFun ? IMPACT_CATEGORY_LABEL[impactCategory(Number(lastFun.overall_impact))!] : "not assessed yet", href: "/impact", how: "Average of the applicable domain scores (each = mean item × 10)." },
    { key: "severity", label: "Monitoring estimate", value: lastSev && categoryOf(lastSev) ? CATEGORY_NAME[categoryOf(lastSev)!] : "—", sub: lastSev ? `${formatDate(lastSev.assessment_date)} · ${lastSev.confidence ?? "—"} confidence` : "needs more data", href: "/assessment", how: "The latest saved personal monitoring estimate (the app's own formula). Not a validated instrument and not a diagnosis." },
    { key: "screening", label: "Validated screening", value: lastScreen ? `${instrumentLabel(lastScreen.instrument)} ${round(Number(lastScreen.total), 0)}` : "—", sub: lastScreen ? `${lastScreen.positive == null ? "no cut-off" : lastScreen.positive ? "at or above cut-off" : "below cut-off"} · ${formatDate(lastScreen.completed_on)}` : "not completed yet", href: "/assessment/screening", how: "Latest result of a published screening questionnaire (BPS, CSBD-19 or one entered from elsewhere). A screening result, not a diagnosis." },
    { key: "adherence", label: "Schedule adherence (week)", value: week.adherence == null ? "—" : `${week.adherence}%`, sub: week.counts.unrecorded ? `${week.counts.unrecorded} block(s) without a status` : `${formatHours(week.completedTotal)} done of ${formatHours(week.plannedTotal)}`, href: "/planner/week", how: "Minutes done (capped at plan) ÷ planned minutes of blocks with a recorded outcome; unavoidable changes excluded." },
    { key: "planned", label: "Planned vs actual (week)", value: `${formatHours(week.consumption.actualMinutes)} / ${formatHours(week.consumption.plannedMinutes)}`, sub: `${week.consumption.unplannedSessions} unplanned session(s)`, href: "/planner/week", how: "Recorded consumption this week compared with planned (optional) session time in the planner." },
    { key: "sleep", label: "Sleep", value: st.avgSleepMinutes == null ? "—" : formatHours(st.avgSleepMinutes), sub: "average per night (check-ins)", href: "/checkin" },
  ];

  const typeSeries = [
    { key: "orgasmHours", label: "Orgasm", color: SERIES[1] },
    { key: "goonHours", label: "Gooning", color: SERIES[2] },
    { key: "otherHours", label: "Other", color: SERIES[3] },
  ];
  const sessionsInRange = sessions.filter((s) => s.session_date >= start && s.session_date <= end);
  const urgeEventsByDate = urges.map((u) => ({ date: dateOfTimestamp(u.occurred_at, tz), intensity: u.intensity }));
  const urgeCheckin = averageSeries(checkins, (c) => c.checkin_date, { checkin: (c) => c.urge_score }, start, end, bucket);
  const urgeEvents = averageSeries(urgeEventsByDate, (u) => u.date, { events: (u) => u.intensity }, start, end, bucket);
  const daysInRange = eachDay(start, end).length;
  const urgeSeries = (g: "day" | "week") => {
    const a = averageSeries(checkins, (c) => c.checkin_date, { checkin: (c) => c.urge_score }, start, end, g);
    const b = averageSeries(urgeEventsByDate, (u) => u.date, { events: (u) => u.intensity }, start, end, g);
    return a.map((p, i) => ({ ...p, events: b[i].events }));
  };
  const thoughtSeries = (g: typeof bucket) => averageSeries(checkins, (c) => c.checkin_date, { intensity: (c) => c.intrusive_thought_score, frequency: (c) => c.thought_frequency }, start, end, g);
  const sessionsByType = (t: string) => sessionsInRange.filter((s) => s.session_type === t);
  const controlWeekly = bucketKeys(start, end, "week").map((w) => ({ key: w, label: formatDate(w, "d MMM"), score: computeControl(sessions, goals, w, addDays(w, 6)).controlScore }));
  const plannedActual = eachDay(start, end).map((d) => {
    const day = summariseRoutine({ activities, categories, sessions, checkins: [], prefs, tz, now }, d, d);
    return { key: d, label: formatDate(d, "d MMM"), planned: day.consumption.plannedMinutes ? round(day.consumption.plannedMinutes / 60, 2) : null, actual: round(day.consumption.actualMinutes / 60, 2) };
  });

  const charts: ChartDef[] = [
    { key: "consumption", title: "Consumption hours", kind: "bar", stacked: true, unit: "h", series: typeSeries, data: consumptionSeries(sessions, start, end, bucket), defaultGranularity: bucket,
      variants: { day: consumptionSeries(sessions, start, end, "day"), week: consumptionSeries(sessions, start, end, "week"), month: consumptionSeries(sessions, start, end, "month") }, clickToSessions: true },
    { key: "planned", title: "Planned versus actual consumption", description: "Hours per day: planned (optional) sessions in the planner vs recorded sessions. No plan = gap.", kind: "bar", unit: "h", data: plannedActual, series: [{ key: "planned", label: "Planned", color: SERIES[7] }, { key: "actual", label: "Actual", color: SERIES[2] }], clickToSessions: true, gran: "day" },
    { key: "distribution", title: "Session duration distribution", kind: "bar", stacked: true, xLabel: "Duration", data: durationDistribution(sessionsInRange), series: [{ key: "orgasm", label: "Orgasm", color: SERIES[1] }, { key: "gooning", label: "Gooning", color: SERIES[2] }, { key: "other", label: "Other", color: SERIES[3] }] },
    { key: "types", title: "Orgasm versus gooning", description: "Sessions and hours by type.", kind: "bar", xLabel: "Type", data: ["orgasm", "gooning", "other"].map((t) => ({ label: t === "orgasm" ? "Orgasm" : t === "gooning" ? "Gooning" : "Other", sessions: sessionsByType(t).length, hours: round(sessionsByType(t).reduce((a, s) => a + s.duration_minutes, 0) / 60, 1) })), series: [{ key: "sessions", label: "Sessions", color: SERIES[1] }, { key: "hours", label: "Hours", color: SERIES[2] }] },
    { key: "urges", title: "Urge intensity", description: "Check-in rating and the average of logged urge events (averages per period).", yMax: 10, data: urgeCheckin.map((p, i) => ({ ...p, events: urgeEvents[i].events })), series: [{ key: "checkin", label: "Check-in", color: SERIES[1] }, { key: "events", label: "Urge events", color: SERIES[2] }], clickToSessions: true, gran: bucket,
      variants: bucket === "day" ? { day: urgeSeries("day"), week: urgeSeries("week") } : undefined, defaultGranularity: bucket === "day" ? (daysInRange > 21 ? "week" : "day") : undefined },
    { key: "thoughts", title: "Intrusive thoughts", description: "Averages per period from the daily check-in.", yMax: 10, data: thoughtSeries(bucket), series: [{ key: "intensity", label: "Intensity", color: SERIES[1] }, { key: "frequency", label: "Frequency", color: SERIES[2] }],
      variants: bucket === "day" ? { day: thoughtSeries("day"), week: thoughtSeries("week") } : undefined, defaultGranularity: bucket === "day" ? (daysInRange > 21 ? "week" : "day") : undefined },
    { key: "emotional", title: "Emotional attachment", description: "One point per assessment.", yMax: 10, xLabel: "Assessment", data: assessmentSeries(emotional, { score: (e) => e.emotional_attachment_score, companionship: (e) => e.companionship_score }, start, end), series: [{ key: "score", label: "Overall", color: SERIES[1] }, { key: "companionship", label: "Companionship", color: SERIES[2] }], emptyText: "No emotional attachment assessment in this period." },
    { key: "identity", title: "Identity attachment", description: "One point per assessment.", yMax: 10, xLabel: "Assessment", data: assessmentSeries(identity, { score: (e) => e.identity_attachment_score }, start, end), series: [{ key: "score", label: "Identity attachment", color: SERIES[1] }], emptyText: "No identity assessment in this period." },
    { key: "dependency", title: "Dependency indicators", description: "Four separate dimensions, one point per assessment.", yMax: 10, xLabel: "Assessment", data: assessmentSeries(dependency, { preoccupation: (d) => d.preoccupation_score, reliance: (d) => d.emotional_reliance_score, reward: (d) => d.reward_comparison_score, need: (d) => d.perceived_need_score }, start, end), series: [{ key: "preoccupation", label: "Preoccupation", color: SERIES[1] }, { key: "reliance", label: "Emotional reliance", color: SERIES[2] }, { key: "reward", label: "Reward comparison", color: SERIES[3] }, { key: "need", label: "Perceived need", color: SERIES[4] }], emptyText: "No dependency assessment in this period." },
    { key: "control", title: "Loss of control", description: "Personal control score per week (higher = more control). Weeks without sessions have no score.", yMax: 100, xLabel: "Week of", data: controlWeekly, series: [{ key: "score", label: "Control score", color: SERIES[1] }], clickToSessions: true, gran: "week" },
    { key: "functional", title: "Functional impact", description: "One point per assessment.", yMax: 100, xLabel: "Assessment", data: assessmentSeries(functional, { overall: (f) => f.overall_impact, sleep: (f) => f.sleep_impact, education: (f) => f.education_impact }, start, end), series: [{ key: "overall", label: "Overall", color: SERIES[1] }, { key: "sleep", label: "Sleep", color: SERIES[2] }, { key: "education", label: "Education", color: SERIES[3] }], emptyText: "No functional impact assessment in this period." },
  ];

  const initialMissing = [
    !emotional.length && { href: "/attachment/new", label: "Emotional attachment" },
    !identity.length && { href: "/identity/new", label: "Identity attachment" },
    !dependency.length && { href: "/dependency/new", label: "Dependency" },
    !functional.length && { href: "/impact/new", label: "Functional impact" },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <Dashboard
      range={range} start={start} end={end} cards={cards} charts={charts} hidden={prefs.dashboard_hidden}
      insights={generateInsights({ sessions, checkins, emotional, start, end })}
      todayCheckin={checkins.some((c) => c.checkin_date === today)} initialMissing={initialMissing}
      routine={{ unrecorded: rangeRoutine.counts.unrecorded, displaced: rangeRoutine.displacedMinutes }}
    />
  );
}

export default function Page() {
  return <ClientPage load={load} title={"Dashboard"} />;
}

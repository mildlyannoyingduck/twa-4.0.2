import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileBarChart2,
  Flame,
  Gem,
  History,
  Lock,
  PlaySquare,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  memo,
  PointerEvent as ReactPointerEvent,
  TouchEvent as ReactTouchEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getSlotCheckStyle,
  getSlotGlassClass,
  getSlotVisualMeta,
  isSchoolSlot,
  SCHOOL_VISUAL_META,
  SUBJECT_GLASS_CARD,
  SUBJECT_META,
  SUGGEST_SESSION_CHIPS,
} from '../data/previewData';
import {
  ActiveLockInfo,
  AppearanceStudioConfig,
  DayCompletionLog,
  FridayAnchor,
  FridayWeekOverrides,
  MissedCategory,
  MissedLessonItem,
  PaperEntry,
  ProgressionState,
  SlotCategory,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
  WeekPerformance,
} from '../types';
import {
  addDaysISO,
  diffDaysISO,
  formatDeadlineRelative,
  formatFullDateLabel,
  formatShortDateISO,
  formatWeekRange,
  getDayOfWeek,
  getMondayOfWeek,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
  toISODate,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  ACCENT_PRESETS,
  computeMissedItemReward,
  computeSlotReward,
  computeTaskReward,
  isAbilityActive,
  isFocusRushActive,
  resolveEffectiveStudio,
  RING_SKINS,
} from '../utils/progressionEngine';
import {
  FridayWeekResolver,
  getActiveSlotsForWeek,
  isSlotActiveOnDate,
  SuggestedWeeklyTaskPlan,
  suggestLeastSelfStudyFocus,
} from '../utils/schedulerEngine';
import {
  computeDailyGrindDuel,
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  StudyGradeLetter,
} from '../utils/studyGrades';
import {
  formatDuration,
  formatTime12h,
  getDurationMinutes,
  getExamCountdown,
  toMinutes,
} from '../utils/timeUtils';
import { CrystalHourglassIcon, CrystalWandIcon } from './CrystalIcons';
import { CrystalSheet, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

interface DayViewProps {
  todayISO?: string;
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems?: MissedLessonItem[];
  papers?: PaperEntry[];
  dailyLogs: Record<string, DayCompletionLog>;
  activeLock: ActiveLockInfo;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  unitCoveredMap?: Record<string, boolean>;
  progression: ProgressionState;
  studio: AppearanceStudioConfig;
  pendingMissedCount?: number;
  unreviewedPapersCount?: number;
  onToggleSlotComplete: (dateISO: string, slotId: string) => void;
  onMarkSlotIncomplete: (dateISO: string, slotId: string, partialMinutes: number) => void;
  onToggleTaskComplete?: (taskId: string) => void;
  onToggleMissedCovered?: (missedId: string) => void;
  onQuickAddSlot?: (slot: TimetableSlot) => void;
  onQuickAddTask?: (task: StudyTask) => void;
  onQuickAddMissed?: (item: MissedLessonItem) => void;
  onOpenBlockerPreview: () => void;
  onOpenAbilities: () => void;
  onOpenExamCountdown?: () => void;
  onOpenWeeklyFocusSuggest?: () => void;
  onAcceptWeeklyFocusPlan?: (plan: SuggestedWeeklyTaskPlan, durationMins: number) => void;
  onGoToTimetable: () => void;
  onOpenPlannerForTask?: (taskId: string) => void;
  onOpenPlanner?: () => void;
  onOpenMissedPage?: () => void;
  onOpenPapers?: () => void;
  onOpenAutoPlanDay?: () => void;
}

const SUBJECT_CHECK_STYLE: Record<SubjectId, { checked: string; unchecked: string }> = {
  biology: {
    checked: 'border-emerald-500 bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.42)]',
    unchecked: 'border-emerald-600/55 bg-emerald-500/10 dark:border-emerald-400/55',
  },
  physics: {
    checked: 'border-amber-500 bg-amber-500 text-white shadow-[0_0_12px_rgba(245,158,11,0.42)]',
    unchecked: 'border-amber-600/55 bg-amber-500/10 dark:border-amber-400/55',
  },
  chemistry: {
    checked: 'border-sky-500 bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.44)]',
    unchecked: 'border-sky-600/55 bg-sky-500/10 dark:border-cyan-400/55',
  },
};

type QuickAddKind = 'task' | 'slot' | 'missed';

function getTimeGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour >= 4 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 22) return 'Good Evening';
  return 'Late Night Focus';
}

interface DayTelemetryResult {
  dateISO: string;
  totalSlots: number;
  doneSlots: number;
  plannedMins: number;
  slotStudiedMins: number;
  bonusPaperMins: number;
  studiedMins: number;
  classStudiedMins: number;
  selfStudiedMins: number;
  schoolStudiedMins: number;
  completionPct: number;
  perSubject: Record<SubjectId, { planned: number; done: number }>;
  topSubject: SubjectId;
  xpDelta: number;
  hasActivity: boolean;
}

function buildXpByDateMap(progression: ProgressionState): Map<string, number> {
  const historyMap = new Map<string, number>();
  for (const entry of progression.history) {
    if (entry.tone === 'shop') continue;
    const d = toISODate(new Date(entry.timestampMs));
    historyMap.set(d, (historyMap.get(d) ?? 0) + entry.deltaXp);
  }
  const checkInMap = new Map<string, number>();
  for (const ci of Object.values(progression.checkIns)) {
    checkInMap.set(ci.dateISO, (checkInMap.get(ci.dateISO) ?? 0) + ci.xpDelta);
  }
  const merged = new Map<string, number>(checkInMap);
  for (const [d, val] of historyMap.entries()) {
    merged.set(d, val);
  }
  return merged;
}

function computeDayTelemetry(
  dateISO: string,
  slots: TimetableSlot[],
  dailyLogs: Record<string, DayCompletionLog>,
  papers: PaperEntry[],
  resolver: FridayWeekResolver,
  xpByDateMap: Map<string, number>,
): DayTelemetryResult {
  const dow = getDayOfWeek(parseISODateLocal(dateISO));
  const daySlots = slots.filter((s) =>
    s.specificDateISO ? s.specificDateISO === dateISO : s.day === dow && isSlotActiveOnDate(s, resolver, dateISO),
  );

  const log = dailyLogs[dateISO];
  const doneIds = log?.completedSlotIds ?? [];
  const incIds = log?.incompleteSlotIds ?? [];
  const loggedMap = log?.loggedMinutesBySlot ?? {};

  let totalSlots = 0;
  let doneSlots = 0;
  let plannedMins = 0;
  let slotStudiedMins = 0;
  let classStudiedMins = 0;
  let selfStudiedMins = 0;
  let schoolStudiedMins = 0;
  let bonusPaperMins = 0;

  const perSubject: Record<SubjectId, { planned: number; done: number }> = {
    biology: { planned: 0, done: 0 },
    physics: { planned: 0, done: 0 },
    chemistry: { planned: 0, done: 0 },
  };

  const completedPaperSubjects = new Set<SubjectId>();

  for (const s of daySlots) {
    const dur = getDurationMinutes(s.startTime, s.endTime);
    const school = isSchoolSlot(s);
    totalSlots += 1;
    plannedMins += dur;
    if (!school) {
      perSubject[s.subject].planned += dur;
    }

    let credited = 0;
    if (doneIds.includes(s.id)) {
      doneSlots += 1;
      credited = dur;
      if (
        !school &&
        (s.classPresetId?.includes('paper') || s.title.toLowerCase().includes('paper'))
      ) {
        completedPaperSubjects.add(s.subject);
      }
    } else if (incIds.includes(s.id) && loggedMap[s.id]) {
      credited = loggedMap[s.id];
    }

    if (credited > 0) {
      slotStudiedMins += credited;
      if (school) {
        schoolStudiedMins += credited;
      } else {
        perSubject[s.subject].done += credited;
        if (s.category === 'class') classStudiedMins += credited;
        else selfStudiedMins += credited;
      }
    }
  }

  // Credit unscheduled Past Papers logged on this date without double-counting completed Paper classes
  for (const p of papers) {
    if (p.date !== dateISO) continue;
    if (completedPaperSubjects.has(p.subject)) continue;
    const est = p.format === 'both' ? 90 : 45;
    bonusPaperMins += est;
    selfStudiedMins += est;
    perSubject[p.subject].done += est;
  }

  const studiedMins = slotStudiedMins + bonusPaperMins;
  const completionPct =
    plannedMins > 0
      ? Math.min(100, Math.round((slotStudiedMins / plannedMins) * 100))
      : studiedMins > 0
        ? 100
        : 0;

  let topSubject: SubjectId = 'biology';
  let topScore = -1;
  for (const subj of ['biology', 'physics', 'chemistry'] as SubjectId[]) {
    const score = perSubject[subj].done > 0 ? perSubject[subj].done : perSubject[subj].planned;
    if (score > topScore) {
      topScore = score;
      topSubject = subj;
    }
  }

  const xpDelta = xpByDateMap.get(dateISO) ?? 0;

  return {
    dateISO,
    totalSlots,
    doneSlots,
    plannedMins,
    slotStudiedMins,
    bonusPaperMins,
    studiedMins,
    classStudiedMins,
    selfStudiedMins,
    schoolStudiedMins,
    completionPct,
    perSubject,
    topSubject,
    xpDelta,
    hasActivity: studiedMins > 0 || plannedMins > 0 || xpDelta !== 0,
  };
}

export const DayView = memo(function DayView({
  todayISO: todayISOProp,
  slots,
  tasks,
  missedItems = [],
  papers = [],
  dailyLogs,
  activeLock,
  fridayAnchor,
  fridayOverrides,
  unitCoveredMap = {},
  progression,
  studio,
  pendingMissedCount = 0,
  unreviewedPapersCount = 0,
  onToggleSlotComplete,
  onMarkSlotIncomplete,
  onToggleTaskComplete,
  onToggleMissedCovered,
  onQuickAddSlot,
  onQuickAddTask,
  onQuickAddMissed,
  onOpenBlockerPreview,
  onOpenAbilities,
  onOpenExamCountdown,
  onOpenWeeklyFocusSuggest,
  onAcceptWeeklyFocusPlan,
  onGoToTimetable,
  onOpenPlannerForTask,
  onOpenPlanner,
  onOpenMissedPage,
  onOpenPapers,
  onOpenAutoPlanDay,
}: DayViewProps) {
  const [clockTickMs, setClockTickMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setClockTickMs(Date.now());
    }, 30_000);
    const onVisible = () => {
      if (!document.hidden) setClockTickMs(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const now = new Date(clockTickMs);
  const todayISO = todayISOProp ?? getTodayISO(now);
  const tomorrowISO = useMemo(() => addDaysISO(todayISO, 1), [todayISO]);
  const currentMinuteOfDay = now.getHours() * 60 + now.getMinutes();

  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [rewardPop, setRewardPop] = useState<{ id: string; text: string } | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [deckMode, setDeckMode] = useState<'today' | 'deadlines'>('today');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<'weeks' | 'days'>('weeks');
  const analysisContainerRef = useRef<HTMLDivElement>(null);
  const analysisTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const analysisSwipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const deckContainerRef = useRef<HTMLDivElement>(null);
  const deckTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const deckSwipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [partialModalSlot, setPartialModalSlot] = useState<TimetableSlot | null>(null);
  const [partialMinsInput, setPartialMinsInput] = useState<number>(30);

  // Quick-Add Modal State
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickKind, setQuickKind] = useState<QuickAddKind>('task');
  const [qaSubject, setQaSubject] = useState<SubjectId>('biology');
  const [qaTitle, setQaTitle] = useState('');
  const [qaDeadline, setQaDeadline] = useState(tomorrowISO);
  const [qaImportance, setQaImportance] = useState<TaskImportance>('high');
  const [qaEstMins, setQaEstMins] = useState(45);
  const [qaMissedCat, setQaMissedCat] = useState<MissedCategory>('recording');
  const [qaSlotDate, setQaSlotDate] = useState(todayISO);
  const [qaSlotCat, setQaSlotCat] = useState<SlotCategory>('self-study');
  const [qaIsSchool, setQaIsSchool] = useState(false);
  const [qaStart, setQaStart] = useState('18:00');
  const [qaEnd, setQaEnd] = useState('19:00');
  const [qaAutoBlock, setQaAutoBlock] = useState(true);
  const [qaClockTarget, setQaClockTarget] = useState<'start' | 'end' | null>(null);

  const effectiveStudio = useMemo(
    () => resolveEffectiveStudio(studio, progression.currentLeague, progression),
    [studio, progression],
  );
  const activeAccent = useMemo(
    () => ACCENT_PRESETS.find((a) => a.id === effectiveStudio.accentPreset) ?? ACCENT_PRESETS[0],
    [effectiveStudio.accentPreset],
  );
  const activeRingSkin = useMemo(
    () => RING_SKINS.find((r) => r.id === effectiveStudio.ringSkin) ?? RING_SKINS[0],
    [effectiveStudio.ringSkin],
  );
  const ringStops = useMemo(
    () =>
      effectiveStudio.ringSkin === 'classic'
        ? {
            stop1: activeAccent.primaryHex,
            stop2: activeAccent.secondaryHex,
            stop3: '#34D399',
          }
        : {
            stop1: activeRingSkin.stop1,
            stop2: activeRingSkin.stop2,
            stop3: activeRingSkin.stop3,
          },
    [effectiveStudio.ringSkin, activeAccent, activeRingSkin],
  );
  const rushLive = isFocusRushActive(progression);
  const balanceRadarActive = isAbilityActive(progression, 'subject_balance_radar');

  const { rewardedTaskIds, rewardedMissedIds } = useMemo(() => {
    const doneSlotIds = new Set<string>();
    for (const log of Object.values(dailyLogs)) {
      for (const sid of log.completedSlotIds) doneSlotIds.add(sid);
    }
    const taskIds = new Set<string>();
    const mIds = new Set<string>();
    for (const s of slots) {
      if (!doneSlotIds.has(s.id)) continue;
      if (s.linkedTaskId) taskIds.add(s.linkedTaskId);
      if (s.linkedMissedId) mIds.add(s.linkedMissedId);
    }
    return { rewardedTaskIds: taskIds, rewardedMissedIds: mIds };
  }, [dailyLogs, slots]);

  const weeklySelfStudyFocus = useMemo(
    () =>
      suggestLeastSelfStudyFocus({
        slots,
        tasks,
        missedItems,
        papers,
        unitCoveredMap,
        fridayAnchor,
        fridayOverrides,
      }),
    [slots, tasks, missedItems, papers, unitCoveredMap, fridayAnchor, fridayOverrides],
  );

  const currentWeekDays = useMemo(
    () => getWeekDaysForOffset(0, parseISODateLocal(todayISO)),
    [todayISO],
  );
  const nextWeekDays = useMemo(
    () => getWeekDaysForOffset(1, parseISODateLocal(todayISO)),
    [todayISO],
  );

  const resolverArg = useMemo(
    () =>
      fridayAnchor
        ? { anchor: fridayAnchor, overrides: fridayOverrides }
        : ('bio-week' as const),
    [fridayAnchor, fridayOverrides],
  );

  const currentWeekData = useMemo(
    () => getActiveSlotsForWeek(slots, currentWeekDays, resolverArg),
    [slots, currentWeekDays, resolverArg],
  );
  const nextWeekData = useMemo(
    () => getActiveSlotsForWeek(slots, nextWeekDays, resolverArg),
    [slots, nextWeekDays, resolverArg],
  );

  const todayInfo = useMemo(
    () => currentWeekDays.find((d) => d.dateISO === todayISO) ?? currentWeekDays[0],
    [currentWeekDays, todayISO],
  );
  const todaySlots = useMemo(
    () => currentWeekData.slotsByDay[todayInfo.day] ?? [],
    [currentWeekData, todayInfo.day],
  );

  const todayLog = dailyLogs[todayISO];
  const todayCompletedIds = todayLog?.completedSlotIds ?? [];
  const todayIncompleteIds = todayLog?.incompleteSlotIds ?? [];
  const todayLoggedBySlot = todayLog?.loggedMinutesBySlot ?? {};

  // Weekly Completion % & Study Time This Week
  const currentWeekTelemetry = useMemo(() => {
    let totalSlots = 0;
    let doneSlots = 0;
    let plannedMins = 0;
    let studiedMins = 0;
    let classStudiedMins = 0;
    let selfStudiedMins = 0;
    let schoolStudiedMins = 0;

    const perSubject: Record<SubjectId, { planned: number; done: number }> = {
      biology: { planned: 0, done: 0 },
      physics: { planned: 0, done: 0 },
      chemistry: { planned: 0, done: 0 },
    };

    for (const wd of currentWeekDays) {
      const list = currentWeekData.slotsByDay[wd.day] ?? [];
      const log = dailyLogs[wd.dateISO];
      const doneIds = log?.completedSlotIds ?? [];
      const incIds = log?.incompleteSlotIds ?? [];
      const loggedMap = log?.loggedMinutesBySlot ?? {};

      for (const s of list) {
        const dur = getDurationMinutes(s.startTime, s.endTime);
        const school = isSchoolSlot(s);
        totalSlots += 1;
        plannedMins += dur;
        if (!school) {
          perSubject[s.subject].planned += dur;
        }

        let credited = 0;
        if (doneIds.includes(s.id)) {
          doneSlots += 1;
          credited = dur;
        } else if (incIds.includes(s.id) && loggedMap[s.id]) {
          credited = loggedMap[s.id];
        }

        if (credited > 0) {
          studiedMins += credited;
          if (school) {
            schoolStudiedMins += credited;
          } else {
            perSubject[s.subject].done += credited;
            if (s.category === 'class') classStudiedMins += credited;
            else selfStudiedMins += credited;
          }
        }
      }
    }

    const completionPct =
      plannedMins > 0
        ? Math.min(100, Math.round((studiedMins / plannedMins) * 100))
        : totalSlots > 0
          ? Math.round((doneSlots / totalSlots) * 100)
          : 0;

    let topSubject: SubjectId = 'biology';
    let topScore = -1;
    let weakestSubject: SubjectId = 'chemistry';
    let weakestMins = Number.MAX_SAFE_INTEGER;
    for (const subj of ['biology', 'physics', 'chemistry'] as SubjectId[]) {
      const score = perSubject[subj].done > 0 ? perSubject[subj].done : perSubject[subj].planned;
      if (score > topScore) {
        topScore = score;
        topSubject = subj;
      }
      if (perSubject[subj].planned < weakestMins) {
        weakestMins = perSubject[subj].planned;
        weakestSubject = subj;
      }
    }

    const subjectPlannedTotal =
      perSubject.biology.planned + perSubject.physics.planned + perSubject.chemistry.planned;
    const bioShare =
      subjectPlannedTotal > 0 ? Math.round((perSubject.biology.planned / subjectPlannedTotal) * 100) : 33;
    const phyShare =
      subjectPlannedTotal > 0 ? Math.round((perSubject.physics.planned / subjectPlannedTotal) * 100) : 33;
    const chemShare = Math.max(0, 100 - bioShare - phyShare);

    return {
      totalSlots,
      doneSlots,
      plannedMins,
      studiedMins,
      classStudiedMins,
      selfStudiedMins,
      schoolStudiedMins,
      completionPct,
      perSubject,
      topSubject,
      weakestSubject,
      shares: { biology: bioShare, physics: phyShare, chemistry: chemShare },
    };
  }, [currentWeekDays, currentWeekData, dailyLogs]);

  // Live / Next Session Spotlight (Today)
  const todaySpotlight = useMemo(() => {
    const activeNow = todaySlots.find((s) => {
      const start = toMinutes(s.startTime);
      const end = s.endTime === '00:00' && start > 0 ? 1440 : toMinutes(s.endTime);
      return currentMinuteOfDay >= start && currentMinuteOfDay < end;
    });
    if (activeNow) {
      const start = toMinutes(activeNow.startTime);
      const end =
        activeNow.endTime === '00:00' && start > 0 ? 1440 : toMinutes(activeNow.endTime);
      const total = Math.max(1, end - start);
      return {
        kind: 'live' as const,
        slot: activeNow,
        elapsedPct: Math.min(100, Math.max(2, Math.round(((currentMinuteOfDay - start) / total) * 100))),
        minsRemaining: end - currentMinuteOfDay,
      };
    }

    const nextUp = todaySlots.find((s) => toMinutes(s.startTime) > currentMinuteOfDay);
    if (nextUp) {
      return {
        kind: 'next' as const,
        slot: nextUp,
        elapsedPct: 0,
        minsRemaining: toMinutes(nextUp.startTime) - currentMinuteOfDay,
      };
    }
    return null;
  }, [todaySlots, currentMinuteOfDay]);

  // Upcoming Classes Today & Tomorrow
  const upcomingClasses = useMemo(() => {
    const result: {
      slot: TimetableSlot;
      dateISO: string;
      dayLabel: string;
      isDone: boolean;
    }[] = [];

    for (const s of todaySlots) {
      if (s.category !== 'class') continue;
      const start = toMinutes(s.startTime);
      const end = s.endTime === '00:00' && start > 0 ? 1440 : toMinutes(s.endTime);
      if (end <= currentMinuteOfDay) continue;
      result.push({
        slot: s,
        dateISO: todayISO,
        dayLabel: 'Today',
        isDone: todayCompletedIds.includes(s.id),
      });
    }

    const tomorrowInCurr = currentWeekDays.some((d) => d.dateISO === tomorrowISO);
    const tomorrowDow = getDayOfWeek(parseISODateLocal(tomorrowISO));
    const tomorrowSlots = tomorrowInCurr
      ? currentWeekData.slotsByDay[tomorrowDow] ?? []
      : nextWeekData.slotsByDay[tomorrowDow] ?? [];
    const tomorrowDoneIds = dailyLogs[tomorrowISO]?.completedSlotIds ?? [];

    for (const s of tomorrowSlots) {
      if (s.category !== 'class') continue;
      result.push({
        slot: s,
        dateISO: tomorrowISO,
        dayLabel: `Tomorrow (${tomorrowDow})`,
        isDone: tomorrowDoneIds.includes(s.id),
      });
    }

    return result.slice(0, 5);
  }, [
    todaySlots,
    currentMinuteOfDay,
    todayISO,
    todayCompletedIds,
    currentWeekDays,
    nextWeekDays.length,
    tomorrowISO,
    currentWeekData,
    nextWeekData,
    dailyLogs,
  ]);

  const todayRemainingSlots = useMemo(
    () => todaySlots.filter((s) => !todayCompletedIds.includes(s.id)),
    [todaySlots, todayCompletedIds],
  );

  const scheduledTaskIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of slots) {
      if (s.linkedTaskId) ids.add(s.linkedTaskId);
    }
    return ids;
  }, [slots]);

  const activeTasksSorted = useMemo(() => {
    const rank: Record<TaskImportance, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    return [...tasks]
      .filter((t) => {
        if (t.status === 'active') {
          const dueTodayOrOverdue = Boolean(t.deadlineISO && t.deadlineISO <= todayISO);
          const createdTodayUnscheduled =
            !scheduledTaskIds.has(t.id) && t.createdAtISO === todayISO;
          return dueTodayOrOverdue || createdTodayUnscheduled;
        }
        return Boolean(t.deadlineISO === todayISO || t.createdAtISO === todayISO);
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        const aDueToday = a.deadlineISO && a.deadlineISO <= todayISO ? 0 : 1;
        const bDueToday = b.deadlineISO && b.deadlineISO <= todayISO ? 0 : 1;
        if (aDueToday !== bDueToday) return aDueToday - bDueToday;
        const ra = rank[a.importance ?? 'medium'];
        const rb = rank[b.importance ?? 'medium'];
        return ra !== rb ? ra - rb : a.order - b.order;
      });
  }, [tasks, todayISO, scheduledTaskIds]);

  const upcomingDeadlines = useMemo(() => {
    type DeadlineEntry = {
      id: string;
      kind: 'task' | 'review' | 'missed';
      title: string;
      subject: SubjectId;
      deadlineISO: string;
      relativeLabel: string;
      isOverdue: boolean;
      isDueToday: boolean;
      badgeLabel: string;
    };

    const list: DeadlineEntry[] = [];
    for (const t of tasks) {
      if (t.status !== 'active' || !t.deadlineISO) continue;
      const diff = diffDaysISO(todayISO, t.deadlineISO);
      list.push({
        id: t.id,
        kind: t.kind === 'paper-review' ? 'review' : 'task',
        title: t.title,
        subject: t.subject,
        deadlineISO: t.deadlineISO,
        relativeLabel: formatDeadlineRelative(t.deadlineISO, todayISO) ?? t.deadlineISO,
        isOverdue: diff < 0,
        isDueToday: diff === 0,
        badgeLabel: t.kind === 'paper-review' ? 'Paper Review' : 'Task',
      });
    }

    for (const m of missedItems) {
      if (m.status !== 'active' || !m.deadlineISO) continue;
      const diff = diffDaysISO(todayISO, m.deadlineISO);
      list.push({
        id: m.id,
        kind: 'missed',
        title: m.title,
        subject: m.subject,
        deadlineISO: m.deadlineISO,
        relativeLabel: formatDeadlineRelative(m.deadlineISO, todayISO) ?? m.deadlineISO,
        isOverdue: diff < 0,
        isDueToday: diff === 0,
        badgeLabel: m.category === 'recording' ? 'Missed Rec' : 'Missed HW',
      });
    }

    return list.sort((a, b) => a.deadlineISO.localeCompare(b.deadlineISO));
  }, [tasks, missedItems, todayISO]);

  const pastWeeks: (WeekPerformance & { selfHours: number; gradeLetter: StudyGradeLetter; gradeBadgeClass: string })[] = useMemo(() => {
    const currentMondayISO = toISODate(getMondayOfWeek(new Date()));
    const weekBuckets: Record<
      string,
      { plannedMins: number; doneMins: number; tasksDone: number; tasksTotal: number }
    > = {};

    for (const [dateISO, log] of Object.entries(dailyLogs)) {
      const [y, m, d] = dateISO.split('-').map(Number);
      const monISO = toISODate(getMondayOfWeek(new Date(y, m - 1, d)));
      if (monISO >= currentMondayISO) continue;
      if (!weekBuckets[monISO]) {
        weekBuckets[monISO] = { plannedMins: 0, doneMins: 0, tasksDone: 0, tasksTotal: 0 };
      }
      weekBuckets[monISO].plannedMins += log.plannedMinutes;
      weekBuckets[monISO].doneMins += log.completedMinutes;
      weekBuckets[monISO].tasksDone += log.tasksDone;
      weekBuckets[monISO].tasksTotal += log.tasksTotal;
    }

    return Object.entries(weekBuckets)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 8)
      .map(([weekStartISO, stats], idx) => {
        let weekSelfMins = 0;
        let marathonDays = 0;
        for (let i = 0; i < 7; i++) {
          const iso = addDaysISO(weekStartISO, i);
          const pure = computeDatePureMinutes(iso, slots, dailyLogs, papers, resolverArg);
          weekSelfMins += pure.selfMins;
          if (pure.isMarathonClassDay) marathonDays += 1;
        }
        const grade = evaluateWeeklyStudyGrade(weekSelfMins, marathonDays);
        return {
          weekStartISO,
          label: idx === 0 ? 'Last Week' : `${idx + 1} Weeks Ago`,
          range: formatWeekRange(weekStartISO),
          completionPercent:
            stats.plannedMins > 0 ? Math.round((stats.doneMins / stats.plannedMins) * 100) : 0,
          tasksDone: stats.tasksDone,
          tasksTotal: stats.tasksTotal,
          hoursCompleted: Number((stats.doneMins / 60).toFixed(1)),
          hoursPlanned: Number((stats.plannedMins / 60).toFixed(1)),
          selfHours: Number((weekSelfMins / 60).toFixed(1)),
          gradeLetter: grade.letter,
          gradeBadgeClass: grade.badgeClass,
        };
      });
  }, [dailyLogs, slots, papers, resolverArg]);

  const xpByDateMap = useMemo(() => buildXpByDateMap(progression), [progression]);

  const selectedDateISO = useMemo(
    () => addDaysISO(todayISO, selectedDayOffset),
    [todayISO, selectedDayOffset],
  );
  const prevSelectedDateISO = useMemo(
    () => addDaysISO(selectedDateISO, -1),
    [selectedDateISO],
  );

  const selectedDayTelemetry = useMemo(
    () =>
      computeDayTelemetry(
        selectedDateISO,
        slots,
        dailyLogs,
        papers,
        resolverArg,
        xpByDateMap,
      ),
    [selectedDateISO, slots, dailyLogs, papers, resolverArg, xpByDateMap],
  );

  const prevSelectedDayTelemetry = useMemo(
    () =>
      computeDayTelemetry(
        prevSelectedDateISO,
        slots,
        dailyLogs,
        papers,
        resolverArg,
        xpByDateMap,
      ),
    [prevSelectedDateISO, slots, dailyLogs, papers, resolverArg, xpByDateMap],
  );

  const pastDays = useMemo(() => {
    const list: (DayTelemetryResult & { shortLabel: string; fullLabel: string })[] = [];
    for (let offset = 0; offset >= -14; offset--) {
      const iso = addDaysISO(todayISO, offset);
      const t = computeDayTelemetry(iso, slots, dailyLogs, papers, resolverArg, xpByDateMap);
      if (offset === 0 || t.studiedMins > 0 || t.plannedMins > 0) {
        const dt = parseISODateLocal(iso);
        list.push({
          ...t,
          shortLabel: offset === 0 ? 'Today' : offset === -1 ? 'Yday' : formatShortDateISO(iso),
          fullLabel:
            offset === 0
              ? `Today · ${formatFullDateLabel(dt)}`
              : offset === -1
                ? `Yesterday · ${formatFullDateLabel(dt)}`
                : formatFullDateLabel(dt),
        });
      }
    }
    return list;
  }, [todayISO, slots, dailyLogs, papers, resolverArg, xpByDateMap]);

  const lastWeekPct = pastWeeks[0]?.completionPercent ?? null;
  const weekTrendDelta =
    lastWeekPct !== null ? currentWeekTelemetry.completionPct - lastWeekPct : null;
  const dailyTrendDelta =
    prevSelectedDayTelemetry.plannedMins > 0 || prevSelectedDayTelemetry.studiedMins > 0
      ? selectedDayTelemetry.completionPct - prevSelectedDayTelemetry.completionPct
      : null;

  const weeklyGrindDuel = useMemo(
    () =>
      computeWeeklyGrindDuel(
        todayISO,
        slots,
        dailyLogs,
        papers,
        fridayAnchor,
        fridayOverrides,
      ),
    [todayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides],
  );

  const weeklyStudyGrade = useMemo(
    () =>
      evaluateWeeklyStudyGrade(
        weeklyGrindDuel.thisWeekSelfMins,
        weeklyGrindDuel.marathonClassDaysCount,
      ),
    [weeklyGrindDuel.thisWeekSelfMins, weeklyGrindDuel.marathonClassDaysCount],
  );

  const dailyGrindDuel = useMemo(
    () =>
      computeDailyGrindDuel(
        selectedDateISO,
        slots,
        dailyLogs,
        papers,
        fridayAnchor,
        fridayOverrides,
      ),
    [selectedDateISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides],
  );

  const selectedDayGrade = useMemo(
    () =>
      evaluateDailyStudyGrade(
        selectedDayTelemetry.selfStudiedMins,
        selectedDayTelemetry.classStudiedMins,
      ),
    [selectedDayTelemetry.selfStudiedMins, selectedDayTelemetry.classStudiedMins],
  );

  const todayPureStats = useMemo(
    () => computeDatePureMinutes(todayISO, slots, dailyLogs, papers, resolverArg),
    [todayISO, slots, dailyLogs, papers, resolverArg],
  );
  const todayGrade = useMemo(
    () => evaluateDailyStudyGrade(todayPureStats.selfMins, todayPureStats.classMins),
    [todayPureStats],
  );

  const activeGrade = analysisMode === 'weekly' ? weeklyStudyGrade : selectedDayGrade;

  const examCountdown = useMemo(() => getExamCountdown(), []);
  const latestPaperAvg = useMemo(() => {
    if (papers.length === 0) return null;
    return Math.round(papers.reduce((acc, p) => acc + p.combinedPercent, 0) / papers.length);
  }, [papers]);

  const activeTelemetry = analysisMode === 'weekly' ? currentWeekTelemetry : selectedDayTelemetry;
  const ringRadius = 33;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedCompletionPct = Math.max(0, Math.min(100, activeTelemetry.completionPct));
  const activeRingOffset =
    ringCircumference - (clampedCompletionPct / 100) * ringCircumference;
  const cometAngle = (clampedCompletionPct / 100) * 2 * Math.PI;
  const cometX = 38 + ringRadius * Math.cos(cometAngle);
  const cometY = 38 + ringRadius * Math.sin(cometAngle);

  const resetAnalysisTransform = () => {
    const el = analysisContainerRef.current;
    if (!el) return;
    el.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)';
    el.style.transform = '';
  };

  const handleAnalysisTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    e.stopPropagation();
    if (analysisContainerRef.current) {
      analysisContainerRef.current.style.transition = 'none';
    }
    analysisTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleAnalysisTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = analysisTouchRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'y';
      }
    }

    if (start.locked === 'x') {
      e.stopPropagation();
      const el = analysisContainerRef.current;
      if (el) {
        const atLeftEdge = analysisMode === 'weekly' && dx > 0;
        const atRightEdge = analysisMode === 'daily' && dx < 0;
        const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.5;
        const clamped = Math.max(-72, Math.min(72, damped));
        el.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    }
  };

  const handleAnalysisTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = analysisTouchRef.current;
    analysisTouchRef.current = null;
    resetAnalysisTransform();
    if (!start || e.changedTouches.length !== 1) return;
    e.stopPropagation();
    if (start.locked !== 'x') return;
    const dx = e.changedTouches[0].clientX - start.x;
    if (Math.abs(dx) < 38) return;
    haptics.tick();
    setAnalysisMode(dx < 0 ? 'daily' : 'weekly');
  };

  const handleAnalysisPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    analysisSwipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleAnalysisPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const start = analysisSwipeRef.current;
    analysisSwipeRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    haptics.tick();
    setAnalysisMode(dx < 0 ? 'daily' : 'weekly');
  };

  const resetDeckTransform = () => {
    const el = deckContainerRef.current;
    if (!el) return;
    el.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)';
    el.style.transform = '';
  };

  const handleDeckTouchStart = (e: ReactTouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    e.stopPropagation();
    if (deckContainerRef.current) {
      deckContainerRef.current.style.transition = 'none';
    }
    deckTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleDeckTouchMove = (e: ReactTouchEvent<HTMLElement>) => {
    const start = deckTouchRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        start.locked = 'x';
      } else if (Math.abs(dy) > 12) {
        start.locked = 'y';
      }
    }

    if (start.locked === 'x') {
      e.stopPropagation();
      const el = deckContainerRef.current;
      if (el) {
        const atLeftEdge = deckMode === 'today' && dx > 0;
        const atRightEdge = deckMode === 'deadlines' && dx < 0;
        const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.5;
        const clamped = Math.max(-72, Math.min(72, damped));
        el.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    }
  };

  const handleDeckTouchEnd = (e: ReactTouchEvent<HTMLElement>) => {
    const start = deckTouchRef.current;
    deckTouchRef.current = null;
    resetDeckTransform();
    if (!start || e.changedTouches.length !== 1) return;
    e.stopPropagation();
    if (start.locked !== 'x') return;
    const dx = e.changedTouches[0].clientX - start.x;
    if (Math.abs(dx) < 38) return;
    haptics.tick();
    setDeckMode(dx < 0 ? 'deadlines' : 'today');
  };

  const handleDeckPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    deckSwipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleDeckPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const start = deckSwipeRef.current;
    deckSwipeRef.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    haptics.tick();
    setDeckMode(dx < 0 ? 'deadlines' : 'today');
  };

  const triggerFxFlash = (entityId: string) => {
    setJustCompletedId(entityId);
    window.setTimeout(() => {
      setJustCompletedId((cur) => (cur === entityId ? null : cur));
    }, 760);
  };

  const showRewardPop = (id: string, baseXp: number) => {
    const mult = rushLive ? 2 : 1;
    const text = `+${baseXp * mult} XP`;
    setRewardPop({ id, text });
    window.setTimeout(() => {
      setRewardPop((cur) => (cur?.id === id ? null : cur));
    }, 1100);
  };

  const triggerCompleteToggle = (
    dateISO: string,
    slot: TimetableSlot,
    currentlyDone: boolean,
  ) => {
    if (!currentlyDone) {
      haptics.success();
      triggerFxFlash(slot.id);
      const reward = computeSlotReward(slot, missedItems);
      showRewardPop(slot.id, reward.xp);
    } else {
      haptics.tick();
    }
    onToggleSlotComplete(dateISO, slot.id);
  };

  const openPartialDialog = (slot: TimetableSlot) => {
    haptics.tap();
    const full = getDurationMinutes(slot.startTime, slot.endTime);
    setPartialMinsInput(todayLoggedBySlot[slot.id] ?? Math.max(15, Math.round(full / 2)));
    setPartialModalSlot(slot);
  };

  const openQuickAdd = (preferredKind: QuickAddKind = 'task') => {
    haptics.tap();
    setQuickKind(preferredKind);
    setQaIsSchool(false);
    setQaTitle('');
    setQaDeadline(tomorrowISO);
    setQaSlotDate(todayISO);
    setQuickAddOpen(true);
  };

  const qaInvalidRange = getDurationMinutes(qaStart, qaEnd) <= 0;

  const handleSubmitQuickAdd = () => {
    const isSchoolQuick = quickKind === 'slot' && qaSlotCat === 'class' && qaIsSchool;
    const effectiveTitle = qaTitle.trim() || (isSchoolQuick ? 'School' : '');
    if (!effectiveTitle) return;
    haptics.success();

    if (quickKind === 'task' && onQuickAddTask) {
      onQuickAddTask({
        id: `task-qa-${Date.now()}`,
        title: effectiveTitle,
        subject: qaSubject,
        kind: 'task',
        defaultSessionMins: qaEstMins,
        deadlineISO: qaDeadline || undefined,
        importance: qaImportance,
        checklist: [],
        notes: 'Added via Home Quick-Add',
        status: 'active',
        order: tasks.length,
        createdAtISO: todayISO,
        autoBlockDefault: true,
      });
    } else if (quickKind === 'missed' && onQuickAddMissed) {
      onQuickAddMissed({
        id: `missed-qa-${Date.now()}`,
        category: qaMissedCat,
        subject: qaSubject,
        title: effectiveTitle,
        notes: 'Added via Home Quick-Add',
        estimatedMins: qaEstMins,
        playbackSpeed: qaMissedCat === 'recording' ? 1.5 : undefined,
        deadlineISO: qaDeadline || undefined,
        importance: qaImportance,
        status: 'active',
        autoBlockDefault: true,
        createdAtISO: todayISO,
      });
    } else if (quickKind === 'slot' && onQuickAddSlot && !qaInvalidRange) {
      const targetDate = qaSlotDate || todayISO;
      const dow = getDayOfWeek(parseISODateLocal(targetDate));
      onQuickAddSlot({
        id: `slot-qa-${Date.now()}`,
        day: dow,
        specificDateISO: targetDate,
        startTime: qaStart,
        endTime: qaEnd,
        category: qaSlotCat,
        subject: isSchoolQuick ? 'biology' : qaSubject,
        classPresetId: isSchoolQuick ? 'school-day' : undefined,
        isSchool: isSchoolQuick ? true : undefined,
        title:
          qaSlotCat === 'class'
            ? effectiveTitle
            : `Self-Study · ${SUBJECT_META[qaSubject].short}`,
        subtitle: isSchoolQuick
          ? 'School · Unlocked (+12 XP)'
          : qaSlotCat === 'class'
            ? 'One-off class'
            : effectiveTitle,
        autoBlock: isSchoolQuick ? false : qaAutoBlock,
        mode: isSchoolQuick ? 'physical' : 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
      });
    }

    setQuickAddOpen(false);
  };

  const todayUncheckedTasksCount = activeTasksSorted.filter((t) => t.status === 'active').length;
  const todayRemainingTotal = todayRemainingSlots.length + todayUncheckedTasksCount;
  const todayAllCount = todaySlots.length + activeTasksSorted.length;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pt-6">
      {/* Decluttered v4.0 Header: Greeting, Date, Today Grade, Exam Countdown Pill & Quick Add */}
      <div className="animate-card-cascade flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="heading-balance text-xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-2xl">
              {getTimeGreeting(now)}
            </h1>
            <span
              title={todayGrade.contextNote}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${todayGrade.badgeClass}`}
            >
              <span>Today {todayGrade.letter}</span>
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#0B234A]/72 dark:text-sky-200/75">
            <span>{formatFullDateLabel(now)}</span>
            {onOpenExamCountdown && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenExamCountdown();
                }}
                className="ios-glass-control tactile-press inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:text-cyan-300"
              >
                <CrystalHourglassIcon className="h-3.5 w-3.5" />
                <span className="tabular-nums">{examCountdown.days}d to A/L</span>
                <ChevronRight className="h-3 w-3 opacity-75" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenAutoPlanDay && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenAutoPlanDay();
              }}
              className="ios-glass-control ios-glass-prism-rim tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-sky-700 whitespace-nowrap dark:text-cyan-200"
            >
              <CrystalWandIcon className="h-4 w-4" />
              <span>Auto-Plan Day</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openQuickAdd('task')}
            className="studio-accent-bg tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white whitespace-nowrap shadow-md"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Quick Add</span>
          </button>
        </div>
      </div>

      {/* Row 1: Swipeable Weekly <-> Daily Analysis & Productivity Summary */}
      <div
        ref={analysisContainerRef}
        data-no-tab-swipe="true"
        onTouchStart={handleAnalysisTouchStart}
        onTouchMove={handleAnalysisTouchMove}
        onTouchEnd={handleAnalysisTouchEnd}
        onTouchCancel={handleAnalysisTouchEnd}
        onPointerDown={handleAnalysisPointerDown}
        onPointerUp={handleAnalysisPointerUp}
        onPointerCancel={() => {
          analysisSwipeRef.current = null;
        }}
        className="animate-card-cascade mt-4 grid touch-pan-y grid-cols-1 items-stretch gap-4 lg:grid-cols-12"
        style={{ '--stagger-i': 1 } as React.CSSProperties}
      >
        <section className="ios-glass-hero ios-glass-prism-rim relative flex flex-col justify-between gap-4 overflow-hidden rounded-[34px] p-5 sm:p-6 lg:col-span-7">
          {justCompletedId && effectiveStudio.completionFx === 'aurora' && (
            <span
              aria-hidden="true"
              className="animate-crystal-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-80"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, var(--studio-accent-2) 50%, transparent 100%)',
              }}
            />
          )}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                {justCompletedId && effectiveStudio.completionFx === 'ripple' && (
                  <span
                    aria-hidden="true"
                    className="animate-fx-ripple pointer-events-none absolute -inset-1 rounded-full border-2"
                    style={{ borderColor: 'var(--studio-accent-2)' }}
                  />
                )}
                {justCompletedId && effectiveStudio.completionFx === 'burst' && (
                  <span
                    aria-hidden="true"
                    className="animate-fx-burst pointer-events-none absolute -inset-2 rounded-full border-2 border-dashed"
                    style={{
                      borderColor: 'var(--studio-accent-2)',
                      boxShadow: '0 0 22px var(--studio-accent-glow)',
                    }}
                  />
                )}
                <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
                  <defs>
                    <linearGradient id="dashWeekRing" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={ringStops.stop1} />
                      <stop offset="55%" stopColor={ringStops.stop2} />
                      <stop offset="100%" stopColor={ringStops.stop3} />
                    </linearGradient>
                  </defs>
                  {activeRingSkin.dashed && (
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius - 5.5}
                      fill="none"
                      stroke={ringStops.stop2}
                      strokeOpacity="0.45"
                      strokeWidth="1.6"
                      strokeDasharray="4 4"
                    />
                  )}
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-blue-500/15 dark:text-sky-300/15"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#dashWeekRing)"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={activeRingOffset}
                    className="transition-[stroke-dashoffset] duration-300 ease-out"
                  />
                  {clampedCompletionPct > 0 && (
                    <>
                      <circle
                        cx={cometX}
                        cy={cometY}
                        r="5.5"
                        fill={ringStops.stop3}
                        fillOpacity="0.34"
                        className="animate-beacon"
                        style={{ transformOrigin: `${cometX}px ${cometY}px` }}
                      />
                      <circle
                        cx={cometX}
                        cy={cometY}
                        r="3"
                        fill="#FFFFFF"
                        stroke={ringStops.stop2}
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </svg>
                <span className="tabular-nums absolute text-base font-bold text-[#07142B] dark:text-white">
                  {activeTelemetry.completionPct}%
                </span>
              </div>

              <div
                key={`${analysisMode}-${analysisMode === 'daily' ? selectedDateISO : 'week'}`}
                className="animate-panel-in min-w-0"
              >
                {analysisMode === 'weekly' ? (
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-blue-700 dark:text-cyan-300">
                    Kithnuka · {formatWeekRange(currentWeekDays[0].dateISO)}
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedDayOffset <= -30}
                      onClick={() => {
                        haptics.tick();
                        setSelectedDayOffset((d) => Math.max(-30, d - 1));
                      }}
                      aria-label="Previous day analysis"
                      className="tactile-press inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-700 disabled:opacity-35 dark:bg-sky-400/15 dark:text-cyan-300"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-blue-700 dark:text-cyan-300">
                      {selectedDayOffset === 0
                        ? `Today · ${formatShortDateISO(selectedDateISO)}`
                        : selectedDayOffset === -1
                          ? `Yesterday · ${formatShortDateISO(selectedDateISO)}`
                          : formatFullDateLabel(parseISODateLocal(selectedDateISO))}
                    </p>
                    <button
                      type="button"
                      disabled={selectedDayOffset >= 0}
                      onClick={() => {
                        haptics.tick();
                        setSelectedDayOffset((d) => Math.min(0, d + 1));
                      }}
                      aria-label="Next day analysis"
                      className="tactile-press inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/15 text-blue-700 disabled:opacity-35 dark:bg-sky-400/15 dark:text-cyan-300"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <h2 className="tabular-nums mt-0.5 text-xl font-bold tracking-tight text-[#07142B] dark:text-white">
                  {activeTelemetry.studiedMins > 0
                    ? `${formatDuration(activeTelemetry.studiedMins)} studied`
                    : '0m studied'}
                </h2>
                <p className="tabular-nums mt-0.5 text-xs text-[#0B234A]/72 dark:text-sky-100/80">
                  {activeTelemetry.doneSlots}/{activeTelemetry.totalSlots} slots done ·{' '}
                  {activeTelemetry.plannedMins > 0
                    ? `${formatDuration(activeTelemetry.plannedMins)} planned`
                    : 'No slots planned'}
                  {analysisMode === 'daily' && selectedDayTelemetry.bonusPaperMins > 0
                    ? ` · +${formatDuration(selectedDayTelemetry.bonusPaperMins)} paper`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                title={activeGrade.contextNote}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold ${activeGrade.badgeClass}`}
              >
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>{activeGrade.letter}</span>
                <span className="text-[10.5px] font-semibold opacity-80">· {activeGrade.title}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenAbilities();
                }}
                className="ios-glass-control inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-bold text-[#07142B] transition-transform duration-100 active:scale-95 dark:text-sky-50"
              >
                <Gem className="h-3 w-3 text-cyan-500" />
                <span className="tabular-nums">{progression.xp} XP</span>
                <span className="opacity-45">·</span>
                <Flame className="h-3 w-3 text-orange-500" />
                <span className="tabular-nums">{progression.streakDays}d</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onOpenBlockerPreview();
                }}
                className={`ios-glass-control inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition-transform duration-100 active:scale-95 ${
                  rushLive || activeLock.active
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[#07142B] dark:text-sky-50'
                }`}
              >
                {rushLive ? <Zap className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>
                  {rushLive
                    ? '2× Rush Live'
                    : activeLock.active
                      ? `Locked · ${activeLock.untilTimeLabel}`
                      : 'Shield'}
                </span>
              </button>
            </div>
          </div>

          <div className="ios-glass-control flex flex-wrap items-center justify-between gap-2 rounded-[20px] px-3.5 py-2 text-[11px]">
            <span className="font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
              {activeGrade.contextNote}
            </span>
            <span className="tabular-nums font-bold text-blue-700 dark:text-cyan-300">
              {activeGrade.nextLetter
                ? `${formatDuration(activeGrade.minsToNext)} self-study to Grade ${activeGrade.nextLetter}`
                : 'Top Grade S Reached'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/40 pt-3.5 dark:border-sky-300/15 sm:grid-cols-2">
            <div className="ios-glass-control rounded-[22px] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
                <span className="text-[#0B234A]/75 dark:text-sky-200/80">Study Split</span>
                <span className="tabular-nums text-blue-700 dark:text-cyan-300">
                  Classes {activeTelemetry.classStudiedMins > 0 ? formatDuration(activeTelemetry.classStudiedMins) : '0m'} · Study{' '}
                  {activeTelemetry.selfStudiedMins > 0 ? formatDuration(activeTelemetry.selfStudiedMins) : '0m'}
                </span>
              </div>
              <div className="liquid-fill-wave mt-2 flex h-2 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                <div
                  style={{
                    width: `${
                      activeTelemetry.studiedMins > 0
                        ? Math.round(
                            (activeTelemetry.classStudiedMins / activeTelemetry.studiedMins) * 100,
                          )
                        : 50
                    }%`,
                  }}
                  className="h-full bg-blue-600 dark:bg-blue-400"
                />
                <div
                  style={{
                    width: `${
                      activeTelemetry.studiedMins > 0
                        ? Math.round(
                            (activeTelemetry.selfStudiedMins / activeTelemetry.studiedMins) * 100,
                          )
                        : 50
                    }%`,
                  }}
                  className="h-full bg-cyan-500 dark:bg-cyan-300"
                />
                {activeTelemetry.schoolStudiedMins > 0 && (
                  <div
                    style={{
                      width: `${Math.max(
                        6,
                        Math.round(
                          (activeTelemetry.schoolStudiedMins / activeTelemetry.studiedMins) * 100,
                        ),
                      )}%`,
                    }}
                    className="school-bar-gradient h-full"
                  />
                )}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/30 pt-1.5 text-[10.5px] font-semibold dark:border-sky-300/15">
                <span className="inline-flex items-center gap-1.5 text-blue-800 dark:text-amber-300">
                  <span className="school-bar-gradient inline-block h-2 w-2 rounded-full" />
                  <span>School Hours (Separate)</span>
                </span>
                <span className="tabular-nums font-bold text-blue-800 dark:text-amber-300">
                  {activeTelemetry.schoolStudiedMins > 0
                    ? formatDuration(activeTelemetry.schoolStudiedMins)
                    : '0m'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              {(['biology', 'physics', 'chemistry'] as SubjectId[]).map((subj) => {
                const meta = SUBJECT_META[subj];
                const stat = activeTelemetry.perSubject[subj];
                const pct =
                  stat.planned > 0
                    ? Math.min(100, Math.round((stat.done / stat.planned) * 100))
                    : stat.done > 0
                      ? 100
                      : 0;
                return (
                  <div key={subj} className="flex items-center gap-2 text-[11px]">
                    <span className={`w-9 shrink-0 font-bold ${meta.text}`}>{meta.short}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-blue-500/15 dark:bg-sky-300/15">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full transition-[width] duration-300 ${meta.bar}`}
                      />
                    </div>
                    <span className="tabular-nums w-20 text-right text-[#0B234A]/72 dark:text-sky-200/75">
                      {stat.planned > 0
                        ? `${stat.done > 0 ? formatDuration(stat.done) : '0m'}/${formatDuration(stat.planned)}`
                        : stat.done > 0
                          ? formatDuration(stat.done)
                          : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pager dots only (swipe left/right between Weekly & Daily analysis) */}
          <div className="flex items-center justify-center gap-1 pt-0.5">
            {(['weekly', 'daily'] as const).map((mode) => {
              const isSelected = analysisMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-label={mode === 'weekly' ? 'Weekly analysis' : 'Daily analysis'}
                  aria-pressed={isSelected}
                  onClick={() => {
                    haptics.tick();
                    setAnalysisMode(mode);
                  }}
                  className="tactile-press flex min-h-[28px] items-center justify-center px-1.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                      isSelected
                        ? 'w-5 studio-accent-bar'
                        : 'w-1.5 bg-blue-600/25 dark:bg-sky-200/25'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Weekly / Daily Productivity Summary + Grind Duel + History Modal Trigger */}
        <section className="ios-glass flex flex-col justify-between rounded-[34px] p-5 lg:col-span-5">
          <div
            key={analysisMode === 'weekly' ? 'summary-weekly' : `summary-daily-${selectedDateISO}`}
            className="animate-panel-in flex flex-1 flex-col justify-between gap-3"
          >
          {analysisMode === 'weekly' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                  <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                    Weekly Productivity Summary
                  </h2>
                </div>
                {weekTrendDelta !== null && (
                  <span
                    className={`tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      weekTrendDelta >= 0
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                        : 'bg-orange-500/18 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {weekTrendDelta >= 0 ? `+${weekTrendDelta}%` : `${weekTrendDelta}%`} vs last wk
                  </span>
                )}
              </div>

              {/* Weekly Grind Duel: Beat Last Week (Self-Study Only) */}
              <div
                className={`ios-glass-tile rounded-[22px] border p-3 ${
                  weeklyGrindDuel.beaten
                    ? 'border-emerald-400/65'
                    : 'border-cyan-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                    <Swords className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    <span>Beat Last Week Grind</span>
                  </span>
                  <span
                    className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      weeklyGrindDuel.beaten
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                    }`}
                  >
                    {weeklyGrindDuel.beaten
                      ? `Won +${weeklyGrindDuel.rewardXp} XP · +${weeklyGrindDuel.rewardCry}💎`
                      : `+${weeklyGrindDuel.rewardXp} XP · +${weeklyGrindDuel.rewardCry}💎`}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                    <div
                      style={{ width: `${weeklyGrindDuel.progressPct}%` }}
                      className={`liquid-fill-wave h-full rounded-full transition-[width] duration-300 ${
                        weeklyGrindDuel.beaten
                          ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                          : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                      }`}
                    />
                  </div>
                  <span className="tabular-nums text-[10.5px] font-bold text-[#07142B] dark:text-sky-100">
                    {weeklyGrindDuel.thisWeekSelfMins > 0
                      ? formatDuration(weeklyGrindDuel.thisWeekSelfMins)
                      : '0m'}{' '}
                    / {formatDuration(weeklyGrindDuel.targetMins)}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                  {weeklyGrindDuel.beaten
                    ? `Ahead by ${formatDuration(weeklyGrindDuel.minsAhead)} vs last week (self-study only)`
                    : `${formatDuration(weeklyGrindDuel.minsRemaining)} pure self-study needed to edge out last week`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Top Subject
                  </p>
                  <p className={`mt-1 text-sm font-bold ${SUBJECT_META[currentWeekTelemetry.topSubject].text}`}>
                    {SUBJECT_META[currentWeekTelemetry.topSubject].name}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {formatDuration(currentWeekTelemetry.perSubject[currentWeekTelemetry.topSubject].planned)} this week
                  </p>
                </div>

                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Today Progress
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {todayCompletedIds.length}/{todaySlots.length} slots
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {todayRemainingSlots.length} left today
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenMissedPage?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                    <PlaySquare className="h-3 w-3" />
                    <span>Missed Backlog</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {pendingMissedCount} pending
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenPapers?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-cyan-300">
                    <FileBarChart2 className="h-3 w-3" />
                    <span>Paper Reviews</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {unreviewedPapersCount > 0
                      ? `${unreviewedPapersCount} to review`
                      : latestPaperAvg !== null
                        ? `${latestPaperAvg}% avg`
                        : 'All clear'}
                  </p>
                </button>
              </div>

              <div className="ios-glass-control flex flex-wrap items-center justify-between gap-2 rounded-[18px] px-3.5 py-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                  <Activity className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                  <span>Balance</span>
                </span>
                {balanceRadarActive ? (
                  <span className="tabular-nums font-semibold text-[#0B234A]/80 dark:text-sky-100/85">
                    Bio {currentWeekTelemetry.shares.biology}% · Phy {currentWeekTelemetry.shares.physics}% · Chem{' '}
                    {currentWeekTelemetry.shares.chemistry}% · Focus:{' '}
                    <strong className={SUBJECT_META[currentWeekTelemetry.weakestSubject].text}>
                      {SUBJECT_META[currentWeekTelemetry.weakestSubject].short}
                    </strong>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onOpenAbilities();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Gold Strategist →</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setHistoryTab('weeks');
                  setHistoryOpen(true);
                }}
                className="ios-glass-control flex min-h-[38px] items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  <span>Past Weeks &amp; Grades History ({pastWeeks.length})</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                  <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                    Daily Productivity Summary
                  </h2>
                </div>
                {dailyTrendDelta !== null && (
                  <span
                    className={`tabular-nums rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      dailyTrendDelta >= 0
                        ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                        : 'bg-orange-500/18 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {dailyTrendDelta >= 0 ? `+${dailyTrendDelta}%` : `${dailyTrendDelta}%`} vs prev day
                  </span>
                )}
              </div>

              {/* Daily Grind Duel: Beat Yesterday (Self-Study Only, Class-Marathon Fair) */}
              <div
                className={`ios-glass-tile rounded-[22px] border p-3 ${
                  dailyGrindDuel.beaten
                    ? 'border-emerald-400/65'
                    : 'border-cyan-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#07142B] dark:text-white">
                    <Swords className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    <span>Beat {dailyGrindDuel.baselineLabel}</span>
                  </span>
                  <span
                    className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      dailyGrindDuel.beaten
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                    }`}
                  >
                    {dailyGrindDuel.beaten
                      ? `Won +${dailyGrindDuel.rewardXp} XP · +${dailyGrindDuel.rewardCry}💎`
                      : `+${dailyGrindDuel.rewardXp} XP · +${dailyGrindDuel.rewardCry}💎`}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/12">
                    <div
                      style={{ width: `${dailyGrindDuel.progressPct}%` }}
                      className={`liquid-fill-wave h-full rounded-full transition-[width] duration-300 ${
                        dailyGrindDuel.beaten
                          ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                          : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                      }`}
                    />
                  </div>
                  <span className="tabular-nums text-[10.5px] font-bold text-[#07142B] dark:text-sky-100">
                    {dailyGrindDuel.currentMins > 0
                      ? formatDuration(dailyGrindDuel.currentMins)
                      : '0m'}{' '}
                    / {formatDuration(dailyGrindDuel.targetMins)}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                  {dailyGrindDuel.beaten
                    ? `Ahead by ${formatDuration(dailyGrindDuel.minsAhead)} pure self-study!`
                    : `${formatDuration(dailyGrindDuel.minsRemaining)} pure self-study needed to win today`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Top Subject
                  </p>
                  <p className={`mt-1 text-sm font-bold ${SUBJECT_META[selectedDayTelemetry.topSubject].text}`}>
                    {selectedDayTelemetry.studiedMins > 0 || selectedDayTelemetry.plannedMins > 0
                      ? SUBJECT_META[selectedDayTelemetry.topSubject].name
                      : 'Rest / Open'}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject].done > 0
                      ? `${formatDuration(selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject].done)} studied`
                      : selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject].planned > 0
                        ? `${formatDuration(selectedDayTelemetry.perSubject[selectedDayTelemetry.topSubject].planned)} planned`
                        : 'No study logged'}
                  </p>
                </div>

                <div className="ios-glass-tile rounded-[22px] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0B234A]/60 dark:text-sky-200/70">
                    Day XP Earned
                  </p>
                  <p
                    className={`tabular-nums mt-1 text-sm font-bold ${
                      selectedDayTelemetry.xpDelta >= 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {selectedDayTelemetry.xpDelta >= 0
                      ? `+${selectedDayTelemetry.xpDelta} XP`
                      : `${selectedDayTelemetry.xpDelta} XP`}
                  </p>
                  <p className="tabular-nums text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/70">
                    {Math.max(0, selectedDayTelemetry.totalSlots - selectedDayTelemetry.doneSlots)} slots left
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenMissedPage?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                    <PlaySquare className="h-3 w-3" />
                    <span>Missed Backlog</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {pendingMissedCount} pending
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onOpenPapers?.();
                  }}
                  className="ios-glass-tile rounded-[22px] p-3 text-left transition-transform duration-100 active:scale-[0.98]"
                >
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-cyan-300">
                    <FileBarChart2 className="h-3 w-3" />
                    <span>Paper Reviews</span>
                  </p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-[#07142B] dark:text-white">
                    {unreviewedPapersCount > 0
                      ? `${unreviewedPapersCount} to review`
                      : latestPaperAvg !== null
                        ? `${latestPaperAvg}% avg`
                        : 'All clear'}
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  setHistoryTab('days');
                  setHistoryOpen(true);
                }}
                className="ios-glass-control flex min-h-[38px] items-center justify-between rounded-full px-4 text-xs font-semibold text-blue-700 transition-transform duration-100 active:scale-[0.98] dark:text-cyan-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  <span>Past Days &amp; Grades History ({pastDays.length})</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          </div>
        </section>
      </div>

      {/* Row 2: Swipeable Today's Complete Checklist <-> Upcoming Deadlines */}
      <section
        ref={deckContainerRef}
        data-no-tab-swipe="true"
        onTouchStart={handleDeckTouchStart}
        onTouchMove={handleDeckTouchMove}
        onTouchEnd={handleDeckTouchEnd}
        onTouchCancel={handleDeckTouchEnd}
        onPointerDown={handleDeckPointerDown}
        onPointerUp={handleDeckPointerUp}
        onPointerCancel={() => {
          deckSwipeRef.current = null;
        }}
        className="ios-glass animate-card-cascade mt-4 touch-pan-y rounded-[34px] p-5"
        style={{ '--stagger-i': 2 } as React.CSSProperties}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
            {(
              [
                {
                  id: 'today',
                  label: `Today (${todayRemainingTotal}/${todayAllCount})`,
                  Icon: CheckCircle2,
                },
                {
                  id: 'deadlines',
                  label: `Deadlines (${upcomingDeadlines.length})`,
                  Icon: Flame,
                },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = deckMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setDeckMode(id);
                  }}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-cyan-400 dark:text-[#04143B]'
                      : 'text-[#0B234A]/75 dark:text-sky-200/80'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {(['today', 'deadlines'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-label={m === 'today' ? "View today's checklist" : 'View upcoming deadlines'}
                onClick={() => {
                  haptics.tick();
                  setDeckMode(m);
                }}
                className="flex min-h-[28px] items-center px-1"
              >
                <span
                  className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                    deckMode === m
                      ? 'w-5 studio-accent-bar'
                      : 'w-1.5 bg-blue-600/25 dark:bg-sky-200/25'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div key={deckMode} className="animate-panel-in mt-3.5">
          {deckMode === 'today' ? (
            <div>
              <div className="space-y-2">
                {todayAllCount === 0 ? (
                  <div className="ios-glass-control rounded-[22px] px-4 py-6 text-center text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                    No blocks or tasks scheduled for today yet. Tap Quick Add above to queue a session.
                  </div>
                ) : (
                  <>
                    {todaySlots.map((slot) => {
                      const isDone = todayCompletedIds.includes(slot.id);
                      const isInc = todayIncompleteIds.includes(slot.id);
                      const meta = getSlotVisualMeta(slot);
                      const checkCls = getSlotCheckStyle(slot, isDone);
                      return (
                        <div
                          key={`today-slot-${slot.id}`}
                          className={`relative flex items-center justify-between gap-2.5 overflow-hidden rounded-[22px] border px-3.5 py-2.5 transition-opacity ${
                            getSlotGlassClass(slot)
                          } ${isDone ? 'opacity-65' : 'opacity-100'}`}
                        >
                          <button
                            type="button"
                            onClick={() => triggerCompleteToggle(todayISO, slot, isDone)}
                            aria-label={
                              isDone ? `Unmark ${slot.title}` : `Complete ${slot.title}`
                            }
                            className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkCls}`}
                          >
                            {isDone && (
                              <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`truncate text-xs font-semibold text-[#07142B] dark:text-white ${
                                isDone ? 'line-through opacity-75' : ''
                              }`}
                            >
                              {slot.title}
                            </p>
                            <p className="truncate text-[10.5px] text-[#0B234A]/72 dark:text-sky-100/75">
                              <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                              {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                              {isInc &&
                                !isDone &&
                                ` · Split (${formatDuration(todayLoggedBySlot[slot.id] ?? 0)})`}
                            </p>
                          </div>

                          {rewardPop?.id === slot.id ? (
                            <span className="animate-xp-float shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                              {rewardPop.text}
                            </span>
                          ) : !isDone ? (
                            <button
                              type="button"
                              onClick={() => openPartialDialog(slot)}
                              aria-label={`Log partial minutes for ${slot.title}`}
                              title="Log partial minutes"
                              className="ios-glass-control tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/75 dark:text-sky-200"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span className="shrink-0 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                              Done
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {activeTasksSorted.map((task) => {
                      const isDone = task.status === 'completed';
                      const meta = SUBJECT_META[task.subject];
                      const checkStyle = SUBJECT_CHECK_STYLE[task.subject];
                      const dueRel = formatDeadlineRelative(task.deadlineISO, todayISO);
                      return (
                        <div
                          key={`today-task-${task.id}`}
                          className={`ios-glass-tile flex items-center justify-between gap-2.5 rounded-[22px] px-3.5 py-2.5 transition-opacity ${
                            isDone ? 'opacity-65' : 'opacity-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (!isDone) {
                                haptics.success();
                                triggerFxFlash(task.id);
                                const r = computeTaskReward(task, {
                                  alreadySlotRewarded: rewardedTaskIds.has(task.id),
                                });
                                showRewardPop(task.id, r.xp);
                              } else {
                                haptics.tick();
                              }
                              onToggleTaskComplete?.(task.id);
                            }}
                            aria-label={
                              isDone
                                ? `Reopen task ${task.title}`
                                : `Mark task ${task.title} complete`
                            }
                            className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${
                              isDone ? checkStyle.checked : checkStyle.unchecked
                            }`}
                          >
                            {isDone && (
                              <Check className="animate-check-pop h-3.5 w-3.5 stroke-[3]" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenPlannerForTask?.(task.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p
                              className={`truncate text-xs font-semibold text-[#07142B] dark:text-white ${
                                isDone ? 'line-through opacity-75' : ''
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                              <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                              {task.kind === 'paper-review' ? 'Paper Review' : 'Planner Task'}
                              {dueRel ? ` · ${dueRel}` : ''}
                            </p>
                          </button>

                          {rewardPop?.id === task.id ? (
                            <span className="animate-xp-float shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                              {rewardPop.text}
                            </span>
                          ) : (
                            <span className="tabular-nums shrink-0 text-[10.5px] font-semibold text-[#0B234A]/68 dark:text-sky-200/75">
                              {formatDuration(task.defaultSessionMins)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/30 pt-3 text-xs dark:border-sky-300/15">
                <button
                  type="button"
                  onClick={() => onOpenPlanner?.()}
                  className="font-semibold text-blue-700 hover:underline dark:text-cyan-300"
                >
                  Open Planner →
                </button>
                <button
                  type="button"
                  onClick={() => openQuickAdd('task')}
                  className="inline-flex items-center gap-1 font-semibold text-[#0B234A]/75 dark:text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Task</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="space-y-2">
                {upcomingDeadlines.length === 0 ? (
                  <div className="ios-glass-control rounded-[22px] px-4 py-6 text-center text-xs text-[#0B234A]/72 dark:text-sky-200/75">
                    No deadlines queued. Add a due date in Quick Add, Planner, or Missed.
                  </div>
                ) : (
                  upcomingDeadlines.map((dl) => {
                    const meta = SUBJECT_META[dl.subject];
                    const checkStyle = SUBJECT_CHECK_STYLE[dl.subject];
                    return (
                      <div
                        key={`dl-${dl.kind}-${dl.id}`}
                        className="ios-glass-tile flex items-center justify-between gap-2.5 rounded-[22px] px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            haptics.success();
                            triggerFxFlash(dl.id);
                            if (dl.kind === 'missed') {
                              const item = missedItems.find((m) => m.id === dl.id);
                              const r = item
                                ? computeMissedItemReward(item, {
                                    alreadySlotRewarded: rewardedMissedIds.has(item.id),
                                  })
                                : { xp: 26 };
                              showRewardPop(dl.id, r.xp);
                              onToggleMissedCovered?.(dl.id);
                            } else {
                              const t = tasks.find((tk) => tk.id === dl.id);
                              const r = t
                                ? computeTaskReward(t, {
                                    alreadySlotRewarded: rewardedTaskIds.has(t.id),
                                  })
                                : { xp: 25 };
                              showRewardPop(dl.id, r.xp);
                              onToggleTaskComplete?.(dl.id);
                            }
                          }}
                          aria-label={`Mark deadline ${dl.title} done`}
                          className={`tactile-press relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkStyle.unchecked}`}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            if (dl.kind === 'missed') onOpenMissedPage?.();
                            else onOpenPlannerForTask?.(dl.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-xs font-semibold text-[#07142B] dark:text-white">
                            {dl.title}
                          </p>
                          <p className="truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                            <span className={`font-bold ${meta.text}`}>{meta.short}</span> ·{' '}
                            {dl.badgeLabel}
                          </p>
                        </button>

                        <span
                          className={`tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            dl.isOverdue
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              : dl.isDueToday
                                ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                                : 'bg-blue-500/15 text-blue-700 dark:bg-sky-400/20 dark:text-cyan-200'
                          }`}
                        >
                          {dl.relativeLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/30 pt-3 text-xs dark:border-sky-300/15">
                <button
                  type="button"
                  onClick={() => onOpenMissedPage?.()}
                  className="font-semibold text-orange-700 hover:underline dark:text-orange-300"
                >
                  View Missed Queue →
                </button>
                <button
                  type="button"
                  onClick={() => openQuickAdd('missed')}
                  className="inline-flex items-center gap-1 font-semibold text-[#0B234A]/75 dark:text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Missed</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Compact Row 3: Live Session / Upcoming Classes + Next Self-Study Focus */}
      <div
        className="animate-card-cascade mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12"
        style={{ '--stagger-i': 3 } as React.CSSProperties}
      >
        <section className="ios-glass rounded-[34px] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <h2 className="text-sm font-semibold text-[#07142B] dark:text-white">
                Live Session &amp; Upcoming Classes
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoToTimetable}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-cyan-300"
            >
              Timetable →
            </button>
          </div>

          {todaySpotlight && (
            <div
              className={`relative mt-3 overflow-hidden rounded-[24px] border px-4 py-3 ${
                getSlotGlassClass(todaySpotlight.slot)
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className={`font-bold ${getSlotVisualMeta(todaySpotlight.slot).text}`}>
                      {getSlotVisualMeta(todaySpotlight.slot).name}
                    </span>
                    <span className="opacity-45">·</span>
                    <span className="font-semibold text-blue-700 dark:text-cyan-300">
                      {todaySpotlight.kind === 'live'
                        ? `Happening Now · ${formatDuration(todaySpotlight.minsRemaining)} left`
                        : `Up Next in ${formatDuration(todaySpotlight.minsRemaining)}`}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#07142B] dark:text-white">
                    {todaySpotlight.slot.title}
                  </p>
                  <p className="truncate text-[11px] text-[#0B234A]/75 dark:text-sky-100/80">
                    {formatTime12h(todaySpotlight.slot.startTime)} –{' '}
                    {formatTime12h(todaySpotlight.slot.endTime)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    triggerCompleteToggle(
                      todayISO,
                      todaySpotlight.slot,
                      todayCompletedIds.includes(todaySpotlight.slot.id),
                    )
                  }
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-transform duration-100 active:scale-95 ${
                    todayCompletedIds.includes(todaySpotlight.slot.id)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 text-white dark:bg-blue-500'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {todayCompletedIds.includes(todaySpotlight.slot.id) ? 'Done' : 'Complete'}
                  </span>
                </button>
              </div>

              {todaySpotlight.kind === 'live' && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-950/12 dark:bg-white/15">
                  <div
                    style={{ width: `${todaySpotlight.elapsedPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400"
                  />
                </div>
              )}
            </div>
          )}

          <div className="mt-3 space-y-2">
            {upcomingClasses.length === 0 ? (
              <div className="ios-glass-control flex items-center justify-between gap-3 rounded-[20px] px-4 py-2.5 text-xs">
                <span className="text-[#0B234A]/72 dark:text-sky-200/75">
                  No remaining classes today or tomorrow.
                </span>
                <button
                  type="button"
                  onClick={() => openQuickAdd('slot')}
                  className="font-semibold text-blue-700 dark:text-cyan-300"
                >
                  + Add Slot
                </button>
              </div>
            ) : (
              upcomingClasses.slice(0, 3).map((item) => {
                const meta = getSlotVisualMeta(item.slot);
                const school = isSchoolSlot(item.slot);
                const checkCls = getSlotCheckStyle(item.slot, item.isDone);
                return (
                  <div
                    key={`${item.dateISO}-${item.slot.id}`}
                    className={`relative flex items-center justify-between gap-3 overflow-hidden rounded-[22px] border px-3.5 py-2 ${
                      getSlotGlassClass(item.slot)
                    } ${item.isDone ? 'opacity-65' : 'opacity-100'}`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          triggerCompleteToggle(item.dateISO, item.slot, item.isDone)
                        }
                        aria-label={`Mark ${item.slot.title} complete`}
                        className={`tactile-press relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-2 before:content-[''] ${checkCls}`}
                      >
                        {item.isDone && <Check className="animate-check-pop h-3 w-3 stroke-[3]" />}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-bold text-[#07142B] dark:text-white ${
                            item.isDone ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {item.slot.title}
                        </p>
                        <p className="truncate text-[10.5px] text-[#0B234A]/72 dark:text-sky-100/75">
                          <span className={`font-semibold ${meta.text}`}>{meta.short}</span> ·{' '}
                          {item.dayLabel} ·{' '}
                          {school
                            ? 'Unlocked · +12 XP'
                            : item.slot.mode === 'physical'
                              ? 'Physical'
                              : 'Online'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                        {formatTime12h(item.slot.startTime)}
                      </p>
                      <p className="text-[10px] text-[#0B234A]/65 dark:text-sky-200/70">
                        {formatDuration(getDurationMinutes(item.slot.startTime, item.slot.endTime))}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Next Self-Study Focus Card */}
        <section
          className={`flex flex-col justify-between rounded-[34px] border p-5 lg:col-span-5 ${
            SUBJECT_GLASS_CARD[weeklySelfStudyFocus.recommendedSubject]
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#07142B] dark:text-white">
                <Compass className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
                <span>Next Self-Study Focus</span>
              </span>
              <span className="tabular-nums text-[10.5px] text-[#0B234A]/72 dark:text-sky-200/75">
                {weeklySelfStudyFocus.selfStudyRankings
                  .map(
                    (r) =>
                      `${SUBJECT_META[r.subject].short} ${r.selfStudyMins > 0 ? formatDuration(r.selfStudyMins) : '0m'}`,
                  )
                  .join(' · ')}
              </span>
            </div>

            <p className="mt-3 text-base font-bold text-[#07142B] dark:text-white">
              <span className={SUBJECT_META[weeklySelfStudyFocus.recommendedSubject].text}>
                {SUBJECT_META[weeklySelfStudyFocus.recommendedSubject].name}
              </span>
              {' · '}
              {weeklySelfStudyFocus.primaryTask.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#0B234A]/78 dark:text-sky-100/80">
              {weeklySelfStudyFocus.reason}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {onOpenWeeklyFocusSuggest && (
              <button
                type="button"
                onClick={() => {
                  haptics.tick();
                  onOpenWeeklyFocusSuggest();
                }}
                className="ios-glass-control min-h-[38px] rounded-full px-3.5 text-xs font-semibold text-[#07142B] transition-transform duration-100 active:scale-95 dark:text-sky-100"
              >
                Options
              </button>
            )}
            {onAcceptWeeklyFocusPlan && (
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onAcceptWeeklyFocusPlan(
                    weeklySelfStudyFocus.primaryTask,
                    weeklySelfStudyFocus.primaryTask.durationMins,
                  );
                }}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition-transform duration-100 active:scale-95 dark:bg-blue-500"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Schedule ({formatDuration(weeklySelfStudyFocus.primaryTask.durationMins)})</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Compact Past Weeks & Past Days History Modal */}
      <CrystalSheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-cyan-300">
              {historyTab === 'weeks' ? 'Weekly Progress Archive' : 'Daily Progress Archive'}
            </p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">
              {historyTab === 'weeks' ? 'Past Weeks History' : 'Past Days History'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            aria-label="Close history modal"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ios-glass-control mt-3 grid grid-cols-2 gap-1 rounded-full p-1">
          {(
            [
              { id: 'weeks', label: `Past Weeks (${pastWeeks.length})` },
              { id: 'days', label: `Past Days (${pastDays.length})` },
            ] as { id: 'weeks' | 'days'; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                haptics.tick();
                setHistoryTab(tab.id);
              }}
              className={`min-h-[32px] rounded-full text-xs font-semibold transition-colors ${
                historyTab === tab.id
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                  : 'text-[#0B234A]/75 dark:text-sky-200/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {historyTab === 'weeks' ? (
          pastWeeks.length === 0 ? (
            <div className="ios-glass-control mt-4 rounded-[24px] px-5 py-8 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/75">
              No past weeks recorded yet. Completed sessions roll into weekly stats every Monday.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="ios-glass-control grid grid-cols-4 gap-3 rounded-[24px] p-4">
                {[...pastWeeks]
                  .slice(0, 4)
                  .reverse()
                  .map((wk) => (
                    <div key={wk.weekStartISO} className="flex flex-col items-center gap-1.5">
                      <span className="tabular-nums text-xs font-bold text-[#07142B] dark:text-white">
                        {wk.completionPercent}%
                      </span>
                      <div className="flex h-24 w-full items-end rounded-[16px] bg-blue-500/15 p-1 dark:bg-sky-400/18">
                        <div
                          className="w-full rounded-[12px] bg-gradient-to-t from-blue-600 to-cyan-400"
                          style={{ height: `${Math.max(8, wk.completionPercent)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {wk.range.split('–')[0].trim()}
                      </span>
                    </div>
                  ))}
              </div>

              <div className="space-y-2">
                {pastWeeks.map((wk) => (
                  <div
                    key={wk.weekStartISO}
                    className="ios-glass-control flex items-center justify-between gap-3 rounded-[22px] px-4 py-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#07142B] dark:text-white">
                        {wk.label} · {wk.range}
                      </p>
                      <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {wk.tasksDone}/{wk.tasksTotal} tasks · {wk.selfHours}h self-study · {wk.hoursCompleted}h / {wk.hoursPlanned}h total
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${wk.gradeBadgeClass}`}
                      >
                        {wk.gradeLetter}
                      </span>
                      <span className="tabular-nums text-base font-bold text-blue-700 dark:text-cyan-300">
                        {wk.completionPercent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : pastDays.length === 0 ? (
          <div className="ios-glass-control mt-4 rounded-[24px] px-5 py-8 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/75">
            No daily study activity recorded yet.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="ios-glass-control grid grid-cols-5 gap-2 rounded-[24px] p-4">
              {[...pastDays]
                .slice(0, 5)
                .reverse()
                .map((d) => (
                  <div key={d.dateISO} className="flex flex-col items-center gap-1.5">
                    <span className="tabular-nums text-xs font-bold text-[#07142B] dark:text-white">
                      {d.completionPct}%
                    </span>
                    <div className="flex h-24 w-full items-end rounded-[14px] bg-blue-500/15 p-1 dark:bg-sky-400/18">
                      <div
                        className="w-full rounded-[10px] bg-gradient-to-t from-blue-600 to-cyan-400"
                        style={{ height: `${Math.max(8, d.completionPct)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-[#0B234A]/70 dark:text-sky-200/75">
                      {d.shortLabel}
                    </span>
                  </div>
                ))}
            </div>

            <div className="space-y-2">
              {pastDays.map((d) => {
                const dayGrade = evaluateDailyStudyGrade(d.selfStudiedMins, d.classStudiedMins);
                return (
                  <button
                    key={d.dateISO}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelectedDayOffset(diffDaysISO(todayISO, d.dateISO));
                      setAnalysisMode('daily');
                      setHistoryOpen(false);
                    }}
                    className="ios-glass-control flex w-full items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition-transform duration-100 active:scale-[0.98]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                        {d.fullLabel}
                      </p>
                      <p className="tabular-nums text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                        {d.doneSlots}/{d.totalSlots} slots · Self {d.selfStudiedMins > 0 ? formatDuration(d.selfStudiedMins) : '0m'}
                        {d.classStudiedMins > 0 ? ` · Class ${formatDuration(d.classStudiedMins)}` : ''}
                        {d.xpDelta !== 0 ? ` · ${d.xpDelta > 0 ? '+' : ''}${d.xpDelta} XP` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${dayGrade.badgeClass}`}
                      >
                        {dayGrade.letter}
                      </span>
                      <span className="tabular-nums text-base font-bold text-blue-700 dark:text-cyan-300">
                        {d.completionPct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CrystalSheet>

      {/* Quick-Add Sheet */}
      <CrystalSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} maxWidthClass="max-w-lg">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">Fast Capture from Home</p>
            <h2 className="text-lg font-semibold text-[#07142B] dark:text-white">Quick Add</h2>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label="Close Quick Add"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ios-glass-control mt-3.5 grid grid-cols-3 gap-1 rounded-full p-1">
          {(
            [
              { id: 'task', label: 'Task' },
              { id: 'slot', label: 'Study Slot' },
              { id: 'missed', label: 'Missed' },
            ] as { id: QuickAddKind; label: string }[]
          ).map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                haptics.tick();
                setQuickKind(k.id);
              }}
              className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                quickKind === k.id
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                  : 'text-[#0B234A]/75 dark:text-sky-200/80'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {!(quickKind === 'slot' && qaSlotCat === 'class' && qaIsSchool) && (
          <div className="ios-glass-control mt-3 grid grid-cols-3 gap-1 rounded-full p-1">
            {(['biology', 'physics', 'chemistry'] as SubjectId[]).map((subj) => {
              const meta = SUBJECT_META[subj];
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setQaSubject(subj);
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors ${
                    qaSubject === subj ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500' : meta.text
                  }`}
                >
                  {meta.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 space-y-3">
          {quickKind === 'slot' ? (
            <>
              <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'self-study', label: 'Self-Study' },
                    { id: 'class', label: 'One-Off Class' },
                  ] as { id: SlotCategory; label: string }[]
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setQaSlotCat(c.id);
                      if (c.id !== 'class') setQaIsSchool(false);
                    }}
                    className={`min-h-[32px] rounded-full text-xs font-semibold ${
                      qaSlotCat === c.id
                        ? 'bg-blue-600 text-white'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {qaSlotCat === 'class' && (
                <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setQaIsSchool(false);
                      if (qaTitle === 'School') setQaTitle('');
                    }}
                    className={`min-h-[32px] rounded-full text-xs font-semibold ${
                      !qaIsSchool
                        ? 'bg-blue-600 text-white'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    Subject Class
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setQaIsSchool(true);
                      setQaAutoBlock(false);
                      if (!qaTitle.trim()) setQaTitle('School');
                    }}
                    className={`min-h-[32px] rounded-full text-xs font-semibold ${
                      qaIsSchool
                        ? 'school-bar-gradient text-white shadow-sm'
                        : SCHOOL_VISUAL_META.text
                    }`}
                  >
                    School · Blue &amp; Gold
                  </button>
                </div>
              )}

              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder={
                  qaSlotCat === 'class' && qaIsSchool
                    ? 'School (or custom label)'
                    : 'Session focus (e.g., Unit 05 Past Paper)'
                }
                className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
              />

              <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-4 py-2.5">
                <span className="text-xs font-semibold text-[#07142B] dark:text-white">Date</span>
                <input
                  type="date"
                  value={qaSlotDate}
                  onChange={(e) => setQaSlotDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-blue-700 focus:outline-none dark:text-cyan-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQaClockTarget('start')}
                  className="ios-glass-control tabular-nums flex min-h-[42px] items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>Start: {formatTime12h(qaStart)}</span>
                  <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                </button>
                <button
                  type="button"
                  onClick={() => setQaClockTarget('end')}
                  className="ios-glass-control tabular-nums flex min-h-[42px] items-center justify-between rounded-full px-3.5 text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  <span>End: {formatTime12h(qaEnd)}</span>
                  <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-300" />
                </button>
              </div>

              {qaInvalidRange && (
                <p className="text-xs font-medium text-orange-600 dark:text-orange-300">
                  End time must be after start time.
                </p>
              )}

              {qaSlotCat === 'class' && qaIsSchool ? (
                <div className="ios-glass-school flex items-center justify-between rounded-full border px-4 py-2.5 text-xs font-semibold">
                  <span>Phone stays unlocked during School</span>
                  <span className="tabular-nums opacity-85">+12 XP flat</span>
                </div>
              ) : (
                <div className="ios-glass-control flex items-center justify-between rounded-full px-4 py-2.5">
                  <span className="text-xs font-medium text-[#07142B] dark:text-white">
                    Auto-Lock Phone
                  </span>
                  <LiquidSwitch
                    checked={qaAutoBlock}
                    onToggle={() => setQaAutoBlock((v) => !v)}
                    ariaLabel="Toggle Quick Add Auto Lock"
                    activeColorClass="bg-emerald-500"
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <input
                type="text"
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder={
                  quickKind === 'task'
                    ? 'Task title (e.g., 2022 MCQ Mistakes)'
                    : 'Missed lesson / homework title'
                }
                className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-sm text-[#07142B] placeholder:text-[#0B234A]/45 focus:outline-none dark:text-white dark:placeholder:text-sky-200/45"
              />
              {quickKind === 'missed' && (
                <div className="ios-glass-control grid grid-cols-2 gap-1 rounded-full p-1">
                  {(
                    [
                      { id: 'recording', label: 'Class Recording' },
                      { id: 'homework', label: 'Homework' },
                    ] as { id: MissedCategory; label: string }[]
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setQaMissedCat(c.id)}
                      className={`min-h-[32px] rounded-full text-xs font-semibold ${
                        qaMissedCat === c.id
                          ? 'bg-orange-500 text-white'
                          : 'text-[#0B234A]/75 dark:text-sky-200/80'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-2">
                  <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                    Due
                  </span>
                  <input
                    type="date"
                    value={qaDeadline}
                    onChange={(e) => setQaDeadline(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-blue-700 focus:outline-none dark:text-cyan-300"
                  />
                </div>

                <div className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-2">
                  <span className="text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                    Mins
                  </span>
                  <select
                    value={qaEstMins}
                    onChange={(e) => setQaEstMins(Number(e.target.value))}
                    className="bg-transparent text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                  >
                    {SUGGEST_SESSION_CHIPS.map((m) => (
                      <option
                        key={m}
                        value={m}
                        className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                      >
                        {formatDuration(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((imp) => (
                  <button
                    key={imp}
                    type="button"
                    onClick={() => setQaImportance(imp)}
                    className={`min-h-[30px] rounded-full text-[11px] font-semibold capitalize ${
                      qaImportance === imp
                        ? imp === 'urgent'
                          ? 'bg-rose-600 text-white'
                          : imp === 'high'
                            ? 'bg-orange-500 text-white'
                            : 'bg-blue-600 text-white'
                        : 'text-[#0B234A]/75 dark:text-sky-200/80'
                    }`}
                  >
                    {imp}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="text-[#0B234A]/70 dark:text-sky-200/75">
                  Completion Reward
                </span>
                <span className="tabular-nums">
                  +{quickKind === 'missed'
                    ? computeMissedItemReward({
                        category: qaMissedCat,
                        estimatedMins: qaEstMins,
                        playbackSpeed: qaMissedCat === 'recording' ? 1.5 : undefined,
                      }).xp
                    : computeTaskReward({
                        defaultSessionMins: qaEstMins,
                        importance: qaImportance,
                      }).xp}{' '}
                  XP
                </span>
              </div>
            </>
          )}
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          {onOpenPapers && (
            <button
              type="button"
              onClick={() => {
                setQuickAddOpen(false);
                onOpenPapers();
              }}
              className="ios-glass-control min-h-[44px] rounded-full px-4 text-xs font-semibold text-sky-700 dark:text-cyan-300"
            >
              Log Paper →
            </button>
          )}
          <button
            type="button"
            disabled={
              (!qaTitle.trim() && !(quickKind === 'slot' && qaSlotCat === 'class' && qaIsSchool)) ||
              (quickKind === 'slot' && qaInvalidRange)
            }
            onClick={handleSubmitQuickAdd}
            className="min-h-[44px] flex-1 rounded-full bg-blue-600 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
          >
            Save {quickKind === 'task' ? 'Task' : quickKind === 'slot' ? 'Study Slot' : 'Missed Item'}
          </button>
        </div>
      </CrystalSheet>

      <GlassTimePicker
        open={qaClockTarget !== null}
        label={qaClockTarget === 'start' ? 'Slot Start Time' : 'Slot End Time'}
        value={qaClockTarget === 'start' ? qaStart : qaEnd}
        onChange={(val) => {
          if (qaClockTarget === 'start') setQaStart(val);
          else setQaEnd(val);
        }}
        onClose={() => setQaClockTarget(null)}
      />

      {/* Partial Completion Sheet */}
      <CrystalSheet
        open={partialModalSlot !== null}
        onClose={() => setPartialModalSlot(null)}
        maxWidthClass="max-w-md"
      >
        {partialModalSlot && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  Log Completed Minutes (No Penalty)
                </p>
                <h3 className="mt-0.5 text-lg font-semibold">{partialModalSlot.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPartialModalSlot(null)}
                aria-label="Close incomplete sheet"
                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600 dark:text-cyan-300" />
              <input
                type="range"
                min={0}
                max={getDurationMinutes(partialModalSlot.startTime, partialModalSlot.endTime)}
                step={5}
                value={partialMinsInput}
                onChange={(e) => setPartialMinsInput(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <span className="tabular-nums min-w-[54px] text-right text-sm font-bold">
                {formatDuration(partialMinsInput)}
              </span>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPartialModalSlot(null)}
                className="ios-glass-control min-h-[46px] rounded-full px-5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onMarkSlotIncomplete(todayISO, partialModalSlot.id, partialMinsInput);
                  const linkedId = partialModalSlot.linkedTaskId;
                  setPartialModalSlot(null);
                  if (linkedId && onOpenPlannerForTask) {
                    onOpenPlannerForTask(linkedId);
                  }
                }}
                className="min-h-[46px] flex-1 rounded-full bg-blue-600 text-xs font-semibold text-white shadow-lg dark:bg-blue-500"
              >
                Save Progress
              </button>
            </div>
          </>
        )}
      </CrystalSheet>
    </div>
  );
});

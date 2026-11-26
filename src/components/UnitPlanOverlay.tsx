import {
  ArrowLeft,
  Award,
  BookCheck,
  CalendarPlus,
  Check,
  Clock,
  Flame,
  Gem,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  IMPORTANCE_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
  findSyllabusUnit,
} from '../data/previewData';
import {
  MissedLessonItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
} from '../types';
import { formatDeadlineRelative, formatShortDateISO } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  CRYSTAL_VALUES,
  XP_VALUES,
  computeSlotReward,
  computeTaskReward,
} from '../utils/progressionEngine';
import { formatDuration, formatTime12h } from '../utils/timeUtils';
import { CrystalWandIcon, SubjectCrystalIcon } from './CrystalIcons';

export type LinkedSlotStatus = 'completed' | 'partial' | 'overdue' | 'upcoming';

export interface LinkedSlotTimelineEntry {
  slot: TimetableSlot;
  dateISO: string;
  durationMins: number;
  loggedMins: number;
  status: LinkedSlotStatus;
  isUpNext: boolean;
}

export interface UnitPlanOverlayStats {
  timeline: LinkedSlotTimelineEntry[];
  completedCount: number;
  incompleteCount: number;
  overdueCount: number;
  upcomingCount: number;
  loggedMinutes: number;
  scheduledMinutes: number;
}

interface UnitPlanOverlayProps {
  task: StudyTask | null;
  stats: UnitPlanOverlayStats | null;
  missedItems: MissedLessonItem[];
  todayISO: string;
  unitCoveredMap: Record<string, boolean>;
  alreadySlotRewarded: boolean;
  rushActive?: boolean;
  onClose: () => void;
  onUpdateTask: (task: StudyTask) => void;
  onDeleteTask: (taskId: string) => void;
  onSuggestSlot: (task: StudyTask) => void;
  onToggleLinkedSlotComplete: (slot: TimetableSlot) => void;
  onOpenPartialModal: (slot: TimetableSlot, currentLoggedMins: number) => void;
  onDeleteLinkedSlot: (slotId: string) => void;
  onToggleUnitCovered: (unitId: string) => void;
  onOpenFocusRush?: () => void;
}

const SUBJECT_STAGE_THEME: Record<
  SubjectId,
  {
    orbA: string;
    orbB: string;
    ringGrad: [string, string, string];
    cometHex: string;
    ctaGrad: string;
    accentText: string;
    glowBorder: string;
    quote: string;
  }
> = {
  biology: {
    orbA: 'radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(34,211,238,0.14) 50%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(52,211,153,0.34) 0%, rgba(6,182,212,0.12) 50%, transparent 76%)',
    ringGrad: ['#10B981', '#34D399', '#22D3EE'],
    cometHex: '#6EE7B7',
    ctaGrad: 'from-emerald-600 via-teal-600 to-cyan-500 shadow-emerald-600/30',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    glowBorder: 'border-emerald-400/60 dark:border-emerald-400/45',
    quote: 'Every mechanism mastered in Biology locks in free structured marks.',
  },
  chemistry: {
    orbA: 'radial-gradient(circle, rgba(2,132,199,0.45) 0%, rgba(34,211,238,0.18) 50%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(14,165,233,0.36) 0%, rgba(16,185,129,0.12) 50%, transparent 76%)',
    ringGrad: ['#0284C7', '#0EA5E9', '#22D3EE'],
    cometHex: '#67E8F9',
    ctaGrad: 'from-sky-600 via-cyan-600 to-teal-500 shadow-sky-600/30',
    accentText: 'text-sky-700 dark:text-cyan-300',
    glowBorder: 'border-sky-400/60 dark:border-cyan-400/45',
    quote: 'Sharp stoichiometric precision & equations separate top Island Ranks.',
  },
  physics: {
    orbA: 'radial-gradient(circle, rgba(245,158,11,0.44) 0%, rgba(249,115,22,0.16) 50%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(251,146,60,0.34) 0%, rgba(251,191,36,0.14) 50%, transparent 76%)',
    ringGrad: ['#EA580C', '#F59E0B', '#FBBF24'],
    cometHex: '#FDE68A',
    ctaGrad: 'from-amber-500 via-orange-500 to-amber-600 shadow-amber-500/30',
    accentText: 'text-amber-700 dark:text-amber-300',
    glowBorder: 'border-amber-400/60 dark:border-amber-400/45',
    quote: 'Solve first principles cleanly—speed follows clarity.',
  },
};

export const UnitPlanOverlay = memo(function UnitPlanOverlay({
  task,
  stats,
  missedItems,
  todayISO,
  unitCoveredMap,
  alreadySlotRewarded,
  rushActive = false,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onSuggestSlot,
  onToggleLinkedSlotComplete,
  onOpenPartialModal,
  onDeleteLinkedSlot,
  onToggleUnitCovered,
  onOpenFocusRush,
}: UnitPlanOverlayProps) {
  const [checklistInput, setChecklistInput] = useState('');
  const [flashSubId, setFlashSubId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isOpen = Boolean(task && stats);

  useEffect(() => {
    setConfirmDelete(false);
  }, [task?.id]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  const computed = useMemo(() => {
    if (!task || !stats) return null;

    const subj = SUBJECT_META[task.subject];
    const stageTheme = SUBJECT_STAGE_THEME[task.subject];
    const unit = findSyllabusUnit(task.unitId);
    const imp = IMPORTANCE_META[task.importance ?? 'medium'];
    const deadlineLabel = formatDeadlineRelative(task.deadlineISO, todayISO);
    const unitCovered = unit ? Boolean(unitCoveredMap[unit.id]) : false;

    const totalSlots = stats.timeline.length;
    const completedSlots = stats.completedCount;
    const remainingSlots = Math.max(0, totalSlots - completedSlots);

    const doneSub = task.checklist.filter((c) => c.done).length;
    const totalSub = task.checklist.length;
    const remainingSub = Math.max(0, totalSub - doneSub);

    const totalUnitsOfWork = totalSlots + totalSub;
    const doneUnitsOfWork = completedSlots + doneSub;
    const overallPct =
      task.status === 'completed'
        ? 100
        : totalUnitsOfWork > 0
          ? Math.round((doneUnitsOfWork / totalUnitsOfWork) * 100)
          : task.targetMinutes && task.targetMinutes > 0
            ? Math.min(100, Math.round((stats.loggedMinutes / task.targetMinutes) * 100))
            : 0;

    let remainingSlotsXp = 0;
    let remainingSlotsCry = 0;
    for (const entry of stats.timeline) {
      if (entry.status !== 'completed') {
        const r = computeSlotReward(entry.slot, missedItems);
        remainingSlotsXp += rushActive ? r.xp * 2 : r.xp;
        remainingSlotsCry += r.cry;
      }
    }

    const wrapReward = computeTaskReward(task, {
      alreadySlotRewarded: alreadySlotRewarded || totalSlots > 0,
    });
    const wrapXp = task.status === 'active' ? (rushActive ? wrapReward.xp * 2 : wrapReward.xp) : 0;
    const wrapCry = task.status === 'active' ? wrapReward.cry : 0;

    const checklistXpLeft = remainingSub * XP_VALUES.checklistSubItem * (rushActive ? 2 : 1);
    const checklistCryLeft = remainingSub * CRYSTAL_VALUES.checklistSubItem;

    const unitXpLeft = unit && !unitCovered ? XP_VALUES.unitCovered * (rushActive ? 2 : 1) : 0;
    const unitCryLeft = unit && !unitCovered ? CRYSTAL_VALUES.unitCovered : 0;

    const totalXpAvailable = remainingSlotsXp + wrapXp + checklistXpLeft + unitXpLeft;
    const totalCryAvailable = remainingSlotsCry + wrapCry + checklistCryLeft + unitCryLeft;

    const nextActionEntry =
      stats.timeline.find((e) => e.status === 'overdue') ??
      stats.timeline.find((e) => e.isUpNext) ??
      stats.timeline.find((e) => e.status !== 'completed') ??
      null;

    let momentumHook = stageTheme.quote;
    if (task.status === 'completed') {
      momentumHook = `Unit conquered cleanly · ${formatDuration(stats.loggedMinutes)} deep focus banked.`;
    } else if (totalSlots > 0 && remainingSlots === 0) {
      momentumHook =
        remainingSub > 0
          ? `All ${totalSlots} study blocks crushed · ${remainingSub} micro-steps left before +${wrapXp} XP wrap-up!`
          : `Zero sessions remaining — lock this unit complete now for +${wrapXp} XP & +${wrapCry}💎.`;
    } else if (totalSlots > 0 && remainingSlots === 1) {
      momentumHook = `Final stretch: 1 session left to seal the entire plan and bank +${totalXpAvailable} XP.`;
    } else if (overallPct >= 50) {
      momentumHook = `Past halfway (${overallPct}%) — keep the chain rolling to bank +${totalXpAvailable} XP left inside.`;
    } else if (totalSlots > 0) {
      momentumHook = `Start the next block to unlock +${totalXpAvailable} XP & +${totalCryAvailable}💎 stacked inside this unit.`;
    }

    return {
      subj,
      stageTheme,
      unit,
      imp,
      deadlineLabel,
      unitCovered,
      totalSlots,
      completedSlots,
      remainingSlots,
      doneSub,
      totalSub,
      remainingSub,
      overallPct,
      remainingSlotsXp,
      remainingSlotsCry,
      wrapXp,
      wrapCry,
      checklistXpLeft,
      checklistCryLeft,
      unitXpLeft,
      unitCryLeft,
      totalXpAvailable,
      totalCryAvailable,
      nextActionEntry,
      momentumHook,
    };
  }, [
    task,
    stats,
    missedItems,
    todayISO,
    unitCoveredMap,
    alreadySlotRewarded,
    rushActive,
  ]);

  if (!task || !stats || !computed) return null;

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, computed.overallPct));
  const ringOffset = ringCircumference * (1 - clampedPct / 100);
  const cometAngleRad = ((clampedPct / 100) * 360 - 90) * (Math.PI / 180);
  const cometX = 72 + ringRadius * Math.cos(cometAngleRad);
  const cometY = 72 + ringRadius * Math.sin(cometAngleRad);

  const handleAddChecklist = () => {
    const clean = checklistInput.trim();
    if (!clean) return;
    haptics.tick();
    onUpdateTask({
      ...task,
      checklist: [
        ...task.checklist,
        {
          id: `chk-${Date.now()}`,
          text: clean,
          done: false,
        },
      ],
    });
    setChecklistInput('');
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${task.title} subject mission studio`}
      className="animate-overlay-in sheet-scroll fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-[#E4F1FF] text-[#07142B] dark:bg-[#020612] dark:text-white"
    >
      {/* Immersive Subject-Tinted Optical Prism Stage */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="animate-orb-a absolute -left-24 -top-24 h-96 w-96 rounded-full opacity-90"
          style={{ background: computed.stageTheme.orbA }}
        />
        <div
          className="animate-orb-b absolute -bottom-24 -right-24 h-[28rem] w-[28rem] rounded-full opacity-90"
          style={{ background: computed.stageTheme.orbB }}
        />
        <div className="arctic-grid-bg absolute inset-0 opacity-60" />
      </div>

      {/* Sticky Refractive Command Header */}
      <header className="ios-glass-topbar sticky top-0 z-20 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onClose();
            }}
            className="ios-glass-control tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-xs font-bold">
            <SubjectCrystalIcon subject={task.subject} className="h-4.5 w-4.5 shrink-0" />
            <span className={`truncate ${computed.subj.text}`}>
              {computed.subj.name}
              {computed.unit ? ` · ${computed.unit.code}` : ''}
            </span>
            {rushActive && (
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-600 dark:text-amber-300">
                <Zap className="h-3 w-3 fill-current" />
                2× Rush
              </span>
            )}
          </div>

          {task.status === 'active' ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task);
              }}
              className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r px-3.5 text-xs font-bold text-white shadow-md ${computed.stageTheme.ctaGrad}`}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add Session</span>
              <span className="sm:hidden">Book</span>
            </button>
          ) : (
            <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <Check className="h-4 w-4 stroke-[2.75]" />
              <span>Conquered</span>
            </span>
          )}
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-4xl space-y-4 px-4 pb-32 pt-4 sm:px-6">
        {/* HERO MASTERY CORE */}
        <section
          className={`ios-glass-hero ios-glass-prism-rim relative overflow-hidden rounded-[34px] border p-5 sm:p-6 ${computed.stageTheme.glowBorder}`}
        >
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            {/* Giant Orbiting Comet Progress Ring */}
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg className="h-36 w-36" viewBox="0 0 144 144" aria-hidden="true">
                <defs>
                  <linearGradient id="missionRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={computed.stageTheme.ringGrad[0]} />
                    <stop offset="55%" stopColor={computed.stageTheme.ringGrad[1]} />
                    <stop offset="100%" stopColor={computed.stageTheme.ringGrad[2]} />
                  </linearGradient>
                </defs>
                {/* Faint orbital hairline */}
                <circle
                  cx="72"
                  cy="72"
                  r={ringRadius - 9}
                  fill="none"
                  stroke={computed.stageTheme.cometHex}
                  strokeOpacity="0.28"
                  strokeWidth="1.25"
                  strokeDasharray="3 5"
                  className="animate-spin-cw origin-center"
                />
                {/* Track */}
                <circle
                  cx="72"
                  cy="72"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-[#0B234A]/10 dark:text-white/10"
                />
                {/* Active Liquid Arc */}
                <circle
                  cx="72"
                  cy="72"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#missionRingGrad)"
                  strokeWidth="10.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 72 72)"
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
                {/* Live Comet Tip Beacon */}
                {clampedPct > 0 && clampedPct < 100 && (
                  <g>
                    <circle
                      cx={cometX}
                      cy={cometY}
                      r="7"
                      fill={computed.stageTheme.cometHex}
                      fillOpacity="0.35"
                    />
                    <circle cx={cometX} cy={cometY} r="4" fill="#FFFFFF" />
                  </g>
                )}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <SubjectCrystalIcon subject={task.subject} className="mb-0.5 h-5 w-5" />
                <span className="tabular-nums text-2xl font-extrabold tracking-tight text-[#07142B] dark:text-white">
                  {computed.overallPct}%
                </span>
                <span className="tabular-nums text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/75">
                  {computed.totalSlots > 0
                    ? `${computed.completedSlots}/${computed.totalSlots} Days`
                    : `${computed.doneSub}/${computed.totalSub} Steps`}
                </span>
              </div>
            </div>

            {/* Motivational Headline + Clean Unboxed Metadata */}
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold sm:justify-start">
                <span className={computed.stageTheme.accentText}>{computed.imp.label}</span>
                {computed.deadlineLabel && (
                  <>
                    <span className="opacity-35" aria-hidden="true">·</span>
                    <span className="tabular-nums text-amber-700 dark:text-amber-300">
                      {computed.deadlineLabel}
                    </span>
                  </>
                )}
                {computed.totalXpAvailable > 0 && (
                  <>
                    <span className="opacity-35" aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3 w-3" />+{computed.totalXpAvailable} XP · +{computed.totalCryAvailable}💎 left
                    </span>
                  </>
                )}
              </div>

              <h1 className="heading-balance font-brand mt-1.5 text-xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-2xl">
                {task.title}
              </h1>

              {computed.unit && (
                <p className={`mt-0.5 text-xs font-semibold ${computed.stageTheme.accentText}`}>
                  {computed.unit.code}: {computed.unit.title}
                </p>
              )}

              <p className="mt-2 text-xs leading-relaxed text-[#0B234A]/80 dark:text-sky-100/85">
                {computed.momentumHook}
              </p>

              {/* High-Clarity Tabular Metrics */}
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                <div className="ios-glass-tile rounded-[20px] px-3 py-2 text-center sm:text-left">
                  <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                    Invested
                  </p>
                  <p className={`tabular-nums mt-0.5 text-sm font-extrabold ${computed.stageTheme.accentText}`}>
                    {formatDuration(stats.loggedMinutes)}
                  </p>
                </div>
                <div className="ios-glass-tile rounded-[20px] px-3 py-2 text-center sm:text-left">
                  <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                    Booked Left
                  </p>
                  <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#07142B] dark:text-white">
                    {formatDuration(stats.scheduledMinutes)}
                  </p>
                </div>
                <div className="ios-glass-tile rounded-[20px] px-3 py-2 text-center sm:text-left">
                  <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                    {task.targetMinutes ? 'Goal' : 'Steps'}
                  </p>
                  <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#07142B] dark:text-white">
                    {task.targetMinutes
                      ? formatDuration(task.targetMinutes)
                      : `${computed.doneSub}/${computed.totalSub}`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Multi-Day Streak Bar */}
          {stats.timeline.length > 0 && (
            <div className="mt-4 border-t border-white/35 pt-3.5 dark:border-sky-300/15">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                <span>Session Chain</span>
                <span className="tabular-nums">
                  {computed.completedSlots} of {computed.totalSlots} complete
                </span>
              </div>
              <div
                className="mt-2 grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(6, stats.timeline.length)}, minmax(0, 1fr))`,
                }}
              >
                {stats.timeline.map((entry, idx) => {
                  const barTone =
                    entry.status === 'completed'
                      ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                      : entry.status === 'partial'
                        ? 'bg-amber-400'
                        : entry.status === 'overdue'
                          ? 'bg-orange-500/85'
                          : entry.isUpNext
                            ? 'liquid-fill-wave bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.55)]'
                            : 'bg-[#0B234A]/15 dark:bg-sky-200/20';
                  return (
                    <div key={entry.slot.id} className="space-y-1 text-center">
                      <div className={`h-2.5 w-full rounded-full ${barTone}`} />
                      <p className="tabular-nums truncate text-[10px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                        D{idx + 1} · {formatShortDateISO(entry.dateISO)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* SPOTLIGHT "NEXT BEST MOVE" CARD */}
        {task.status === 'active' && (
          <section className="ios-glass-strong relative overflow-hidden rounded-[28px] p-4 sm:p-5">
            <span
              aria-hidden="true"
              className="animate-glint-pass pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B234A]/70 dark:text-cyan-300">
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                  <span>Next Best Move</span>
                </div>
                {computed.nextActionEntry ? (
                  <>
                    <p className="mt-0.5 text-sm font-bold text-[#07142B] dark:text-white">
                      {computed.nextActionEntry.status === 'overdue'
                        ? `Rescue overdue block (${computed.nextActionEntry.slot.day} ${formatShortDateISO(computed.nextActionEntry.dateISO)})`
                        : `${computed.nextActionEntry.slot.day} ${formatShortDateISO(computed.nextActionEntry.dateISO)} · ${formatTime12h(computed.nextActionEntry.slot.startTime)} (${formatDuration(computed.nextActionEntry.durationMins)})`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/80">
                      Lock this block in to keep your chain unbroken and stack XP toward today&apos;s grade.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-0.5 text-sm font-bold text-[#07142B] dark:text-white">
                      No upcoming block queued yet
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/80">
                      Drop your next focused session into an open slot around your classes.
                    </p>
                  </>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {computed.nextActionEntry ? (
                  <>
                    {onOpenFocusRush && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          onOpenFocusRush();
                        }}
                        className="ios-glass-control tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-[#07142B] dark:text-cyan-200"
                      >
                        <Zap className="h-3.5 w-3.5 text-amber-500" />
                        <span>Focus Rush</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.success();
                        onToggleLinkedSlotComplete(computed.nextActionEntry!.slot);
                      }}
                      className="tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white shadow-md shadow-emerald-600/25 dark:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      <span>Complete Now</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onSuggestSlot(task);
                    }}
                    className={`tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-md ${computed.stageTheme.ctaGrad}`}
                  >
                    <CrystalWandIcon className="h-4 w-4" />
                    <span>Smart Schedule</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* BOUNTY POOL BREAKDOWN (Clean Glass Tiles) */}
        <section className="ios-glass rounded-[28px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#07142B] dark:text-white">Unit Bounty Stack</h2>
              <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                Every check, session, and syllabus step pays out automatically
              </p>
            </div>
            <div className="tabular-nums flex items-center gap-3 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />+{computed.totalXpAvailable} XP
              </span>
              <span className="inline-flex items-center gap-1 text-sky-700 dark:text-cyan-300">
                <Gem className="h-3.5 w-3.5" />+{computed.totalCryAvailable}
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="ios-glass-tile rounded-[20px] p-3">
              <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Sessions Left
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-sky-700 dark:text-cyan-300">
                +{computed.remainingSlotsXp} XP
              </p>
              <p className="tabular-nums text-[10px] text-[#0B234A]/60 dark:text-sky-200/65">
                {computed.remainingSlots} left · +{computed.remainingSlotsCry}💎
              </p>
            </div>

            <div className="ios-glass-tile rounded-[20px] p-3">
              <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Sub-Steps
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                +{computed.checklistXpLeft} XP
              </p>
              <p className="tabular-nums text-[10px] text-[#0B234A]/60 dark:text-sky-200/65">
                {computed.remainingSub} left · +{computed.checklistCryLeft}💎
              </p>
            </div>

            <div className="ios-glass-tile rounded-[20px] p-3">
              <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Completion
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300">
                +{computed.wrapXp} XP
              </p>
              <p className="tabular-nums text-[10px] text-[#0B234A]/60 dark:text-sky-200/65">
                On finish · +{computed.wrapCry}💎
              </p>
            </div>

            <div className="ios-glass-tile rounded-[20px] p-3">
              <p className="text-[10.5px] font-semibold text-[#0B234A]/65 dark:text-sky-200/70">
                Syllabus Bonus
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-sky-700 dark:text-cyan-300">
                {computed.unit
                  ? computed.unitCovered
                    ? 'Claimed'
                    : `+${computed.unitXpLeft} XP`
                  : 'Optional'}
              </p>
              <p className="tabular-nums text-[10px] text-[#0B234A]/60 dark:text-sky-200/65">
                {computed.unit
                  ? computed.unitCovered
                    ? `${computed.unit.code} covered`
                    : `+${computed.unitCryLeft}💎 mastery`
                  : 'Link unit below'}
              </p>
            </div>
          </div>
        </section>

        {/* ILLUMINATED VERTICAL MILESTONE PATH */}
        <section className="ios-glass-strong rounded-[30px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold tracking-tight">
                Milestone Study Path ({stats.timeline.length}{' '}
                {stats.timeline.length === 1 ? 'Session' : 'Sessions'})
              </h2>
              <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                Connected timeline across study days
              </p>
            </div>

            {task.status === 'active' && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSuggestSlot(task);
                }}
                className="ios-glass-control tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-sky-700 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Day Session</span>
              </button>
            )}
          </div>

          {stats.timeline.length === 0 ? (
            <div className="ios-glass-tile mt-3 rounded-[24px] px-4 py-6 text-center">
              <Clock className="mx-auto h-7 w-7 text-sky-600/75 dark:text-cyan-300/80" />
              <p className="mt-2 text-xs font-bold">No Timetable sessions booked yet</p>
              <p className="mt-0.5 text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                Map study blocks across your week to light up Day 1, Day 2, Day 3 milestones here.
              </p>
              {task.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onSuggestSlot(task);
                  }}
                  className={`tactile-press mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-md ${computed.stageTheme.ctaGrad}`}
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Schedule First Session</span>
                </button>
              )}
            </div>
          ) : (
            <div className="relative mt-4 space-y-3 pl-5">
              {/* Vertical Illuminated Progression Beam */}
              <div
                aria-hidden="true"
                className="absolute bottom-6 left-[9px] top-6 w-[2px] rounded-full bg-gradient-to-b from-emerald-400/70 via-cyan-400/55 to-amber-400/40"
              />

              {stats.timeline.map((entry, idx) => {
                const slotReward = computeSlotReward(entry.slot, missedItems);
                const xpPreview = rushActive ? slotReward.xp * 2 : slotReward.xp;
                const isDone = entry.status === 'completed';
                const isPartial = entry.status === 'partial';
                const isOverdue = entry.status === 'overdue';

                const nodeStyle = isDone
                  ? 'bg-emerald-500 border-white text-white shadow-[0_0_12px_rgba(16,185,129,0.7)]'
                  : isPartial
                    ? 'bg-amber-500 border-white text-white'
                    : isOverdue
                      ? 'bg-orange-500 border-white text-white'
                      : entry.isUpNext
                        ? 'bg-cyan-400 border-white text-[#04143B] shadow-[0_0_14px_rgba(34,211,238,0.85)]'
                        : 'bg-sky-200 dark:bg-sky-900 border-sky-400/50';

                const cardSurface = isDone
                  ? 'border-emerald-400/55 bg-emerald-500/12 dark:border-emerald-400/35 dark:bg-emerald-500/14'
                  : isPartial
                    ? 'border-amber-400/55 bg-amber-500/12 dark:border-amber-400/35 dark:bg-amber-500/14'
                    : isOverdue
                      ? 'border-orange-400/55 bg-orange-500/12 dark:border-orange-400/35 dark:bg-orange-500/14'
                      : entry.isUpNext
                        ? 'border-cyan-400/75 bg-cyan-500/14 shadow-[0_0_20px_rgba(34,211,238,0.16)] dark:border-cyan-300/50 dark:bg-cyan-500/15'
                        : 'border-white/55 bg-white/40 dark:border-sky-300/20 dark:bg-sky-950/35';

                return (
                  <div key={entry.slot.id} className="relative">
                    {/* Timeline Node Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[21px] top-5 flex h-4 w-4 items-center justify-center rounded-full border-2 ${nodeStyle}`}
                    >
                      {isDone && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>

                    <div
                      className={`perf-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] border p-3.5 transition-colors ${cardSurface}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="tabular-nums text-[#07142B] dark:text-white">
                            Day {idx + 1} · {entry.slot.day} {formatShortDateISO(entry.dateISO)} ·{' '}
                            {formatTime12h(entry.slot.startTime)}
                          </span>
                          <span className="tabular-nums text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                            {formatDuration(entry.durationMins)}
                          </span>
                          {entry.slot.revisionStage && (
                            <span className="text-[10px] font-extrabold uppercase text-sky-700 dark:text-cyan-300">
                              {entry.slot.revisionStage}
                            </span>
                          )}
                        </div>

                        <div className="mt-1 text-[11px]">
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                              <Check className="h-3 w-3 stroke-[3]" />
                              Crushed ({formatDuration(entry.loggedMins)})
                            </span>
                          ) : isPartial ? (
                            <span className="tabular-nums font-bold text-amber-700 dark:text-amber-300">
                              Partial ({formatDuration(entry.loggedMins)} / {formatDuration(entry.durationMins)})
                            </span>
                          ) : isOverdue ? (
                            <span className="font-bold text-orange-700 dark:text-orange-300">
                              Overdue — Finish or Reschedule (+{xpPreview} XP)
                            </span>
                          ) : entry.isUpNext ? (
                            <span className="font-bold text-sky-700 dark:text-cyan-300">
                              Up Next · +{xpPreview} XP · +{slotReward.cry}💎
                            </span>
                          ) : (
                            <span className="text-[#0B234A]/70 dark:text-sky-200/75">
                              Scheduled · +{xpPreview} XP · +{slotReward.cry}💎
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.success();
                            onToggleLinkedSlotComplete(entry.slot);
                          }}
                          title={isDone ? 'Undo completion' : 'Mark session done'}
                          className={`tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-semibold ${
                            isDone
                              ? 'bg-emerald-500 text-white'
                              : 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isDone ? 'Done' : 'Complete'}</span>
                        </button>

                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              onOpenPartialModal(
                                entry.slot,
                                entry.loggedMins || Math.round(entry.durationMins / 2),
                              );
                            }}
                            title="Log partial study time"
                            className="tactile-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            onDeleteLinkedSlot(entry.slot.id);
                          }}
                          title="Remove slot from Timetable"
                          className="tactile-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/10 text-[#0B234A]/65 dark:text-sky-200/75"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {task.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onSuggestSlot(task);
                  }}
                  className="ios-glass-control tactile-press flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-sky-700 dark:text-cyan-300"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>+ Suggest &amp; Add Another Day Session</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Sub-Steps Checklist & Plan Controls */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="ios-glass rounded-[30px] p-4 sm:p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">Checklist &amp; Sub-Topics</p>
              <span className="tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                +{XP_VALUES.checklistSubItem} XP per step
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {task.checklist.length === 0 ? (
                <p className="ios-glass-tile rounded-[20px] px-3.5 py-3 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
                  Break this unit down into crisp steps (e.g., Theory summary, 2022 Paper II Q3).
                </p>
              ) : (
                task.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="ios-glass-control relative flex items-center justify-between gap-2 overflow-hidden rounded-full px-3.5 py-2"
                  >
                    {flashSubId === item.id && (
                      <span
                        aria-hidden="true"
                        className="animate-glint-pass pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        if (!item.done) {
                          setFlashSubId(item.id);
                          window.setTimeout(() => setFlashSubId(null), 900);
                        }
                        onUpdateTask({
                          ...task,
                          checklist: task.checklist.map((c) =>
                            c.id === item.id ? { ...c, done: !c.done } : c,
                          ),
                        });
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          item.done
                            ? 'animate-check-pop border-emerald-500 bg-emerald-500 text-white'
                            : 'border-sky-400/60'
                        }`}
                      >
                        {item.done && <Check className="h-3 w-3 stroke-[2.75]" />}
                      </span>
                      <span
                        className={`truncate text-xs ${
                          item.done ? 'line-through opacity-55' : 'font-medium'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTask({
                          ...task,
                          checklist: task.checklist.filter((c) => c.id !== item.id),
                        })
                      }
                      aria-label="Remove item"
                      className="text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={checklistInput}
                onChange={(e) => setChecklistInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && checklistInput.trim()) {
                    e.preventDefault();
                    handleAddChecklist();
                  }
                }}
                placeholder="Add sub-step (e.g., Past Paper 2021 Q4)..."
                className="ios-glass-control min-h-[42px] flex-1 rounded-full px-3.5 text-xs focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddChecklist}
                className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold"
              >
                Add
              </button>
            </div>

            <textarea
              rows={3}
              value={task.notes}
              onChange={(e) => onUpdateTask({ ...task, notes: e.target.value })}
              placeholder="Study notes (where you stopped, weak formulas, tricky questions)..."
              className="ios-glass-control mt-3 w-full rounded-[22px] px-3.5 py-2.5 text-xs focus:outline-none"
            />
          </section>

          <section className="ios-glass flex flex-col justify-between gap-3 rounded-[30px] p-4 sm:p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-sky-600 dark:text-cyan-300" />
                <p className="text-sm font-bold">Plan Controls</p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Syllabus Unit
                </label>
                <select
                  value={task.unitId ?? ''}
                  onChange={(e) =>
                    onUpdateTask({ ...task, unitId: e.target.value || undefined })
                  }
                  className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-3.5 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                >
                  <option
                    value=""
                    className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                  >
                    No Syllabus Unit
                  </option>
                  {SYLLABUS_UNITS[task.subject].map((u) => (
                    <option
                      key={u.id}
                      value={u.id}
                      className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                    >
                      {u.code}: {u.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Target Deadline
                </label>
                <input
                  type="date"
                  value={task.deadlineISO ?? ''}
                  min={todayISO}
                  onChange={(e) =>
                    onUpdateTask({ ...task, deadlineISO: e.target.value || undefined })
                  }
                  className="ios-glass-control tabular-nums mt-1 min-h-[42px] w-full rounded-full px-3.5 text-xs font-semibold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Priority Tier
                </label>
                <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                  {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((impKey) => (
                    <button
                      key={impKey}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        onUpdateTask({ ...task, importance: impKey });
                      }}
                      className={`min-h-[32px] rounded-full text-[11px] font-semibold transition-colors ${
                        (task.importance ?? 'medium') === impKey
                          ? IMPORTANCE_META[impKey].activeClass
                          : IMPORTANCE_META[impKey].text
                      }`}
                    >
                      {IMPORTANCE_META[impKey].short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Default Session (m)
                  </label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={task.defaultSessionMins}
                    onChange={(e) => {
                      const val = Math.max(15, Math.round(Number(e.target.value) || 30));
                      onUpdateTask({ ...task, defaultSessionMins: val });
                    }}
                    className="ios-glass-control tabular-nums mt-1 min-h-[40px] w-full rounded-full px-3 text-center text-xs font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Target Goal (hrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={
                      task.targetMinutes
                        ? Math.round((task.targetMinutes / 60) * 10) / 10
                        : ''
                    }
                    placeholder="Optional"
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdateTask({
                        ...task,
                        targetMinutes:
                          !isNaN(val) && val > 0 ? Math.round(val * 60) : undefined,
                      });
                    }}
                    className="ios-glass-control tabular-nums mt-1 min-h-[40px] w-full rounded-full px-3 text-center text-xs font-bold focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {computed.unit && (
              <div className="ios-glass-tile rounded-[22px] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#07142B] dark:text-white">
                      {computed.unit.code} Syllabus Mastery
                    </p>
                    <p className="truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                      {computed.unitCovered
                        ? 'Unit marked covered in Syllabus'
                        : `Earn +${XP_VALUES.unitCovered} XP & +${CRYSTAL_VALUES.unitCovered}💎`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.success();
                      onToggleUnitCovered(computed.unit!.id);
                    }}
                    className={`tactile-press inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ${
                      computed.unitCovered
                        ? 'bg-emerald-500 text-white'
                        : 'bg-sky-600 text-white dark:bg-cyan-500 dark:text-[#04143B]'
                    }`}
                  >
                    {computed.unitCovered ? (
                      <>
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        <span>Covered</span>
                      </>
                    ) : (
                      <>
                        <Award className="h-3.5 w-3.5" />
                        <span>Master Unit</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Floating Bottom Refractive Command Pill */}
      <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-30">
        <div className="ios-glass-dock ios-glass-prism-rim pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-full p-2">
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                haptics.tick();
                setConfirmDelete(true);
                window.setTimeout(() => setConfirmDelete(false), 3000);
                return;
              }
              haptics.tap();
              onDeleteTask(task.id);
              onClose();
            }}
            aria-label={confirmDelete ? 'Confirm delete unit plan' : 'Delete unit plan'}
            className={`tactile-press inline-flex h-[46px] shrink-0 items-center justify-center gap-1 rounded-full transition-colors ${
              confirmDelete
                ? 'bg-amber-600 px-3 text-[11px] font-bold text-white shadow-md'
                : 'ios-glass-control w-[46px] text-amber-700 dark:text-amber-300'
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            {confirmDelete && <span className="whitespace-nowrap">Confirm?</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.success();
              onUpdateTask({
                ...task,
                status: task.status === 'active' ? 'completed' : 'active',
              });
              onClose();
            }}
            className={`tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold shadow-lg ${
              task.status === 'active'
                ? 'bg-emerald-600 text-white shadow-emerald-600/25 dark:bg-emerald-500'
                : 'ios-glass-control text-[#07142B] dark:text-white'
            }`}
          >
            {task.status === 'active' ? (
              <>
                <BookCheck className="h-4 w-4" />
                <span className="truncate">Complete Unit (+{computed.wrapXp} XP)</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Unit Plan</span>
              </>
            )}
          </button>

          {task.status === 'active' && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task);
              }}
              className={`tactile-press inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-lg ${computed.stageTheme.ctaGrad}`}
            >
              <CalendarPlus className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">Schedule Next</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
});

import { ComponentType, memo } from 'react';
import { TabId } from '../types';
import { haptics } from '../utils/haptics';
import {
  CrystalHomeIcon,
  CrystalMissedIcon,
  CrystalPapersIcon,
  CrystalPlannerIcon,
  CrystalTimetableIcon,
} from './CrystalIcons';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  badges?: Partial<Record<TabId, number>>;
}

const NAV_ITEMS: {
  id: TabId;
  label: string;
  icon: ComponentType<{ active?: boolean; className?: string }>;
}[] = [
  { id: 'day', label: 'Home', icon: CrystalHomeIcon },
  { id: 'timetable', label: 'Timetable', icon: CrystalTimetableIcon },
  { id: 'planner', label: 'Planner', icon: CrystalPlannerIcon },
  { id: 'missed', label: 'Missed', icon: CrystalMissedIcon },
  { id: 'papers', label: 'Papers', icon: CrystalPapersIcon },
];

export const BottomNav = memo(function BottomNav({
  activeTab,
  onSelectTab,
  badges = {},
}: BottomNavProps) {
  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-40">
      <nav
        aria-label="Primary navigation"
        className="ios-glass-dock ios-glass-prism-rim pointer-events-auto relative mx-auto grid h-[66px] max-w-xl grid-cols-5 items-center rounded-full px-1.5 py-1"
      >
        {/* Dynamic Morphing Refractive Liquid Capsule */}
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
          }}
          className="pointer-events-none absolute bottom-1.5 left-1.5 top-1.5 w-[calc((100%-12px)/5)] px-0.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1.22,0.36,1)] will-change-transform"
        >
          <div
            className="relative flex h-full w-full flex-col items-center overflow-hidden rounded-full border border-white/95 bg-gradient-to-b from-white/90 via-cyan-50/55 to-emerald-50/35 shadow-[inset_0_2px_0_rgba(255,255,255,1)] dark:border-cyan-300/55 dark:from-cyan-400/30 dark:via-sky-500/20 dark:to-emerald-500/18 dark:shadow-[inset_0_2px_0_rgba(224,247,254,0.50)]"
            style={{ boxShadow: '0 8px 22px var(--studio-accent-glow)' }}
          >
            {/* Tri-Science Prism Accent Filament along top capsule arc */}
            <span
              className="mt-[3px] h-[3px] w-9 rounded-full"
              style={{
                background: 'linear-gradient(90deg, #10B981 0%, #22D3EE 52%, #F59E0B 100%)',
                boxShadow: '0 0 10px rgba(34, 211, 238, 0.72)',
              }}
            />
          </div>
        </div>

        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const badgeCount = badges[id] ?? 0;

          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (activeTab !== id) {
                  haptics.tick();
                  onSelectTab(id);
                }
              }}
              className={`tactile-press relative z-10 flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 pt-1 ${
                isActive
                  ? 'text-[#07142B] dark:text-white'
                  : 'text-[#0B234A]/68 hover:text-[#07142B] dark:text-sky-100/72 dark:hover:text-white'
              }`}
            >
              <span
                className={`relative flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${
                  isActive ? '-translate-y-0.5 scale-115' : 'scale-95 opacity-85'
                }`}
              >
                <Icon active={isActive} className="h-[20px] w-[20px]" />
                {badgeCount > 0 && (
                  <span
                    className={`tabular-nums absolute -right-2.5 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 text-[8px] font-bold text-white shadow-sm ${
                      id === 'missed'
                        ? 'bg-amber-500'
                        : id === 'papers'
                          ? 'bg-sky-600'
                          : 'bg-emerald-600'
                    }`}
                  >
                    {badgeCount > 9 ? '9+' : badgeCount}
                  </span>
                )}
              </span>

              <span
                className={`max-w-full truncate text-[10px] tracking-tight whitespace-nowrap transition-opacity duration-150 sm:text-[10.5px] ${
                  isActive ? 'font-bold opacity-100' : 'font-medium opacity-75'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});

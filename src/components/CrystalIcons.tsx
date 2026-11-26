import { memo } from 'react';
import { SubjectId } from '../types';

interface DockIconProps {
  active?: boolean;
  className?: string;
}

/**
 * Custom Multi-Layer Glassmorphic Duotone Crystal SVG Icons for v4.0.1
 * Translucent glass backplates + crisp luminous vectors + active core bloom.
 */

export const CrystalHomeIcon = memo(function CrystalHomeIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crystHomeFill" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" stopOpacity={active ? '0.92' : '0.32'} />
          <stop offset="50%" stopColor="#22D3EE" stopOpacity={active ? '0.95' : '0.36'} />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity={active ? '0.88' : '0.28'} />
        </linearGradient>
      </defs>
      <path
        d="M3.5 10.6L12 3.2L20.5 10.6V19.2C20.5 20.1 19.8 20.8 18.9 20.8H5.1C4.2 20.8 3.5 20.1 3.5 19.2V10.6Z"
        fill="url(#crystHomeFill)"
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
        strokeLinejoin="round"
      />
      <path
        d="M9.4 20.8V14.2C9.4 13.4 10.1 12.8 10.9 12.8H13.1C13.9 12.8 14.6 13.4 14.6 14.2V20.8"
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.45' : '0.18'}
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="8.8"
        r={active ? '1.55' : '1.15'}
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.95' : '0.55'}
      />
    </svg>
  );
});

export const CrystalTimetableIcon = memo(function CrystalTimetableIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crystGridFill" x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" stopOpacity={active ? '0.92' : '0.32'} />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity={active ? '0.92' : '0.26'} />
        </linearGradient>
      </defs>
      <rect
        x="3.2"
        y="4.4"
        width="17.6"
        height="16.4"
        rx="4.2"
        fill="url(#crystGridFill)"
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path d="M3.5 9.4H20.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.2 2.8V5.6M15.8 2.8V5.6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <rect x="6.5" y="11.8" width="4.4" height="3.2" rx="1.1" fill="#10B981" fillOpacity={active ? '0.95' : '0.5'} />
      <rect x="13" y="11.8" width="4.5" height="5.8" rx="1.2" fill="#F59E0B" fillOpacity={active ? '0.95' : '0.45'} />
      <rect x="6.5" y="16.2" width="4.4" height="2.2" rx="1" fill="#FFFFFF" fillOpacity={active ? '0.85' : '0.35'} />
    </svg>
  );
});

export const CrystalPlannerIcon = memo(function CrystalPlannerIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crystStackA" x1="4" y1="3" x2="20" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" stopOpacity={active ? '0.95' : '0.38'} />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity={active ? '0.88' : '0.30'} />
        </linearGradient>
      </defs>
      <path
        d="M12 3.2L20.5 7.7L12 12.2L3.5 7.7L12 3.2Z"
        fill="url(#crystStackA)"
        stroke="currentColor"
        strokeWidth={active ? '1.8' : '1.55'}
        strokeLinejoin="round"
      />
      <path
        d="M4.2 12.1L12 16.2L19.8 12.1"
        stroke="currentColor"
        strokeWidth={active ? '1.8' : '1.55'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 16.3L12 20.4L19.8 16.3"
        stroke={active ? '#F59E0B' : 'currentColor'}
        strokeWidth={active ? '2' : '1.55'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalMissedIcon = memo(function CrystalMissedIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crystMissedFill" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity={active ? '0.94' : '0.34'} />
          <stop offset="100%" stopColor="#FB923C" stopOpacity={active ? '0.88' : '0.26'} />
        </linearGradient>
      </defs>
      <rect
        x="3.2"
        y="4.2"
        width="17.6"
        height="15.6"
        rx="4.6"
        fill="url(#crystMissedFill)"
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path
        d="M10.1 8.8L16.1 12L10.1 15.2V8.8Z"
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.95' : '0.68'}
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalPapersIcon = memo(function CrystalPapersIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crystPapersFill" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity={active ? '0.92' : '0.32'} />
          <stop offset="100%" stopColor="#10B981" stopOpacity={active ? '0.88' : '0.26'} />
        </linearGradient>
      </defs>
      <rect
        x="4.2"
        y="3.2"
        width="15.6"
        height="17.6"
        rx="3.8"
        fill="url(#crystPapersFill)"
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path
        d="M8.3 15.8V13M12 15.8V9.4M15.7 15.8V11.2"
        stroke={active ? '#FFFFFF' : 'currentColor'}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="15.7" cy="7.4" r="1.25" fill="#F59E0B" />
    </svg>
  );
});

export const SubjectCrystalIcon = memo(function SubjectCrystalIcon({
  subject,
  className = 'h-5 w-5',
  isSchool = false,
}: {
  subject: SubjectId;
  className?: string;
  isSchool?: boolean;
}) {
  if (isSchool) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 3.2L21 7.6L12 12L3 7.6L12 3.2Z"
          fill="#2563EB"
          fillOpacity="0.35"
          stroke="#F59E0B"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M6.2 10V15.4C6.2 17.1 8.8 18.8 12 18.8C15.2 18.8 17.8 17.1 17.8 15.4V10"
          fill="#F59E0B"
          fillOpacity="0.22"
          stroke="#2563EB"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (subject === 'biology') {
    // Biomorphic Crystal Leaf / DNA Helix Node
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M7.2 3.5C7.2 8.2 16.8 9.2 16.8 14C16.8 17.5 11.4 19.6 7.2 20.5"
          stroke="#10B981"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M16.8 3.5C16.8 8.2 7.2 9.2 7.2 14C7.2 17.5 12.6 19.6 16.8 20.5"
          stroke="#34D399"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M8.5 7H15.5M9.2 12H14.8M8.5 17H15.5"
          stroke="#A7F3D0"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="2.2" fill="#10B981" fillOpacity="0.45" />
      </svg>
    );
  }

  if (subject === 'chemistry') {
    // Luminous Crystal Reaction Flask
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M9.2 3.5H14.8M10.2 3.5V8.6L5.2 17.1C4.5 18.3 5.3 19.8 6.7 19.8H17.3C18.7 19.8 19.5 18.3 18.8 17.1L13.8 8.6V3.5"
          fill="#0284C7"
          fillOpacity="0.22"
          stroke="#22D3EE"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7.2 14.5H16.8L18.1 16.8C18.5 17.6 17.9 18.5 17 18.5H7C6.1 18.5 5.5 17.6 5.9 16.8L7.2 14.5Z"
          fill="#0EA5E9"
          fillOpacity="0.68"
        />
        <circle cx="11" cy="12.2" r="1" fill="#67E8F9" />
        <circle cx="13.8" cy="15.8" r="0.9" fill="#FFFFFF" fillOpacity="0.9" />
      </svg>
    );
  }

  // Physics — Solar Orbital Atom & Energy Core
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <ellipse
        cx="12"
        cy="12"
        rx="9.2"
        ry="3.9"
        transform="rotate(34 12 12)"
        fill="#F59E0B"
        fillOpacity="0.14"
        stroke="#FB923C"
        strokeWidth="1.65"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9.2"
        ry="3.9"
        transform="rotate(-34 12 12)"
        fill="#FBBF24"
        fillOpacity="0.14"
        stroke="#F59E0B"
        strokeWidth="1.65"
      />
      <circle cx="12" cy="12" r="2.7" fill="#F97316" stroke="#FDE68A" strokeWidth="1.2" />
    </svg>
  );
});

export const CrystalWandIcon = memo(function CrystalWandIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 19.5L14.8 9.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M15.5 3.2L16.7 6.3L19.8 7.5L16.7 8.7L15.5 11.8L14.3 8.7L11.2 7.5L14.3 6.3L15.5 3.2Z"
        fill="#FBBF24"
        fillOpacity="0.85"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="14.5" r="1.4" fill="#22D3EE" />
      <circle cx="8.5" cy="6.2" r="1.1" fill="#10B981" />
    </svg>
  );
});

export const CrystalShieldIcon = memo(function CrystalShieldIcon({
  active = false,
  className = 'h-4 w-4',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.8L19.2 5.9V11.6C19.2 16.2 16.1 19.9 12 21.3C7.9 19.9 4.8 16.2 4.8 11.6V5.9L12 2.8Z"
        fill={active ? '#10B981' : '#0284C7'}
        fillOpacity={active ? '0.45' : '0.26'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {active ? (
        <path
          d="M8.8 12.1L11 14.3L15.4 9.7"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx="12" cy="11.6" r="2" fill="currentColor" fillOpacity="0.72" />
      )}
    </svg>
  );
});

export const CrystalPaletteIcon = memo(function CrystalPaletteIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.2L19.5 11.8C20.2 12.6 20.2 13.8 19.5 14.6L14.6 19.9C13.2 21.4 10.8 21.4 9.4 19.9L4.5 14.6C3.8 13.8 3.8 12.6 4.5 11.8L12 3.2Z"
        fill="#22D3EE"
        fillOpacity="0.28"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="9.6" cy="13.2" r="1.45" fill="#10B981" />
      <circle cx="12" cy="10.2" r="1.45" fill="#0EA5E9" />
      <circle cx="14.4" cy="13.2" r="1.45" fill="#F59E0B" />
    </svg>
  );
});

export const CrystalHourglassIcon = memo(function CrystalHourglassIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="9.8"
        stroke="#22D3EE"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeDasharray="3 3"
        className="animate-spin-cw"
      />
      <path
        d="M7.8 5.2H16.2M7.8 18.8H16.2M8.8 5.2C8.8 8.8 12 10.5 12 12C12 13.5 8.8 15.2 8.8 18.8M15.2 5.2C15.2 8.8 12 10.5 12 12C12 13.5 15.2 15.2 15.2 18.8"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path d="M9.8 17.5H14.2L12 14.4L9.8 17.5Z" fill="#F59E0B" />
    </svg>
  );
});

import React, { useEffect } from 'react';
import { motion, useAnimationControls, useMotionValue, useTransform } from 'framer-motion';
import { Clock, Info, MapPin, Sparkles, Users } from 'lucide-react';

const AVATAR_GRADIENTS = [
  'from-emerald-500 to-teal-600',
  'from-indigo-500 to-violet-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-blue-600',
];

function getInitials(name = '?') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
}

function getGradient(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_GRADIENTS.length;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function scoreColorClass(score) {
  if (score >= 75) return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
  if (score >= 55) return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40';
  return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
}

export default function SwipeCard({
  card,
  isTop,
  stackIndex,
  isSubmitting,
  programmaticAction,
  onSwipeAttempt,
  onOpenWhySheet,
}) {
  const controls = useAnimationControls();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-16, 16]);
  const likeOpacity = useTransform(x, [35, 130], [0, 1]);
  const passOpacity = useTransform(x, [-130, -35], [1, 0]);

  const isTeam = card.targetType === 'TEAM';
  const subject = isTeam ? card.team : card.profile;
  const displayName = subject?.name || 'Teammate';
  const roles = isTeam ? subject?.openRoles || [] : subject?.roles || [];
  const needsOrFilled = isTeam ? subject?.filledRoles || [] : subject?.needs || [];
  const skills = isTeam ? [] : subject?.skills || [];
  const interests = subject?.interests || [];
  const availability = subject?.availability || [];
  const locationText = [subject?.college, subject?.city].filter(Boolean).join(' • ');

  // Trigger fly-out animation when parent sends a keyboard/button action,
  // but spring right back if server submission fails (parent clears programmaticAction).
  useEffect(() => {
    if (!isTop) return;

    if (!programmaticAction) {
      controls.start({
        x: 0,
        y: 0,
        rotate: 0,
        opacity: 1,
        scale: 1,
        transition: { type: 'spring', stiffness: 360, damping: 28 },
      });
      return;
    }

    const direction = programmaticAction === 'PASS' ? -420 : 420;
    const tilt = programmaticAction === 'PASS' ? -18 : 18;
    controls.start({
      x: direction,
      rotate: tilt,
      opacity: 0.25,
      transition: { duration: 0.22, ease: 'easeOut' },
    });
  }, [programmaticAction, isTop, controls]);

  async function handleDragEnd(_event, info) {
    if (!isTop || isSubmitting) return;

    const offsetX = info.offset.x;
    const velocityX = info.velocity.x;
    const swipedRight = offsetX > 115 || (offsetX > 55 && velocityX > 500);
    const swipedLeft = offsetX < -115 || (offsetX < -55 && velocityX < -500);

    if (swipedRight) {
      await controls.start({
        x: 420,
        rotate: 18,
        opacity: 0.25,
        transition: { duration: 0.2 },
      });
      const ok = await onSwipeAttempt(card, 'LIKE');
      if (!ok) {
        // Server failed -> spring back so card is never silently lost
        controls.start({
          x: 0,
          rotate: 0,
          opacity: 1,
          transition: { type: 'spring', stiffness: 360, damping: 25 },
        });
      }
      return;
    }

    if (swipedLeft) {
      await controls.start({
        x: -420,
        rotate: -18,
        opacity: 0.25,
        transition: { duration: 0.2 },
      });
      const ok = await onSwipeAttempt(card, 'PASS');
      if (!ok) {
        controls.start({
          x: 0,
          rotate: 0,
          opacity: 1,
          transition: { type: 'spring', stiffness: 360, damping: 25 },
        });
      }
      return;
    }

    // Threshold not crossed -> spring back to center
    controls.start({
      x: 0,
      rotate: 0,
      transition: { type: 'spring', stiffness: 420, damping: 28 },
    });
  }

  const stackScale = 1 - stackIndex * 0.04;
  const stackTranslateY = stackIndex * 12;

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        zIndex: 30 - stackIndex,
      }}
      initial={{ scale: stackScale, y: stackTranslateY, opacity: stackIndex === 0 ? 1 : 0.85 }}
      animate={
        isTop
          ? controls
          : {
              scale: stackScale,
              y: stackTranslateY,
              opacity: stackIndex === 1 ? 0.88 : 0.72,
              transition: { type: 'spring', stiffness: 300, damping: 26 },
            }
      }
      drag={isTop && !isSubmitting ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      whileTap={isTop ? { cursor: 'grabbing' } : undefined}
      className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-700/80 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 p-5 shadow-2xl shadow-black/60 select-none ${
        isTop ? 'cursor-grab' : 'pointer-events-none'
      }`}
    >
      {/* LIKE / PASS Gesture Stamps */}
      {isTop && (
        <>
          <motion.div
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute top-7 left-6 z-20 -rotate-12 rounded-xl border-4 border-emerald-400 bg-emerald-500/15 px-4 py-1 text-2xl font-black tracking-widest text-emerald-300"
          >
            LIKE
          </motion.div>
          <motion.div
            style={{ opacity: passOpacity }}
            className="pointer-events-none absolute top-7 right-6 z-20 rotate-12 rounded-xl border-4 border-rose-400 bg-rose-500/15 px-4 py-1 text-2xl font-black tracking-widest text-rose-300"
          >
            PASS
          </motion.div>
        </>
      )}

      {/* Header: Avatar, Name, Team/Builder Pill, Compatibility Score */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {subject?.avatarUrl ? (
              <img
                src={subject.avatarUrl}
                alt={displayName}
                className="h-16 w-16 rounded-2xl object-cover ring-2 ring-slate-700"
              />
            ) : (
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${getGradient(
                  displayName
                )} text-xl font-bold text-white shadow-lg`}
              >
                {isTeam ? <Users className="h-7 w-7" /> : getInitials(displayName)}
              </div>
            )}

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white">{displayName}</h3>
                {isTeam && (
                  <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-400/30">
                    TEAM {subject?.memberCount || 1}/{subject?.maxSize || 4}
                  </span>
                )}
              </div>

              {isTeam && subject?.captainName && (
                <p className="text-xs text-slate-400">Captain: {subject.captainName}</p>
              )}

              {locationText && (
                <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  <span>{locationText}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenWhySheet(card);
            }}
            className={`group flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-sm font-bold transition hover:scale-105 ${scoreColorClass(
              card.compatibilityScore
            )}`}
            title="See compatibility breakdown"
          >
            <Sparkles className="h-4 w-4" />
            <span>{card.compatibilityScore}%</span>
            <Info className="h-3.5 w-3.5 opacity-75 group-hover:opacity-100" />
          </button>
        </div>

        {/* Bio / Top Reason Banner */}
        {subject?.bio ? (
          <p className="line-clamp-2 text-sm leading-relaxed text-slate-300">{subject.bio}</p>
        ) : (
          card.reasons?.[0] && (
            <p className="rounded-xl bg-slate-800/70 px-3 py-2 text-xs font-medium text-emerald-300">
              {card.reasons[0]}
            </p>
          )
        )}

        {/* Roles & Needs */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-800/50 p-3">
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {isTeam ? 'Open Roles' : 'Roles'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {roles.length > 0 ? (
                roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30"
                  >
                    {r}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">Flexible</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-800/50 p-3">
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {isTeam ? 'Filled Roles' : 'Looking For'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {needsOrFilled.length > 0 ? (
                needsOrFilled.map((n) => (
                  <span
                    key={n}
                    className="rounded-lg bg-indigo-500/15 px-2 py-0.5 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30"
                  >
                    {n}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">Open</span>
              )}
            </div>
          </div>
        </div>

        {/* Skills with 1-5 level indicators */}
        {skills.length > 0 && (
          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Skills & Proficiency
            </p>
            <div className="space-y-1.5">
              {skills.slice(0, 3).map((sk) => {
                const label = typeof sk === 'string' ? sk : sk.name;
                const level = typeof sk === 'object' ? Math.min(5, Math.max(1, Number(sk.level) || 3)) : 3;
                return (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-xl bg-slate-800/40 px-3 py-1.5"
                  >
                    <span className="text-xs font-medium text-slate-200">{label}</span>
                    <div className="flex items-center gap-1" aria-label={`Level ${level} of 5`}>
                      {[1, 2, 3, 4, 5].map((dot) => (
                        <span
                          key={dot}
                          className={`h-1.5 w-3.5 rounded-full ${
                            dot <= level ? 'bg-cyan-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Interests */}
        {interests.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {interests.map((interest) => (
              <span
                key={interest}
                className="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-0.5 text-xs text-slate-300"
              >
                #{interest}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Availability + Why-this-person trigger */}
      <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-slate-500" />
          {availability.length > 0 ? (
            availability.slice(0, 3).map((slot) => (
              <span
                key={slot}
                className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300"
              >
                {typeof slot === 'string' ? slot.replace(/_/g, ' ') : `${slot.day} ${slot.slot}`}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-500">Flexible schedule</span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenWhySheet(card);
          }}
          className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
        >
          Why this match?
        </button>
      </div>
    </motion.div>
  );
}

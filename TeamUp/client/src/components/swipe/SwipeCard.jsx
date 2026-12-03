import { motion, useMotionValue, useTransform } from 'framer-motion';

export default function SwipeCard({ card, onSwipe, onOpenWhy, disabled }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-14, 0, 14]);
  const likeOpacity = useTransform(x, [35, 130], [0, 1]);
  const passOpacity = useTransform(x, [-130, -35], [1, 0]);

  function handleDragEnd(_event, info) {
    if (disabled) return;
    if (info.offset.x > 110 || info.velocity.x > 450) {
      onSwipe('LIKE');
    } else if (info.offset.x < -110 || info.velocity.x < -450) {
      onSwipe('PASS');
    }
  }

  const initials = (card.name ?? 'B')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <motion.article
      key={card.id}
      style={{ x, rotate }}
      drag={disabled ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      initial={{ scale: 0.96, opacity: 0, y: 12 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
      className="relative w-full max-w-md mx-auto rounded-3xl bg-white border border-[#e9e7f2] shadow-xl overflow-hidden select-none touch-pan-y"
    >
      <motion.span
        style={{ opacity: likeOpacity }}
        className="pointer-events-none absolute top-5 left-5 z-10 rounded-xl border-4 border-[#22c55e] px-3 py-1 text-lg font-extrabold tracking-wider text-[#22c55e] -rotate-12 bg-white/90"
      >
        LIKE
      </motion.span>
      <motion.span
        style={{ opacity: passOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-10 rounded-xl border-4 border-[#94a3b8] px-3 py-1 text-lg font-extrabold tracking-wider text-[#94a3b8] rotate-12 bg-white/90"
      >
        PASS
      </motion.span>

      <div className="bg-gradient-to-br from-[#4f46e5] via-[#6366f1] to-[#ff5a5f] p-5 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {card.photoUrl ? (
            <img
              src={card.photoUrl}
              alt={card.name}
              className="h-14 w-14 rounded-2xl object-cover border-2 border-white/60 shrink-0"
            />
          ) : (
            <div className="h-14 w-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-lg font-extrabold shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                {card.type === 'TEAM' ? `Team · ${card.memberCount}/${card.maxSize}` : 'Builder'}
              </span>
              {card.mode && <span className="text-xs text-white/85">{card.mode}</span>}
            </div>
            <h2 className="text-xl font-extrabold truncate">{card.name}</h2>
            {(card.college || card.city) && (
              <p className="text-xs text-white/85 truncate">
                {[card.college, card.city].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenWhy}
          className="shrink-0 rounded-2xl bg-white text-[#1e1b35] px-3 py-2 text-center shadow-md hover:scale-105 transition"
          aria-label={`Compatibility score ${card.score}%. Open breakdown.`}
        >
          <span className="block text-xl font-black leading-none text-[#4f46e5]">{card.score}%</span>
          <span className="block text-[10px] font-bold uppercase text-[#636178] mt-0.5">Why?</span>
        </button>
      </div>

      <div className="p-5 grid gap-4">
        <p className="text-sm text-[#1e1b35] font-medium leading-snug">
          {card.headline || 'Ready to ship a great hackathon project.'}
        </p>

        {card.roles?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {card.roles.map((role) => (
              <span
                key={role}
                className="rounded-full bg-[#f1efff] text-[#4f46e5] px-2.5 py-0.5 text-xs font-bold"
              >
                {role}
              </span>
            ))}
          </div>
        )}

        {card.topSkills?.length > 0 && (
          <div className="grid gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#636178]">Top skills</span>
            {card.topSkills.map((skill) => (
              <div key={skill.name} className="grid grid-cols-[1fr_auto] items-center gap-3 text-xs">
                <span className="font-semibold text-[#1e1b35] truncate">{skill.name}</span>
                <div className="flex items-center gap-1.5">
                  <div className="w-24 h-2 rounded-full bg-[#e9e7f2] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4f46e5] to-[#ff5a5f]"
                      style={{ width: `${(skill.level / 5) * 100}%` }}
                    />
                  </div>
                  <span className="w-6 text-right text-[#636178] font-bold">{skill.level}/5</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#e9e7f2]">
          <div>
            <span className="block font-bold uppercase text-[#636178] mb-1">Interests</span>
            <p className="text-[#1e1b35]">{card.interests?.join(', ') || 'Open'}</p>
          </div>
          <div>
            <span className="block font-bold uppercase text-[#636178] mb-1">Availability</span>
            <p className="text-[#1e1b35]">{card.availability?.join(', ') || 'Flexible'}</p>
          </div>
        </div>

        {card.why?.reasons?.length > 0 && (
          <div className="rounded-xl bg-[#fafafb] border border-[#e9e7f2] px-3 py-2 text-xs text-[#4f46e5] font-medium">
            {card.why.reasons.slice(0, 2).join(' · ')}
          </div>
        )}
      </div>
    </motion.article>
  );
}

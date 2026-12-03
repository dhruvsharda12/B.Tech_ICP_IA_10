import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

export default function MatchOverlay({ match, me, onKeepSwiping }) {
  if (!match) return null;
  const peerName = match.peer?.displayName ?? 'your new teammate';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-[#1e1b35]/95 via-[#312e81]/95 to-[#9a2438]/90 p-4 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="New match"
    >
      <motion.div
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="w-full max-w-md rounded-3xl bg-white/10 backdrop-blur-lg border border-white/20 p-7 text-center grid gap-5"
      >
        <span className="mx-auto rounded-full bg-[#22c55e] px-4 py-1 text-xs font-extrabold uppercase tracking-widest text-white">
          Mutual Right-Swipe
        </span>
        <h2 className="text-3xl font-black tracking-tight">It&apos;s a match!</h2>
        <p className="text-sm text-white/85">
          You and <strong>{peerName}</strong> liked each other. Chat and GitHub/LinkedIn links are now unlocked.
        </p>

        <div className="flex items-center justify-center gap-4 py-2">
          <div className="h-16 w-16 rounded-full bg-[#4f46e5] border-2 border-white flex items-center justify-center text-xl font-bold">
            {(me?.displayName ?? me?.name ?? 'Y').slice(0, 1).toUpperCase()}
          </div>
          <span className="text-2xl font-black text-[#22c55e]">⚡</span>
          <div className="h-16 w-16 rounded-full bg-[#ff5a5f] border-2 border-white flex items-center justify-center text-xl font-bold">
            {peerName.slice(0, 1).toUpperCase()}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to={`/chat/${match.matchId}`}
            className="rounded-xl bg-[#22c55e] hover:bg-[#16a34a] px-5 py-2.5 font-bold text-white shadow-lg"
          >
            Say hi
          </Link>
          <button
            type="button"
            onClick={onKeepSwiping}
            className="rounded-xl bg-white/15 hover:bg-white/25 px-5 py-2.5 font-semibold text-white border border-white/30"
          >
            Keep swiping
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

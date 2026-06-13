import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export function Preloader({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const steps = [
      { target: 30,  delay: 200 },
      { target: 55,  delay: 400 },
      { target: 80,  delay: 300 },
      { target: 95,  delay: 500 },
      { target: 100, delay: 200 },
    ];
    let elapsed = 0;
    steps.forEach(({ target, delay }) => {
      elapsed += delay;
      setTimeout(() => {
        setProgress(target);
        if (target === 100) {
          setTimeout(() => {
            setDone(true);
            setTimeout(onComplete, 600);
          }, 400);
        }
      }, elapsed);
    });
  }, [onComplete]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
          style={{ background: '#060B18' }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
        >
          {/* Grid background */}
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            backgroundImage: 'linear-gradient(rgba(108,99,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(108,99,255,0.04) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }} />

          {/* Radial glow */}
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%,-50%)',
            width: 700, height: 700, pointerEvents: 'none',
            background: 'radial-gradient(circle, rgba(108,99,255,0.1) 0%, transparent 65%)',
          }} />

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center relative z-10"
          >
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="font-mono text-xs tracking-[0.5em] mb-8"
              style={{ color: 'rgba(108,99,255,0.65)', fontFamily: 'JetBrains Mono' }}
            >
              AI-NATIVE CRM PLATFORM
            </motion.p>

            <h1
              className="font-serif mb-14"
              style={{
                fontSize: 56,
                fontWeight: 700,
                letterSpacing: '-1.5px',
                background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 55%, #E8ECFF 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                fontFamily: 'Space Grotesk',
              }}
            >
              XENO Studio
            </h1>

            <div className="w-72 mx-auto">
              <div
                className="w-full rounded-full mb-3 overflow-hidden"
                style={{ height: 2, background: 'rgba(232,236,255,0.07)' }}
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, #6C63FF, #00D4FF)',
                    boxShadow: '0 0 12px rgba(108,99,255,0.6)',
                    transformOrigin: 'left',
                  }}
                  animate={{ scaleX: progress / 100 }}
                  transition={{ ease: 'easeOut', duration: 0.4 }}
                />
              </div>
              <div className="flex justify-between items-center">
                <span
                  className="font-mono text-xs"
                  style={{ color: 'rgba(232,236,255,0.3)', fontFamily: 'JetBrains Mono' }}
                >
                  Initializing systems
                </span>
                <span
                  className="font-mono text-xs"
                  style={{ color: '#6C63FF', fontFamily: 'JetBrains Mono' }}
                >
                  {progress}%
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

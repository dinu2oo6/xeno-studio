import { useState } from 'react';
import { motion } from 'framer-motion';
import { signInWithGoogle } from '@/lib/auth';

export function LoginScreen() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center overflow-hidden"
      style={{ background: '#060B18' }}
    >
      {/* Grid background */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        backgroundImage: 'linear-gradient(rgba(108,99,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(108,99,255,0.04) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }} />
      <div style={{
        position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
        width: 700, height: 700, pointerEvents: 'none',
        background: 'radial-gradient(circle, rgba(108,99,255,0.12) 0%, transparent 65%)',
      }} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center relative z-10 px-8"
      >
        <div
          className="w-14 h-14 mx-auto mb-6 flex items-center justify-center rounded-2xl font-bold text-2xl"
          style={{
            background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 100%)',
            color: '#fff',
            fontFamily: 'Space Grotesk',
            boxShadow: '0 0 32px rgba(108,99,255,0.55)',
          }}
        >
          X
        </div>

        <h1
          className="font-serif mb-3"
          style={{
            fontSize: 44, fontWeight: 700, letterSpacing: '-1px',
            background: 'linear-gradient(135deg, #6C63FF 0%, #00D4FF 55%, #E8ECFF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
          }}
        >
          XENO Studio
        </h1>
        <p className="text-sm mb-10" style={{ color: 'rgba(232,236,255,0.45)' }}>
          AI-native CRM for Vibe &amp; Co. — sign in to manage audiences and campaigns
        </p>

        <motion.button
          whileHover={{ scale: 1.03, boxShadow: '0 8px 40px rgba(108,99,255,0.35)' }}
          whileTap={{ scale: 0.97 }}
          onClick={handleSignIn}
          disabled={busy}
          className="flex items-center gap-3 mx-auto px-7 py-3.5 rounded-2xl text-sm font-medium"
          style={{
            background: '#FFFFFF',
            color: '#1a1a1a',
            border: 'none',
            cursor: busy ? 'wait' : 'pointer',
            fontFamily: 'Inter',
          }}
        >
          {/* Google G */}
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 18.9 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/>
          </svg>
          {busy ? 'Signing in…' : 'Continue with Google'}
        </motion.button>

        {error && (
          <p className="text-xs mt-6 max-w-sm mx-auto" style={{ color: '#FF4D6A' }}>{error}</p>
        )}

        <p className="font-mono text-xs mt-14 tracking-widest" style={{ color: 'rgba(232,236,255,0.2)', fontFamily: 'JetBrains Mono' }}>
          SECURED WITH GOOGLE OAUTH 2.0
        </p>
      </motion.div>
    </div>
  );
}

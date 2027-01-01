'use client';
import { type FormEvent, useEffect, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { BriefcaseBusiness, Chrome, LoaderCircle, Mail, LockKeyhole } from 'lucide-react';

export default function LoginPage() {
  const [mode, setMode] = useState<'signin'|'signup'|'reset'|'update'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  useEffect(() => { if (new URLSearchParams(location.search).get('recovery') === '1') setMode('update'); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === 'update') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage('Password updated. You can now sign in with your new password.');
        setMode('signin'); setPassword('');
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback` } });
        if (error) throw error;
        setMessage('Account created. Check your email to confirm your address.');
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/login%3Frecovery%3D1` });
        if (error) throw error;
        setMessage('If an account exists for this email, a password reset link has been sent.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const requestedNext = new URLSearchParams(location.search).get('next') || '/'; const next = requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : '/'; location.assign(next);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Authentication failed.'); }
    finally { setBusy(false); }
  }
  async function google() {
    try { setBusy(true); const supabase = createSupabaseBrowserClient(); const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback` } }); if (error) throw error; }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Google sign-in failed.'); setBusy(false); }
  }
  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span><BriefcaseBusiness size={22}/></span><div><b>CareerDesk</b><small>by Global Consultancy Bureau</small></div></div><div className="auth-intro"><span className="eyebrow">YOUR CAREER WORKSPACE</span><h1>{mode==='signup'?'Create your account':mode==='reset'?'Reset your password':mode==='update'?'Choose a new password':'Welcome back'}</h1><p>Build a stronger career with professional resumes and practical career tools.</p></div>
    {!configured && <div className="auth-warning">Supabase is not configured yet. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable real accounts. Local preview mode remains available at the dashboard.</div>}
    <form onSubmit={submit} className="auth-form">{mode==='signup'&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/></label>}{mode!=='update'&&<label>Email address<div className="auth-input"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></div></label>}{mode!=='reset'&&<label>{mode==='update'?'New password':'Password'}<div className="auth-input"><LockKeyhole size={16}/><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} autoComplete={mode==='signup'?'new-password':'current-password'}/></div></label>}{message&&<p className="auth-message" role="status">{message}</p>}<button className="primary-btn auth-submit" disabled={busy||!configured}>{busy?<LoaderCircle className="spin" size={16}/>:null}{mode==='signup'?'Create account':mode==='reset'?'Send reset link':mode==='update'?'Update password':'Sign in'}</button></form>
    {mode==='signin'&&<><div className="auth-divider">or</div><button className="outline-btn auth-google" onClick={google} disabled={busy||!configured}><Chrome size={17}/> Continue with Google</button><button className="auth-link" onClick={()=>setMode('reset')}>Forgot password?</button></>}
    <p className="auth-switch">{mode==='signup'?'Already have an account?':mode==='reset'||mode==='update'?'Remembered your password?':'New to CareerDesk?'} <button onClick={()=>setMode(mode==='signup'||mode==='reset'||mode==='update'?'signin':'signup')}>{mode==='signup'||mode==='reset'||mode==='update'?'Sign in':'Create account'}</button></p>
    <p className="auth-foot">Your resume data should remain private. Never share your password with anyone.</p>
  </section></main>;
}

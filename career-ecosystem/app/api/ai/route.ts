import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const schema = z.object({ task:z.enum(['polish','cold-email','interview-questions','career-advice']), text:z.string().min(1).max(18000), context:z.string().max(18000).optional() });
const requests = new Map<string, number[]>();
function withinLimit(key: string) {
  const now = Date.now(); const recent = (requests.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= 12) return false;
  recent.push(now); requests.set(key, recent);
  if (requests.size > 2000) for (const [k, values] of requests) if (!values.some(t => now - t < 60_000)) requests.delete(k);
  return true;
}

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(()=>null));
  if (!parsed.success) return NextResponse.json({error:'Invalid request.'},{status:400});
  let actor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous';
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({error:'Authentication required.'},{status:401});
    actor = user.id;
  }
  if (!withinLimit(actor)) return NextResponse.json({error:'Too many AI requests. Please wait a minute and try again.'},{status:429});
  if (!process.env.OPENAI_API_KEY) return NextResponse.json({error:'AI is not configured yet. Add OPENAI_API_KEY to the server environment.'},{status:503});
  const {task,text,context=''} = parsed.data;
  const instructions: Record<string,string> = {
    polish:'Improve grammar, spelling and professional clarity. Preserve meaning and all factual details. Do not invent achievements, dates, metrics or qualifications. Return only the revised text.',
    'cold-email':'Draft a concise, respectful professional cold email using only the supplied facts. Do not invent a relationship, referral or job opening. Include a subject line.',
    'interview-questions':'Create 15-20 interview questions grounded in the supplied resume. Include why each may be asked and a short answer framework. Do not invent candidate experience.',
    'career-advice':'Give practical career guidance grounded in the supplied context. Clearly distinguish assumptions from known facts.'
  };
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},signal:AbortSignal.timeout(35_000),body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',messages:[{role:'system',content:instructions[task]},{role:'user',content:`${text}\n\nContext:\n${context}`}],temperature:0.3,max_tokens:task==='interview-questions'?3500:1800})});
    if(!response.ok) return NextResponse.json({error:'The AI provider could not complete the request.'},{status:502});
    const data = await response.json();
    return NextResponse.json({result:data.choices?.[0]?.message?.content||''},{headers:{'Cache-Control':'no-store'}});
  } catch { return NextResponse.json({error:'The AI request timed out or the provider is unavailable.'},{status:504}); }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const resumeSchema = z.object({
  id: z.string().uuid(), name: z.string().min(1).max(120), content: z.record(z.unknown()),
  template_id: z.string().min(1).max(80), settings: z.record(z.unknown()), updated_at: z.string().datetime().optional(),
});

export async function GET() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.json({ error: 'Cloud storage is not configured.' }, { status: 503 });
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { data, error } = await supabase.from('resumes').select('id,name,content,template_id,settings,updated_at').order('updated_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Could not load resumes.' }, { status: 500 });
  return NextResponse.json({ resumes: data });
}

export async function PUT(request: NextRequest) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.json({ error: 'Cloud storage is not configured.' }, { status: 503 });
  const parsed = resumeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid resume payload.', details: parsed.error.flatten() }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const r = parsed.data;
  const { data, error } = await supabase.from('resumes').upsert({ id: r.id, user_id: user.id, name: r.name, content: r.content, template_id: r.template_id, settings: r.settings, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select('id,name,updated_at').single();
  if (error) return NextResponse.json({ error: 'Could not save resume.' }, { status: 500 });
  return NextResponse.json({ resume: data });
}

export async function DELETE(request: NextRequest) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.json({ error: 'Cloud storage is not configured.' }, { status: 503 });
  const id = request.nextUrl.searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'A valid resume ID is required.' }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { error } = await supabase.from('resumes').delete().eq('id', id).eq('user_id', user.id);
  if (error) return NextResponse.json({ error: 'Could not delete resume.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

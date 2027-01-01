import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
function storage() {
  const account = process.env.R2_ACCOUNT_ID, accessKey = process.env.R2_ACCESS_KEY_ID, secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_NAME;
  if (!account || !accessKey || !secret || !bucket) return null;
  return { bucket, client: new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: { accessKeyId: accessKey, secretAccessKey: secret } }) };
}
export async function GET() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.json({ documents: [] });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { data, error } = await supabase.from('generated_documents').select('id,resume_id,file_name,file_size_bytes,created_at,object_key').order('created_at', { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: 'Could not load document history.' }, { status: 500 });
  const r2 = storage();
  const documents = await Promise.all((data || []).map(async doc => ({
    id: doc.id, resumeId: doc.resume_id, fileName: doc.file_name, sizeBytes: doc.file_size_bytes, createdAt: doc.created_at,
    url: r2 ? await getSignedUrl(r2.client, new GetObjectCommand({ Bucket: r2.bucket, Key: doc.object_key, ResponseContentDisposition: `attachment; filename="${doc.file_name.replace(/["\\]/g,'') }"` }), { expiresIn: 300 }) : null,
  })));
  return NextResponse.json({ documents }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { data: doc, error: readError } = await supabase.from('generated_documents').select('id,object_key').eq('id', id).single();
  if (readError || !doc) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  const r2 = storage();
  if (r2) await r2.client.send(new DeleteObjectCommand({ Bucket: r2.bucket, Key: doc.object_key }));
  const { error } = await supabase.from('generated_documents').delete().eq('id', id);
  if (error) return NextResponse.json({ error: 'Could not remove document history.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

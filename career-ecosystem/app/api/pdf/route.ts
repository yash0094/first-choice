import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { chromium } from 'playwright';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const maxDuration = 60;
const execFileAsync = promisify(execFile);
const schema = z.object({
  resume: z.object({
    id: z.string().uuid(), name: z.string().min(1).max(120), fullName: z.string().max(160), role: z.string().max(180),
    email: z.string().max(254), phone: z.string().max(60), location: z.string().max(160), website: z.string().max(240), summary: z.string().max(12000),
    sections: z.array(z.object({ id: z.string().max(100), title: z.string().max(100), body: z.string().max(20000) })).max(30),
    settings: z.object({ template: z.enum(['classic','modern','minimal','corporate','international','academic','technical','executive','graduate','experienced','compact','editorial']), paper: z.enum(['A4','Letter']), font: z.enum(['Arial','Georgia','Calibri','Inter','Times New Roman','Helvetica','Verdana']), fontSize: z.number().min(8).max(16), language: z.string().max(40), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/), density: z.enum(['comfortable','compact']) }),
  }), quality: z.enum(['standard','small']).default('standard'),
});
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

function makeHtml(r: z.infer<typeof schema>['resume']) {
  const compact = r.settings.density === 'compact' || r.settings.template === 'compact';
  const sectionHtml = r.sections.map(section => `<section><h2>${esc(section.title)}</h2><p>${esc(section.body)}</p></section>`).join('');
  const templateCss: Record<string,string> = {
    classic: 'h1{font-family:Georgia,serif;color:#233c53}h2{letter-spacing:1.4px}',
    modern: 'h1{color:#0c5552}h2{border-bottom:2px solid var(--accent)}',
    minimal: 'h1{font-weight:500}h2{border:0;letter-spacing:1.8px;margin-bottom:3px}',
    corporate: 'h1{color:#18364d;font-size:23pt}h2{background:#edf3f4;padding:5px 7px;border:0}',
    international: '.contact{font-size:8.5pt}h2{border-bottom:1px solid #9daead}',
    academic: 'body{font-family:Georgia,serif}h1{font-size:23pt}h2{text-transform:none;letter-spacing:.2px}',
    technical: 'h1{font-family:Arial,sans-serif;font-weight:800}h2{border-left:3px solid var(--accent);padding-left:7px}',
    executive: 'h1{font-size:27pt;letter-spacing:-.6px}h2{border-bottom:2px solid #243f4a}',
    graduate: 'h1{font-size:24pt;color:#0c5552}h2{margin-top:13px}',
    experienced: 'h1{font-size:25pt;color:#203b42}h2{font-size:10.5pt}',
    compact: 'h1{font-size:22pt}h2{margin-top:10px;margin-bottom:5px}',
    editorial: 'body{font-family:Georgia,serif}h1{font-weight:500;font-size:27pt}h2{font-family:Arial,sans-serif;letter-spacing:1.5px}'
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(r.fullName)} - Resume</title><style>
  @page{size:${r.settings.paper};margin:${compact?'13mm':'17mm'}}*{box-sizing:border-box}html{print-color-adjust:exact;-webkit-print-color-adjust:exact}body{--accent:${r.settings.accent};font-family:${r.settings.font},Arial,sans-serif;color:#202b2d;font-size:${r.settings.fontSize}pt;line-height:${compact?'1.32':'1.45'};margin:0}h1{font-size:25pt;line-height:1.1;margin:0;color:#123d3c;overflow-wrap:anywhere}.role{font-size:12pt;color:#526665;margin:5px 0 8px}.contact{font-size:9pt;color:#526665;overflow-wrap:anywhere}h2{font-size:11pt;text-transform:uppercase;letter-spacing:1.1px;color:var(--accent);border-bottom:1px solid #cddbd9;padding-bottom:4px;margin:${compact?'12px':'18px'} 0 7px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:5px 0}section{break-inside:avoid;page-break-inside:avoid}section p{orphans:3;widows:3}a{color:inherit}${templateCss[r.settings.template]||''}</style></head><body><h1>${esc(r.fullName)}</h1><div class="role">${esc(r.role)}</div><div class="contact">${[r.email,r.phone,r.location,r.website].filter(Boolean).map(esc).join(' · ')}</div><section><h2>Professional Summary</h2><p>${esc(r.summary)}</p></section>${sectionHtml}</body></html>`;
}

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid resume data.', details: parsed.error.flatten() }, { status: 400 });
  const { resume, quality } = parsed.data;
  let userId: string | null = null;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    userId = user.id;
  }
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const directory = await mkdtemp(path.join(tmpdir(), 'careerdesk-pdf-'));
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
    await page.setContent(makeHtml(resume), { waitUntil: 'networkidle' });
    const raw = Buffer.from(await page.pdf({ format: resume.settings.paper, printBackground: true, preferCSSPageSize: true }));
    await page.close();
    if (raw.length < 500 || raw.subarray(0, 4).toString() !== '%PDF') throw new Error('PDF validation failed.');
    let output = raw;
    if (quality === 'small') {
      const inputPath = path.join(directory, 'input.pdf'); const outputPath = path.join(directory, 'optimized.pdf');
      await writeFile(inputPath, raw);
      try {
        await execFileAsync('gs', ['-sDEVICE=pdfwrite','-dCompatibilityLevel=1.7','-dPDFSETTINGS=/ebook','-dNOPAUSE','-dBATCH','-dQUIET',`-sOutputFile=${outputPath}`,inputPath], { timeout: 25000 });
        const optimized = await readFile(outputPath);
        if (optimized.length > 500 && optimized.subarray(0,4).toString() === '%PDF' && optimized.length < raw.length) output = optimized;
      } catch { /* Ghostscript is optional on platforms without the binary; keep the valid original PDF. */ }
    }
    const safeName = `${resume.fullName.trim().replace(/[^a-z0-9-_]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,60)||'resume'}-resume.pdf`;
    const account = process.env.R2_ACCOUNT_ID, accessKey = process.env.R2_ACCESS_KEY_ID, secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_NAME;
    if (account && accessKey && secret && bucket && userId) {
      const s3 = new S3Client({ region: 'auto', endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: { accessKeyId: accessKey, secretAccessKey: secret } });
      const key = `users/${userId}/resumes/${resume.id}/${randomUUID()}.pdf`;
      const supabase = await createSupabaseServerClient();
      const { error: resumeError } = await supabase.from('resumes').upsert({ id: resume.id, user_id: userId, name: resume.name, content: resume, template_id: resume.settings.template, settings: resume.settings, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (resumeError) return NextResponse.json({ error: 'Could not verify resume ownership before storing the PDF.' }, { status: 500 });
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: output, ContentType: 'application/pdf', ContentDisposition: `attachment; filename="${safeName}"`, Metadata: { sha256: createHash('sha256').update(output).digest('hex') } }));
      const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: `attachment; filename="${safeName}"` }), { expiresIn: 300 });
      const { error } = await supabase.from('generated_documents').insert({ user_id: userId, resume_id: resume.id, object_key: key, file_name: safeName, file_size_bytes: output.length, checksum: createHash('sha256').update(output).digest('hex') });
      if (error) return NextResponse.json({ error: 'PDF stored, but document history could not be recorded.' }, { status: 500 });
      return NextResponse.json({ url, fileName: safeName, sizeBytes: output.length, compressed: output.length < raw.length });
    }
    return new NextResponse(new Uint8Array(output), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${safeName}"`, 'Content-Length': String(output.length), 'Cache-Control': 'private, no-store', 'X-PDF-Compressed': String(output.length < raw.length) } });
  } catch (error) {
    console.error('PDF generation failed', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'PDF generation failed. Please try again.' }, { status: 500 });
  } finally {
    await browser.close().catch(() => undefined);
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}

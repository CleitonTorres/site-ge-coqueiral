import { NextRequest, NextResponse } from 'next/server';
import { Binary, ObjectId } from 'mongodb';
import { createElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import RegistrationPdfDocument from '@/components/form/registration/registrationPdfDocument';
import type { PrintableRegistration } from '@/components/form/registration/printTypes';
import { registrationDb, registrationSession, sameOrigin } from '@/server/registrations';
import { pdfResponse } from '@/server/pdf-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const headers = { 'Cache-Control': 'private, no-store' };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
let indexReady: Promise<string> | undefined;

async function authorize(req: NextRequest) {
  const session = registrationSession(req);
  if (!session || !ObjectId.isValid(session.userId)) return null;
  const db = await registrationDb();
  if (!await db.collection('users').findOne({ _id: new ObjectId(session.userId) }, { projection: { _id: 1 } })) return null;
  return { db, userId: session.userId };
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail('Origem não autorizada.', 403);
  try {
    const auth = await authorize(req);
    if (!auth) return fail('Entre novamente no sistema para gerar o PDF.', 401);
    const { slug = '', search = '', mode = 'list' } = await req.json();
    if (typeof slug !== 'string' || !/^[a-z0-9-]{0,80}$/.test(slug) || typeof search !== 'string' || search.length > 100 || !['list', 'tickets'].includes(mode)) return fail('Filtros inválidos.', 400);
    const filter: Record<string, unknown> = { status: 'completed', ...(slug ? { slug } : {}) };
    if (search.trim()) {
      const expression = { $regex: search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ protocol: expression }, { registrationId: expression }, { 'answers.name': expression }, { 'answers.nome': expression }];
    }
    const records = await auth.db.collection('registrations').find(filter, { projection: { _id: 0, registrationId: 1, protocol: 1, slug: 1, answers: 1, kits: 1, totalCents: 1, submittedAt: 1, formSnapshot: 1 } }).sort({ submittedAt: -1, _id: -1 }).limit(2001).maxTimeMS(8000).toArray();
    if (!records.length) return fail('Nenhuma inscrição encontrada para estes filtros.', 404);
    if (records.length > 2000) return fail('Selecione um formulário ou refine a busca para gerar até 2.000 inscrições por PDF.', 400);
    const forms = await auth.db.collection('registrationForms').find({ slug: { $in: [...new Set(records.map(record => record.slug))] } }, { projection: { _id: 0, slug: 1, title: 1, fields: 1 } }).maxTimeMS(8000).toArray();
    const bySlug = new Map(forms.map(form => [form.slug, form]));
    const printable: PrintableRegistration[] = records.map(record => ({
      registrationId: record.registrationId, protocol: record.protocol,
      submittedAt: record.submittedAt, answers: record.answers,
      kits: record.kits, totalCents: record.totalCents,
      form: record.formSnapshot || bySlug.get(record.slug) || { title: record.slug, fields: [] },
    }));
    const title = slug ? bySlug.get(slug)?.title || printable[0].form.title : 'Todos os formulários';
    const bytes = await renderToBuffer(createElement(RegistrationPdfDocument, { records: printable, tickets: mode === 'tickets', title, generatedAt: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) }));
    if (bytes.length > 10 * 1024 * 1024) return fail('PDF muito grande. Refine os filtros.', 400);
    const collection = auth.db.collection('registrationPdfs');
    indexReady ??= collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(error => { indexReady = undefined; throw error; });
    await indexReady;
    const expiresAt = new Date(Date.now() + 30 * 60_000);
    const filename = `${mode === 'tickets' ? 'tickets-sorteio' : 'inscricoes'}-${slug || 'todos'}.pdf`;
    const { insertedId } = await collection.insertOne({ userId: auth.userId, bytes: new Binary(bytes), filename, expiresAt });
    return NextResponse.json({ url: `/api/inscricoes/pdf?id=${insertedId}`, count: records.length, expiresAt: expiresAt.toISOString() }, { headers });
  } catch (error) {
    console.error('Falha ao gerar PDF de inscrições:', error);
    return fail('Não foi possível gerar o PDF. Tente novamente.', 503);
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authorize(req);
    if (!auth) return fail('Entre novamente no sistema para abrir o PDF.', 401);
    const id = req.nextUrl.searchParams.get('id');
    if (!id || !ObjectId.isValid(id)) return fail('PDF inválido.', 400);
    const record = await auth.db.collection('registrationPdfs').findOne({ _id: new ObjectId(id), userId: auth.userId, expiresAt: { $gt: new Date() } });
    if (!record) return fail('Este PDF expirou. Gere o documento novamente.', 404);
    return pdfResponse(record.bytes.value(), record.filename, req.nextUrl.searchParams.get('download') === '1');
  } catch {
    return fail('Não foi possível abrir o PDF. Tente novamente.', 503);
  }
}

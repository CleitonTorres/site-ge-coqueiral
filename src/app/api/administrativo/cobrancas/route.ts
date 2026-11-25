import { ObjectId } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server';
import { registrationDb, registrationSession, sameOrigin, signRegistrationToken } from '@/server/registrations';

export const runtime = 'nodejs';
const headers = {'Cache-Control': 'private, no-store'};
function reply(body: object, status = 200) { return NextResponse.json(body, {status, headers}); }

async function admin(req: NextRequest) {
  const session = registrationSession(req);
  if (!session || !ObjectId.isValid(session.userId) || !['Admin', 'Dirigente'].includes(session.role)) return;
  const db = await registrationDb();
  const user = await db.collection('users').findOne({_id: new ObjectId(session.userId)}, {projection: {nivelAcess: 1}});
  if (user && ['Admin', 'Dirigente'].includes(user.nivelAcess)) return {db, actor: new ObjectId(session.userId).toHexString()};
}

export async function GET(req: NextRequest) {
  try {
    const session = await admin(req);
    if (!session) return reply({error: 'Acesso não autorizado.'}, 403);
    const records = await session.db.collection('adminCharges').find({method: 'pix'}, {projection: {createdBy: 0, copyPaste: 0}}).sort({createdAt: -1}).limit(25).toArray();
    return reply({records});
  } catch { return reply({error: 'Não foi possível consultar as cobranças.'}, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply({error: 'Origem não autorizada.'}, 403);
  try {
    const session = await admin(req);
    if (!session) return reply({error: 'Acesso não autorizado.'}, 403);
    const raw = await req.text();
    if (raw.length > 2048) return reply({error: 'Dados inválidos.'}, 400);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({error: 'Dados inválidos.'}, 400); }
    const txid = body?.txid;
    if (typeof txid !== 'string' || !/^[a-f0-9]{32}$/.test(txid)) return reply({error: 'Referência inválida.'}, 400);
    const recover = body.recover === true;
    const { amountCents, expirationHours, category } = body;
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!recover && (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 10000000 ||
        !Number.isSafeInteger(expirationHours) || expirationHours < 1 || expirationHours > 720 ||
        !['avulsa', 'contribuicao', 'outra'].includes(category) || !description || description.length > 140)) {
      return reply({error: 'Confira valor, prazo e descrição.'}, 400);
    }
    const target = new URL(process.env.URL_UPLOAD ?? '');
    if (target.protocol !== 'https:' && !(target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname))) throw new Error();
    const token = signRegistrationToken({scope: 'admin-pix-charge', expires: Date.now() + 90000, actor: session.actor, txid, recover,
      ...(!recover && {amountCents, expirationHours, category, description})});
    const response = await fetch(new URL('/interno/cobrancas/pix', target), {
      method: 'POST', headers: {Authorization: 'Bearer ' + token}, redirect: 'error', signal: AbortSignal.timeout(26000),
    });
    return reply(await response.json(), response.status);
  } catch { return reply({error: 'Não foi possível confirmar a operação. Consulte a mesma referência antes de emitir outra cobrança.'}, 503); }
}

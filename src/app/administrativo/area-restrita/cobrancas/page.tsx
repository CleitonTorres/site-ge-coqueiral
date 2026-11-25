"use client";

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styles from '@/components/form/registration/styles.module.css';
import chargeStyles from './page.module.css';

type Charge = {_id: string; description: string; amountCents: number; environment: string; status: string};
type Result = {txid: string; environment: string; copyPaste: string; expiresAt: string};
const endpoint = '/api/administrativo/cobrancas';
const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});

export default function ChargesPage() {
  const [records, setRecords] = useState<Charge[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{message: string; error?: boolean}>();
  const [result, setResult] = useState<Result>();
  const attempt = useRef<{txid: string; fingerprint: string} | null>(null);
  const active = useRef(false);
  const [finished, setFinished] = useState(false);

  async function load() {
    try {
      const res = await fetch(endpoint, {cache: 'no-store'});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRecords(data.records);
      setAuthorized(true);
    } catch (error) {
      setNotice({message: (error as Error).message, error: true});
    }
  }
  useEffect(() => { void load(); }, []);

  async function send(payload: {txid: string; recover?: boolean; [key: string]: unknown}) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setNotice(undefined);
    setResult(undefined);
    try {
      const res = await fetch(endpoint, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
      if (attempt.current?.txid === payload.txid) setFinished(true);
    } catch (error) {
      setNotice({message: `${(error as Error).message} Referência: ${payload.txid}.`, error: true});
    } finally {
      await load();
      setBusy(false);
      active.current = false;
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || finished) return;
    const form = new FormData(event.currentTarget);
    const payload = {description: String(form.get('description')).trim(), category: String(form.get('category')),
      amountCents: Math.round(Number(form.get('amount')) * 100), expirationHours: Number(form.get('hours'))};
    const fingerprint = JSON.stringify(payload);
    if (attempt.current && attempt.current.fingerprint !== fingerprint) {
      setNotice({message: 'Consulte a tentativa anterior antes de alterar os dados. Referência: ' + attempt.current.txid, error: true});
      return;
    }
    if (!window.confirm(`Emitir Pix de ${money(payload.amountCents)} para “${payload.description}”?`)) return;
    attempt.current ??= {txid: crypto.randomUUID().replace(/-/g, ''), fingerprint};
    void send({...payload, txid: attempt.current.txid});
  }

  return <main className={styles.panel}>
    <Link href="/administrativo/area-restrita">Voltar à área restrita</Link>
    <h1>Cobranças</h1>
    <p>Emita Pix para contribuições e outras cobranças. A emissão não confirma o recebimento.</p>
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? chargeStyles.errorNotice : undefined}>
      {notice.error && <strong>Não foi possível concluir. </strong>}{notice.message}
    </p>}
    {authorized && <>
      <form onSubmit={create}>
        <fieldset disabled={busy || finished} className={styles.grid}>
          <label className={styles.field}>Categoria
            <select name="category"><option value="avulsa">Avulsa</option><option value="contribuicao">Taxa de contribuição</option><option value="outra">Outra</option></select>
          </label>
          <label className={styles.field}>Descrição <input name="description" maxLength={140} required /></label>
          <label className={styles.field}>Valor (R$) <input name="amount" type="number" min="0.01" max="100000" step="0.01" required /></label>
          <label className={styles.field}>Validade (horas) <input name="hours" type="number" min="1" max="720" defaultValue={24} required /></label>
          <button className={styles.button}>Gerar Pix</button>
        </fieldset>
      </form>
      {finished && <button className={styles.button} onClick={() => {attempt.current = null; setFinished(false); setResult(undefined);}}>Preparar nova cobrança</button>}
      {result && <div className={styles.field}>
        <p><strong>{result.environment === 'homologacao' ? 'Homologação — não use para pagamentos reais' : 'Produção'}</strong></p>
        <p>Referência: {result.txid}. Vencimento: {new Date(result.expiresAt).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'})}.</p>
        <label htmlFor="pix-code">Pix Copia e Cola</label>
        <textarea id="pix-code" readOnly value={result.copyPaste} />
        <button className={styles.button} disabled={Date.parse(result.expiresAt) <= Date.now()} onClick={async () => {
          try { await navigator.clipboard.writeText(result.copyPaste); setNotice({message: 'Código copiado.'}); }
          catch { setNotice({message: 'Selecione o código e copie manualmente.', error: true}); }
        }}>Copiar Pix</button>
      </div>}
      <h2>Cobranças recentes</h2>
      <ul>{records.map(record => <li key={record._id}>
        {record.description} · {money(record.amountCents)} · {record.environment} · {record.status === 'issued' ? 'Emitida' : 'Emissão a conferir'}{' '}
        <button type="button" className={styles.button} disabled={busy} onClick={() => void send({txid: record._id, recover: true})}>Consultar Pix</button>
      </li>)}</ul>
    </>}
  </main>;
}

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/server/pdf-response.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const context = { exports: {}, Response, Uint8Array };
vm.runInNewContext(code, context);
const { pdfResponse } = context.exports;

for (const download of [false, true]) test(`${download ? 'download' : 'viewer'} receives a complete HTTP PDF with exact length`, async () => {
  const bytes = Buffer.from('%PDF-1.7\nconteúdo\n%%EOF');
  const response = pdfResponse(bytes, 'inscricoes.pdf', download);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('content-length'), String(bytes.length));
  assert.equal(response.headers.get('content-disposition'), `${download ? 'attachment' : 'inline'}; filename="inscricoes.pdf"`);
  assert.match(response.headers.get('cache-control'), /private, no-store, no-transform/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
});

test('filename cannot inject response headers', () => {
  const response = pdfResponse(new Uint8Array([1]), 'bad"\r\nname.pdf', true);
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="bad___name.pdf"');
});

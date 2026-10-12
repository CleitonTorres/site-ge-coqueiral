export function pdfResponse(bytes: Uint8Array, filename: string, download: boolean) {
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Length': String(bytes.byteLength),
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    'Cache-Control': 'private, no-store, no-transform',
    'X-Content-Type-Options': 'nosniff',
  } });
}

// Guardado só no telemóvel (IndexedDB). Usado pela página e pelo service worker.
const abrir = () => new Promise((ok, mal) => {
  const r = indexedDB.open('lart', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('avisos', { keyPath: 'id' }); r.result.createObjectStore('cfg'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
});
let ligacao;
async function tx(loja, modo, f) {
  const d = await (ligacao ||= abrir());
  return new Promise((ok, mal) => {
    const t = d.transaction(loja, modo), r = f(t.objectStore(loja));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => mal(t.error);
  });
}
const lerCfg = k => tx('cfg', 'readonly', s => s.get(k));
const porCfg = (k, v) => tx('cfg', 'readwrite', s => s.put(v, k));
const lerAvisos = async () => (await tx('avisos', 'readonly', s => s.getAll())).sort((a, b) => b.d - a.d || a.n - b.n);
const limparAvisos = () => tx('avisos', 'readwrite', s => s.clear());
const marcarLidos = ids => tx('avisos', 'readwrite', s => {
  for (const id of ids) { const r = s.get(id); r.onsuccess = () => r.result && s.put({ ...r.result, lido: true }); }
});
async function juntarAvisos(lista) {
  const ja = new Set((await lerAvisos()).map(a => a.id));
  await tx('avisos', 'readwrite', s => { for (const a of lista) if (!ja.has(a.id)) s.put(a); });
  const velhos = (await lerAvisos()).slice(500);
  if (velhos.length) await tx('avisos', 'readwrite', s => { for (const a of velhos) s.delete(a.id); });
}

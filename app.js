const REPO = 'https://github.com/guizolas101/lart-alertas';
const SEC = { eletro: 'Electronics', geral: 'Geral', fs: 'Formula Student', prazos: 'Prazos', script: 'Sistema' };
const $ = i => document.getElementById(i);
const el = (tag, attrs = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...filhos); return e; };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
let filtro = 'tudo', reg = null;

const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const podePush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function dia(t) {
  const d = new Date(t), h = new Date(), o = new Date(h); o.setDate(h.getDate() - 1);
  if (d.toDateString() === h.toDateString()) return 'Hoje';
  if (d.toDateString() === o.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
}

async function desenhar() {
  const todos = await lerAvisos();
  const nav = $('filtros'); nav.replaceChildren();
  for (const [k, nome] of [['tudo', 'Tudo'], ...Object.entries(SEC)]) {
    const n = todos.filter(a => !a.lido && (k === 'tudo' || a.s === k)).length;
    if (k === 'script' && !todos.some(a => a.s === k)) continue;
    const b = el('button', { className: 'chip ' + k }, nome);
    if (n) b.append(el('span', { className: 'num' }, String(n)));
    b.setAttribute('aria-pressed', String(k === filtro));
    b.onclick = () => { filtro = k; desenhar(); scrollTo(0, 0); };
    nav.append(b);
  }
  const ver = todos.filter(a => filtro === 'tudo' || a.s === filtro), lista = $('lista');
  lista.replaceChildren();
  let atual = '';
  for (const a of ver) {
    if (dia(a.d) !== atual) { atual = dia(a.d); lista.append(el('h2', { className: 'dia' }, atual)); }
    const link = /^https:\/\//.test(a.u);
    const c = el(link ? 'a' : 'div', { className: 'aviso ' + (a.s in SEC ? a.s : 'geral') + (a.lido ? '' : ' novo') },
      el('span', { className: 'emoji' }, a.k || '•'),
      el('div', { className: 'txt' }, el('p', {}, a.t),
        el('small', {}, `${SEC[a.s] || 'Geral'} · ${new Date(a.d).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`)));
    if (link) { c.href = a.u; c.target = '_blank'; c.rel = 'noopener'; }
    lista.append(c);
  }
  if (!ver.length) {
    const ligado = await lerCfg('ultimo');
    lista.append(el('div', { className: 'vazio' }, el('strong', {}, ligado ? 'Nada por aqui' : 'Ainda não há avisos'),
      el('p', {}, ligado ? 'Quando alguém mexer no Notion ou sair uma regra nova, aparece aqui.' : 'Liga as notificações para começares a receber.')));
    if (!ligado) { const b = el('button', { className: 'pri' }, 'Ligar notificações'); b.onclick = abrirDef; lista.lastChild.append(b); }
  }
  const ult = await lerCfg('ultimo'), s = reg && podePush() ? await reg.pushManager.getSubscription() : null;
  $('estado').textContent = ult && !s && podePush() ? 'Notificações desligadas. Abre as definições.' : ult
    ? 'Último aviso: ' + new Date(ult).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Por ligar';
  if (document.visibilityState === 'visible') {
    const novos = ver.filter(a => !a.lido).map(a => a.id);
    // Ficam marcados como lidos, mas o destaque só sai na próxima vez que a lista for desenhada.
    if (novos.length) await marcarLidos(novos);
    if (navigator.setAppBadge) navigator.setAppBadge(todos.filter(a => !a.lido && !novos.includes(a.id)).length).catch(() => {});
  }
}

async function ligar() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('As notificações estão bloqueadas. Permite-as nas definições do telemóvel, na app LART.');
  let chave = await lerCfg('chave');
  if (!chave) {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    chave = { pub: b64(await crypto.subtle.exportKey('raw', par.publicKey)), priv: (await crypto.subtle.exportKey('jwk', par.privateKey)).d };
    await porCfg('chave', chave);
  }
  const r = await navigator.serviceWorker.ready;
  const s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave.pub });
  return b64(new TextEncoder().encode(JSON.stringify({ v: 1, sub: s.toJSON(), priv: chave.priv })));
}

async function desenharPassos() {
  const p = $('passos'); p.replaceChildren();
  const s = el('section', {}, el('h3', {}, 'Ligar notificações')); p.append(s);
  if (!instalada()) {
    s.append(el('p', {}, iphone() ? 'No iPhone, abre esta página no Safari, toca em Partilhar e em "Adicionar ao ecrã principal". Depois abre a app pelo ícone novo e volta aqui.'
      : 'No Chrome do Android, abre o menu ⋮ e toca em "Adicionar ao ecrã principal" ou "Instalar app". Depois abre a app pelo ícone novo e volta aqui.'));
    return;
  }
  if (!podePush()) { s.append(el('p', {}, 'Este telemóvel não aceita notificações de apps web. No iPhone é preciso o iOS 16.4 ou mais recente.')); return; }
  const erro = el('p', { className: 'erro' });
  const b = el('button', { className: 'pri' }, 'Criar código de ligação');
  b.onclick = async () => {
    erro.textContent = ''; b.disabled = true;
    try {
      const cod = await ligar();
      const cp = el('button', { className: 'pri' }, 'Copiar código');
      cp.onclick = async () => { try { await navigator.clipboard.writeText(cod); cp.textContent = 'Copiado'; } catch { cx.hidden = false; cx.select(); } };
      const cx = el('textarea', { value: cod, readOnly: true, hidden: true, rows: 4 }); cx.setAttribute('aria-label', 'Código de ligação');
      const gh = el('a', { href: REPO + '/settings/secrets/actions/new', target: '_blank', rel: 'noopener', className: 'pri' }, 'Abrir o GitHub');
      s.replaceChildren(el('h3', {}, 'Ligar notificações'), el('ol', {},
        el('li', {}, 'Copia o código. É secreto: não o mandes a ninguém, nem o coles em chats. ', cp, cx),
        el('li', {}, 'No GitHub, em Name escreve ', el('code', {}, 'APP_LIGACAO'), ', em Secret cola o código e toca em Add secret. ', gh)));
    } catch (x) { erro.textContent = x.message || 'Não deu para ligar. Tenta outra vez.'; b.disabled = false; }
  };
  s.append(el('p', {}, 'O script no GitHub precisa de um código para te mandar notificações para este telemóvel.'), b, erro);
}
function abrirDef() { desenharPassos(); $('def').showModal(); }

$('abrirDef').onclick = abrirDef;
$('fechar').onclick = () => $('def').close();
$('teste').onclick = async () => {
  if (!podePush() || await Notification.requestPermission() !== 'granted') { $('teste').textContent = 'As notificações não estão permitidas'; return; }
  (await navigator.serviceWorker.ready).showNotification('LART Avisos', { body: 'É assim que os avisos vão aparecer.', icon: 'icon-192.png', badge: 'badge.png' });
};
let certeza = false;
$('limpar').onclick = async () => {
  if (!certeza) { certeza = true; $('limpar').textContent = 'Toca outra vez para apagar'; setTimeout(() => { certeza = false; $('limpar').textContent = 'Apagar os avisos deste telemóvel'; }, 4000); return; }
  await limparAvisos(); $('def').close(); desenhar();
};
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && desenhar());
(async () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', desenhar);
    reg = await navigator.serviceWorker.register('sw.js').catch(() => null);
  }
  desenhar();
})();

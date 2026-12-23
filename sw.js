/* Arquivo: Lista_Contatos_Musicos_sw_v7.js */
const VERSAO = "44.0";
const CACHE = "contatomusicos-" + VERSAO;
const PREFIXO_CACHE = "contatomusicos-";
const PRAZO_REDE_MS = 3000;

const ARQUIVOS_FIXOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/favicon-32.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png"
];

const ARQUIVOS_DADOS = [
  "./Lista_Contatos_Musicos_contatos.json",
  "./Lista_Contatos_Musicos_cidades.json",
  "./Lista_Contatos_Musicos_atuacoes.json",
  "./Lista_Contatos_Musicos_icones.json"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all([
        c.addAll(ARQUIVOS_FIXOS.map((u) => new Request(u, { cache: "reload" }))),
        Promise.allSettled(ARQUIVOS_DADOS.map((u) => c.add(new Request(u, { cache: "reload" }))))
      ]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes.filter((n) => n.startsWith(PREFIXO_CACHE) && n !== CACHE)
             .map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

function chaveLimpa(reqUrl) {
  const u = new URL(reqUrl);
  u.searchParams.delete("t");
  return u.href;
}

/* rede com prazo de 3 s; se falhar ou demorar, usa a copia guardada.
   v6: a resposta que chega depois do prazo ainda atualiza a copia (antes, com internet lenta, ela nunca mudava);
   cada pagina tem a sua copia (antes, a ultima pagina aberta tomava o lugar da lista) */
async function redeComPrazo(req, chaveFallback) {
  const cache = await caches.open(CACHE);
  const chave = chaveLimpa(req.url);
  try {
    const rede = fetch(req).then((r) => {
      if (r && r.ok) cache.put(chaveFallback || chave, r.clone());
      return r;
    });
    rede.catch(() => {});
    const resp = await Promise.race([
      rede,
      new Promise((_, rejeita) => setTimeout(() => rejeita(new Error("prazo")), PRAZO_REDE_MS))
    ]);
    if (resp && resp.ok) return resp;
    throw new Error("resposta " + (resp && resp.status));
  } catch (err) {
    const guardada = await cache.match(chave)
      || (chaveFallback ? await cache.match(chaveFallback) : null)
      || (req.mode === "navigate" && chaveFallback === "./" ? await cache.match("./index.html") : null);
    if (guardada) return guardada;
    throw err;
  }
}

async function cachePrimeiro(req) {
  const guardada = await caches.match(req);
  if (guardada) return guardada;
  const resp = await fetch(req);
  if (resp && resp.ok) {
    const cache = await caches.open(CACHE);
    cache.put(req, resp.clone());
  }
  return resp;
}

async function midiaRapida(req) {
  const cache = await caches.open(CACHE);
  const chave = chaveLimpa(req.url);
  const guardada = await cache.match(chave);
  const rede = fetch(req).then((resp) => {
    if (resp && resp.ok) cache.put(chave, resp.clone());
    return resp;
  }).catch(() => null);
  return guardada || (await rede) || new Response("", { status: 503 });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    const pagina = url.pathname.replace(/index\.html$/, "");
    const ehLista = pagina === new URL("./", self.location.href).pathname;
    e.respondWith(redeComPrazo(req, ehLista ? "./" : url.origin + url.pathname));
    return;
  }

  const p = url.pathname.toLowerCase();
  if (p.includes("/icons/") || p.endsWith("/manifest.webmanifest")) {
    e.respondWith(cachePrimeiro(req));
    return;
  }
  if (/\/(fotos|logos|bandeiras)\//.test(p) || /\.(jpe?g|png|webp|gif|svg)$/.test(p)) {
    e.respondWith(midiaRapida(req));
    return;
  }
  e.respondWith(redeComPrazo(req, null));
});

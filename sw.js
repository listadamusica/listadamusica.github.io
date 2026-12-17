/*
============================================================================
 SERVICE WORKER (PWA + MODO OFFLINE) - LISTA DE CONTATOS DE MUSICOS
 Arquivo: Lista_Contatos_Musicos_sw_v3.js
 No GitHub: sw.js (na mesma pasta do index.html)

 Serve para a lista abrir sem internet (num palco, num ensaio sem sinal)
 e para o Chrome do Android oferecer "Instalar app" sem a marca do Chrome
 no icone (com os PNGs reais da pasta icons/ no manifest.webmanifest).

 ESTRATEGIA
 - Pagina (index.html) e arquivos JSON de dados (contatos, cidades, atuacoes):
   REDE primeiro com prazo de 3 s. Com internet, sempre pega a versao nova
   do GitHub; sem sinal ou com rede lenta demais, abre a copia guardada.
 - Icones (icons/) e manifest.webmanifest: CACHE primeiro (quase nunca mudam).
 - Fotos, logos e bandeiras dos contatos (fotos/, logos/, bandeiras/):
   cache imediato com atualizacao em segundo plano (stale-while-revalidate).
 - Pedidos externos (Firebase, OpenStreetMap, GitHub API...): ignorados.

 AO PUBLICAR UMA VERSAO NOVA
 - Troque VERSAO abaixo junto com a da lista. Isso apaga apenas os caches
   antigos de "contatomusicos-" (sem mexer em outros apps no mesmo dominio)
   e atualiza icones e manifest.
============================================================================
*/
const VERSAO = "38.2";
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
  "./Lista_Contatos_Musicos_atuacoes.json"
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

/* rede com prazo de 3 s; se falhar ou demorar, usa a copia guardada */
async function redeComPrazo(req, chaveFallback) {
  const cache = await caches.open(CACHE);
  const chave = chaveLimpa(req.url);
  try {
    const resp = await Promise.race([
      fetch(req),
      new Promise((_, rejeita) => setTimeout(() => rejeita(new Error("prazo")), PRAZO_REDE_MS))
    ]);
    if (resp && resp.ok) {
      cache.put(chaveFallback || chave, resp.clone());
      return resp;
    }
    throw new Error("resposta " + (resp && resp.status));
  } catch (err) {
    const guardada = await cache.match(chave)
      || (chaveFallback ? await cache.match(chaveFallback) : null)
      || (req.mode === "navigate" ? await cache.match("./") : null);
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
    e.respondWith(redeComPrazo(req, "./index.html"));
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

/*
================================================================
 CHANGELOG
 Arquivo: Lista_Contatos_Musicos_sw_v3.js
 No GitHub: sw.js
================================================================
 v1 - 2026-11-29
   - Primeira versao: Service Worker leve para PWA e modo offline
     da Lista de Contatos de Musicos (network-first para HTML e
     arquivos JSON; cache com atualizacao em segundo plano para
     fotos, logos e bandeiras; ignora chamadas externas como
     Firebase e OpenStreetMap).
 v2 - 2026-11-29
   - Prazo de 3 s na rede (PRAZO_REDE_MS) para index.html e JSONs
     de dados: em sinal fraco/instavel, abre a copia do cache sem
     ficar travado esperando timeout longo.
   - Pre-cache com { cache: "reload" } dos icones PNG reais da
     pasta icons/ e do manifest.webmanifest (cache-first).
   - Limpeza de caches filtrada por prefixo ("contatomusicos-"),
     evitando apagar caches de outros PWAs no mesmo dominio do
     GitHub Pages (ex.: Tap Tempo Trainer).
================================================================
*/

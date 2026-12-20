/* Arquivo: Lista_Contatos_Musicos_sw_v4.js */
const VERSAO = "40.0";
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

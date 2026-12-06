// Collecteur Steam : jeux de la wishlist au plus bas historique sur Steam → <sortie>/steam.json
// Doc : https://steamapi.xpaw.me/IWishlistService (GetWishlist, sans clé, wishlist publique requise)
//       https://docs.isthereanydeal.com/ (bloque les robots) · https://github.com/IsThereAnyDeal/API/blob/master/CHANGELOG.md
//       https://github.com/ai-repo-save/isthereanydeal-mcp/blob/main/docs/CALLING_GUIDE.md (formes des requêtes)
//       https://store.steampowered.com/api/appdetails (non officiel, ~200 appels / 5 min / IP)
// Usage : STEAM_ID=… ITAD_API_KEY=… node collectors/steam.mjs <dossier-de-sortie>
// Appels : 1 wishlist, 2 ITAD, puis 1 appdetails par jeu retenu seulement.
// Ni le SteamID ni la clé ne sont affichés ni écrits.
//
// HYPOTHÈSES NON VÉRIFIÉES (la doc ITAD ne montre pas les réponses, aucune clé pour tester) :
//  - lookup/id/shop/61/v1 répond un objet { "app/620": "<gid ITAD>" | null }.
//  - games/prices/v3 répond un tableau [{ id, historyLow, deals: [{ shop: {id}, price: {amount},
//    regular: {amount}, cut, storeLow: {amount}, expiry }] }] (montants en euros, `expiry` ISO ou null).
//  - Wishlist : { response: { items: [{ appid }] } } ; `{ response: {} }` = vide ou privée.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';
const SHOP_STEAM = 61;
const cents = (n) => Math.round(n * 100);

/**
 * lookup : réponse de lookup/id/shop/61 ; prices : réponse de games/prices/v3.
 * Garde les jeux en promo (cut > 0) dont le prix Steam actuel <= plus bas historique Steam (storeLow).
 */
export function pickDeals(lookup, prices) {
  if (!lookup || typeof lookup !== 'object' || Array.isArray(lookup) || !Array.isArray(prices)) throw new Error('réponse ITAD illisible');
  if (!Object.values(lookup).some(Boolean)) throw new Error('aucun identifiant ITAD trouvé pour la wishlist');
  const appidByGid = new Map(Object.entries(lookup).filter(([, gid]) => gid).map(([k, gid]) => [gid, Number(k.replace('app/', ''))]));
  const out = [];
  let lisibles = 0;
  for (const game of prices) {
    const appid = appidByGid.get(game?.id);
    const d = game?.deals?.find((x) => x.shop?.id === SHOP_STEAM);
    if (!appid || !d) continue;
    const price = d.price?.amount, regular = d.regular?.amount, low = d.storeLow?.amount;
    if (![price, regular, low].every(Number.isFinite)) continue;
    lisibles++;
    if (!(d.cut > 0) || cents(price) > cents(low)) continue;
    out.push({ appid, price, regular, cut: d.cut, historyLow: low, expiry: d.expiry ?? null });
  }
  if (prices.length > 0 && lisibles === 0) throw new Error('prix ITAD illisibles');
  return out.sort((a, b) => b.cut - a.cut);
}

/** picks : sortie de pickDeals ; details : { [appid]: { name, header_image } } d'appdetails. */
export function toSteam(picks, details, now = new Date()) {
  const deals = picks.flatMap((p) => {
    const info = details[p.appid];
    if (!info?.name || !info?.header_image) {
      console.warn(`détails Steam absents pour l'appid ${p.appid} : jeu écarté`);
      return [];
    }
    return [{ appid: p.appid, title: info.name, url: `https://store.steampowered.com/app/${p.appid}/`, image: info.header_image,
      price: p.price, regular: p.regular, cut: p.cut, historyLow: p.historyLow, expiry: p.expiry }];
  });
  if (picks.length > 0 && deals.length === 0) throw new Error('détails Steam absents pour tous les jeux retenus');
  return { updatedAt: now.toISOString(), deals };
}

async function getJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`réponse ${res.status} de ${new URL(url).host}${new URL(url).pathname}`);
  return res.json();
}

async function main() {
  const steamId = process.env.STEAM_ID;
  const key = process.env.ITAD_API_KEY;
  if (!steamId || !key) throw new Error('variables STEAM_ID et ITAD_API_KEY requises');

  const wl = await getJson(`https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${encodeURIComponent(steamId)}`);
  if (!Array.isArray(wl?.response?.items)) throw new Error('wishlist vide ou privée (régler « Détails des jeux » sur Public)');
  const appids = wl.response.items.map((i) => i.appid).filter(Number.isInteger);

  let picks = [];
  if (appids.length) {
    const post = (path, body) => getJson(`https://api.isthereanydeal.com/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'ITAD-API-Key': key }, body: JSON.stringify(body) });
    const lookup = await post(`lookup/id/shop/${SHOP_STEAM}/v1`, appids.map((a) => `app/${a}`));
    const gids = Object.values(lookup ?? {}).filter(Boolean);
    const prices = gids.length ? await post(`games/prices/v3?country=FR&shops=${SHOP_STEAM}`, gids) : [];
    picks = pickDeals(lookup, prices);
  }

  const details = {};
  for (const p of picks) {
    const r = await getJson(`https://store.steampowered.com/api/appdetails?appids=${p.appid}&cc=fr&l=french`);
    if (r?.[p.appid]?.success) details[p.appid] = r[p.appid].data;
  }

  const data = toSteam(picks, details);
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'steam.json'), JSON.stringify(data, null, 2));
  console.log(`steam.json écrit (${data.deals.length} jeu(x))`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien steam.json reste en ligne.
    console.error('Collecteur Steam en échec :', err.message);
    process.exitCode = 1;
  });
}

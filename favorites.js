// 我的最愛：孩子在故事卡按 ♡ 收藏的集數，存在這台裝置的瀏覽器裡（沒有帳號、不會上傳）。
// 四種地圖和單集靜態頁（ep/代碼/）共用同一個 key；新收藏的排在最前面。
export const FAVORITES_KEY = 'kidsci-universe-favorites';
export const FAVORITES_EVENT = 'kidsci-favorites-change';
const LIMIT = 500;

function store(storage) {
  if (storage) return storage;
  try { return localStorage; } catch { return null; }
}

/** 讀出收藏的代碼（新的在前）。儲存被停用、資料損壞時回傳空陣列，網站照樣能用。 */
export function loadFavorites(storage) {
  try {
    const saved = JSON.parse(store(storage)?.getItem(FAVORITES_KEY));
    if (!Array.isArray(saved)) return [];
    return [...new Set(saved.filter((code) => typeof code === 'string' && code.length && code.length <= 20))].slice(0, LIMIT);
  } catch { return []; }
}

/** 存回去；成功回傳 true。 */
export function saveFavorites(list, storage) {
  try {
    store(storage).setItem(FAVORITES_KEY, JSON.stringify(list.slice(0, LIMIT)));
    return true;
  } catch { return false; }
}

export function isFavorite(code, storage) { return loadFavorites(storage).includes(code); }

/** 收藏／取消收藏；回傳 { on: 現在是不是收藏, saved: 有沒有存成功, list }。 */
export function toggleFavorite(code, storage) {
  const list = loadFavorites(storage);
  const on = !list.includes(code);
  const next = on ? [code, ...list] : list.filter((c) => c !== code);
  const saved = saveFavorites(next, storage);
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: { code, on, list: next } }));
  return { on, saved, list: next };
}

export function removeFavorite(code, storage) {
  return isFavorite(code, storage) ? toggleFavorite(code, storage) : { on: false, saved: true, list: loadFavorites(storage) };
}

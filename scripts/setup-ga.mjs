// GA4 の初期設定を Google Analytics Admin API でまとめて行う
// - カスタムディメンション(mv.html の logEvent が送るパラメータ)を登録する。登録済みのものは飛ばす
// - イベントデータの保持期間を14か月にする
// - アカウントの「データ共有設定」を読んで、オンになっている項目を知らせる(API では変えられないので、管理画面で手で切る)
// - 何度実行しても同じ結果になる。.github/workflows/setup-ga.yml から手動で呼ぶ
// 実行:
//   node scripts/setup-ga.mjs --dry-run   変更せず、何をするかだけ出す
// 環境変数:GA_PROPERTY_ID(プロパティID の数字)・GA_SA_KEY(サービスアカウントの鍵 JSON)
//   サービスアカウントには GA のプロパティで「編集者」の権限が要る(設定が済んだら「閲覧者」に戻してよい)
import { pathToFileURL } from "node:url";
import { googleToken } from "./weekly-report.mjs";

const API = "https://analyticsadmin.googleapis.com/v1beta";

// 週次レポート(scripts/weekly-report.mjs の REPORTS)で使うもの。イベントを足したらここにも足す
export const CUSTOM_DIMENSIONS = [
  { parameterName: "setting", displayName: "切り替えた設定", description: "change_setting:view / unit / mvOnly" },
  { parameterName: "value", displayName: "設定の値", description: "change_setting:切り替えた後の値" },
  { parameterName: "song_title", displayName: "曲名", description: "open_song / open_youtube" },
  { parameterName: "idol", displayName: "アイドル", description: "open_idol" },
  { parameterName: "video_type", displayName: "動画の種類", description: "open_youtube:mv / vocal など" },
  { parameterName: "period", displayName: "期間", description: "操作したときの期間:today / total" },
  { parameterName: "layout", displayName: "画面", description: "操作したときの画面:pc / mobile" },
  { parameterName: "search_term", displayName: "検索語", description: "search" },
];
const RETENTION = "FOURTEEN_MONTHS";
const SHARING_LABELS = {
  sharingWithGoogleSupportEnabled: "テクニカル サポート",
  sharingWithGoogleAssignedSalesEnabled: "Google のセールス担当者",
  sharingWithGoogleAnySalesEnabled: "セールス担当者(すべて)",
  sharingWithGoogleProductsEnabled: "Google のサービスと製品の改善",
  sharingWithOthersEnabled: "モデリングのためのデータ提供・ビジネス分析情報",
};

async function api(token, method, path, body) {
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const hint = res.status === 403 ? "(サービスアカウントに GA の「編集者」権限があるか、Google Analytics Admin API が有効か確認)" : "";
    throw new Error(`${method} ${path}: ${res.status} ${json.error?.message || ""}${hint}`);
  }
  return json;
}

async function main(args) {
  const dryRun = args.includes("--dry-run");
  const { GA_PROPERTY_ID, GA_SA_KEY } = process.env;
  if (!GA_PROPERTY_ID || !GA_SA_KEY) throw new Error("GA_PROPERTY_ID と GA_SA_KEY を設定してください");
  const property = `properties/${GA_PROPERTY_ID.replace(/\D/g, "")}`;
  const token = await googleToken(JSON.parse(GA_SA_KEY), "https://www.googleapis.com/auth/analytics.edit");
  const mark = dryRun ? "(お試し:変更しない)" : "";

  // カスタムディメンション
  const existing = new Set();
  let pageToken = "";
  do {
    const r = await api(token, "GET", `${property}/customDimensions?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ""}`);
    for (const d of r.customDimensions || []) if (d.scope === "EVENT") existing.add(d.parameterName);
    pageToken = r.nextPageToken || "";
  } while (pageToken);
  for (const d of CUSTOM_DIMENSIONS) {
    if (existing.has(d.parameterName)) { console.log(`- カスタムディメンション ${d.parameterName}:登録済み`); continue; }
    if (!dryRun) await api(token, "POST", `${property}/customDimensions`, { ...d, scope: "EVENT" });
    console.log(`- カスタムディメンション ${d.parameterName}:登録しました${mark}`);
  }

  // データ保持
  const ret = await api(token, "GET", `${property}/dataRetentionSettings`);
  if (ret.eventDataRetention === RETENTION) console.log(`- データ保持:${RETENTION}(変更なし)`);
  else {
    if (!dryRun) await api(token, "PATCH", `${property}/dataRetentionSettings?updateMask=eventDataRetention`, { eventDataRetention: RETENTION });
    console.log(`- データ保持:${ret.eventDataRetention} → ${RETENTION}${mark}`);
  }

  // データ共有設定(読むだけ)
  const { account } = await api(token, "GET", property);
  try {
    const share = await api(token, "GET", `${account}/dataSharingSettings`);
    const on = Object.entries(SHARING_LABELS).filter(([k]) => share[k]).map(([, v]) => v);
    if (on.length) console.log(`::warning::データ共有設定でオンの項目があります(管理画面の「アカウント設定」で切ってください):${on.join("・")}`);
    else console.log("- データ共有設定:すべてオフ");
  } catch (e) {
    console.log(`::warning::データ共有設定を読めませんでした(アカウントの権限が要る)。管理画面の「アカウント設定」で確認してください:${e.message}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}

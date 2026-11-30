/**
 * うちのごはん - Cloudflare Worker 完成版
 * 予算ギリギリ〜1人+50円までしっかり使い切り・バランス強化・最速AIレース版
 */
const ALLOWED_ORIGINS = ["https://kk611025.github.io"];

const MODELS_GROQ = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.1-8b-instant"];
const MODELS_MISTRAL = ["mistral-small-latest", "open-mistral-nemo"];
const MODELS_OPENROUTER = ["openrouter/free", "baidu/ernie-5.5-flash-preview:free", "google/gemma-4-26b-a4b-it:free"];
const MODELS_GEMMA = ["gemma-4-26b-a4b-it", "gemma-4-31b-it", "gemma-3-27b-it"];
const MODELS_GEMINI = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite"];
const MODELS_WORKERS_AI = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/google/gemma-4-26b-a4b-it", "@cf/zai-org/glm-4.7-flash"];

const COURSE_ALIAS = {
  s: "staple", staple: "staple", "主食": "staple",
  m: "main", main: "main", "主菜": "main",
  d: "side", side: "side", "副菜": "side",
  p: "soup", soup: "soup", "汁物": "soup",
  k: "kobachi", kobachi: "kobachi", "小鉢": "kobachi"
};

const STAPLE_RE = /(ご飯|ごはん|白米|雑穀|玄米|むすび|おにぎり|パン|トースト|クロワッサン|ベーグル|ロールパン|バゲット|サンドイッチ|ホットケーキ|パンケーキ|うどん|そば|蕎麦|パスタ|スパゲティ|麺|ラーメン|チャーハン|炒飯|ピラフ|ドリア|雑炊|おかゆ|丼|カレーライス|オムライス|焼きそば|そうめん)/;
const SOUP_RE = /(汁|スープ|みそ汁|味噌汁|豚汁|けんちん|ポタージュ|チャウダー|吸い物|すまし)/;
const DRINK_RE = /^(牛乳|ミルク|豆乳|コーヒー|紅茶|お茶|緑茶|麦茶|ジュース|オレンジジュース|カフェオレ|ヨーグルト|飲むヨーグルト|ホットミルク)$/;
const PAN_ONIGIRI_RE = /(パン|トースト|クロワッサン|ベーグル|ロールパン|バゲット|サンドイッチ|むすび|おにぎり|そうめん)/;
const HEAVY_MORNING_RE = /(ラーメン|中華麺|焼きそば|焼そば|ナポリタン|パスタ|スパゲティ|チャーハン|炒飯|カツ丼|牛丼|カレー)/;
const SIMPLE_EGG_RE = /(ゆで卵|ゆでたまご|ゆで玉子|温泉卵|温泉たまご|半熟卵|味玉|煮卵|^生卵$|^卵かけご飯$|^目玉焼き$)/;
const MEAT_FISH_RE = /(肉|鶏|豚|牛|とり|ぶた|うし|チキン|ポーク|ビーフ|ハンバーグ|唐揚げ|から揚げ|からあげ|生姜焼き|照り焼き|焼肉|とんかつ|カツ|ステーキ|ソテー|ベーコン|ウインナー|ソーセージ|ハム|肉じゃが|麻婆|回鍋肉|青椒肉絲|酢豚|餃子|焼売|ロールキャベツ|シチュー|筑前煮|鮭|さけ|シャケ|さば|サバ|ぶり|ブリ|たら|タラ|あじ|アジ|さんま|いわし|まぐろ|かつお|ほっけ|ししゃも|魚|えび|エビ|海老|いか|イカ|たこ|タコ|あさり|ほたて|ムニエル|煮付け|塩焼き|味噌煮|ホイル焼き|南蛮)/;
const MAIN_RE = /(ハンバーグ|唐揚げ|から揚げ|からあげ|照り焼き|生姜焼き|焼き鮭|塩焼き|煮付け|味噌煮|ホイル焼き|ムニエル|ステーキ|ソテー|カツ|フライ|天ぷら|肉じゃが|麻婆|炒め|回鍋肉|青椒肉絲|酢豚|餃子|焼売|オムレツ|卵焼き|だし巻き|目玉焼きとウインナー|ベーコンエッグ|ハムエッグ|納豆|焼肉|ロールキャベツ|シチュー|筑前煮|ぶり大根)/;

const SAVING_FALLBACK = {
  staple: [
    {
      course: "staple", name: "白ごはん", minutes: 5, cost_for_4: 140,
      ingredients: [{ name: "お米 2.5合", amount: "" }],
      steps: [
        "ボウルにお米を入れ最初の水はぬか臭を防ぐためすぐ捨てる。",
        "指を立て20回ほどやさしく研ぎ、水を換えて2〜3回すすぐ。",
        "目盛り通りの水を入れて30分浸水してから炊飯スイッチを押す。",
        "炊き上がったら10分蒸らして底からふんわりほぐす。"
      ],
      tip: "最初の水を素早く捨てることと30分浸水させることでふっくら甘く炊き上がります。", source_url: ""
    }
  ],
  breakfastMain: {
    course: "main", name: "目玉焼きとウインナー", minutes: 10, cost_for_4: 280,
    ingredients: [{ name: "卵 4個", amount: "" }, { name: "ウインナー 8本", amount: "" }, { name: "サラダ油 小さじ1", amount: "" }],
    steps: [
      "ウインナーに斜めの浅い切り込みを2〜3本入れ、油をひいたフライパンで中火で転がしながら2分焼く。",
      "ウインナーを端に寄せ、空いた場所に卵を割り入れる。",
      "水を大さじ1ほど入れてすぐ蓋をし、弱火で3〜4分蒸し焼きにする。",
      "好みの半熟具合で取り出して盛り付ける。"
    ],
    tip: "切り込みを入れると破裂せず香ばしくなり、少量の水で蒸すと白身がふっくら焼けます。", source_url: ""
  },
  meatFishMain: [
    {
      course: "main", name: "鶏むね肉の照り焼き", minutes: 15, cost_for_4: 380,
      ingredients: [{ name: "鶏むね肉 500g", amount: "" }, { name: "片栗粉 大さじ2", amount: "" }, { name: "醤油 大さじ2", amount: "" }, { name: "みりん 大さじ2", amount: "" }],
      steps: [
        "鶏むね肉は1cm厚さの斜めそぎ切りにし、全体に片栗粉を薄くまぶす。小皿に醤油・みりん・砂糖大さじ1を混ぜておく。",
        "フライパンに油大さじ1を熱し、重ならないよう並べて中火で片面2分半ずつ両面に焼き色をつける。",
        "キッチンペーパーで余分な油を拭き取ってから弱火にし、混ぜたたれを回し入れる。",
        "全体にツヤよくたれが絡むまで1分ほどフライパンを揺すりながら焼き上げる。"
      ],
      tip: "そぎ切り＋片栗粉の効果で肉汁が閉じ込められ、お腹いっぱい満足できる柔らかさになります。", source_url: ""
    },
    {
      course: "main", name: "豚こまとキャベツの味噌炒め", minutes: 15, cost_for_4: 420,
      ingredients: [{ name: "豚こま肉 220g", amount: "" }, { name: "キャベツ 1/4個", amount: "" }, { name: "ピーマン 2個", amount: "" }, { name: "味噌 大さじ2", amount: "" }],
      steps: [
        "キャベツは一口大のざく切り、ピーマンは乱切りにし、小皿に味噌・みりん大さじ1・砂糖小さじ1を混ぜておく。",
        "フライパンに油を熱して強めの中火で豚肉を炒め、8割火が通ったらキャベツとピーマンを加えて1分半手早く炒める。",
        "一度火を弱め、混ぜておいた味噌だれを全体に広げて中火で30秒ほど絡める。",
        "全体に味が馴染んだらお皿に盛り付ける。"
      ],
      tip: "キャベツを強火で短時間炒めるとシャキシャキ食感が残り水っぽくなりません。", source_url: ""
    },
    {
      course: "main", name: "さばの塩焼き", minutes: 15, cost_for_4: 440,
      ingredients: [{ name: "さば切り身 4切れ", amount: "" }, { name: "大根おろし 適量", amount: "" }],
      steps: [
        "さばは表面の余分な水気をキッチンペーパーでしっかり拭き取り、皮目に浅く切れ目を入れる。",
        "魚焼きグリル（またはクッキングシートを敷いたフライパン）を中火で温め、皮目を上にして6〜7分焼く。",
        "こんがり焼き色がついたら裏返し、弱めの中火で4〜5分中まで火が通るまで焼く。",
        "お皿に盛り付け、水気を軽く切った大根おろしを添える。"
      ],
      tip: "焼く前に表面の水気をしっかり拭くことで生臭さがなくなり、皮までパリッと香ばしく焼けます。", source_url: ""
    }
  ],
  soup: {
    "和食": {
      course: "soup", name: "わかめと豆腐の味噌汁", minutes: 10, cost_for_4: 120,
      ingredients: [{ name: "豆腐 1/2丁", amount: "" }, { name: "乾燥わかめ 大さじ1", amount: "" }, { name: "だしの素 小さじ2", amount: "" }, { name: "味噌 大さじ4", amount: "" }],
      steps: [
        "豆腐は1.5cm角のさいの目に切っておく。",
        "鍋に水800mlとだしの素を入れて中火で沸かし、豆腐と乾燥わかめを加えて弱めの中火で2分温める。",
        "一度火を止め、お玉に味噌を取って汁で溶き入れる。",
        "再び弱火にかけ、お鍋のフチがふつふつした瞬間（沸騰直前）に火を止める。"
      ],
      tip: "豆腐を煮すぎないことと、味噌を入れたあとに沸騰させないのが秘訣です。", source_url: ""
    },
    "洋食": {
      course: "soup", name: "キャベツとベーコンのコンソメスープ", minutes: 15, cost_for_4: 180,
      ingredients: [{ name: "キャベツ 3枚", amount: "" }, { name: "ベーコン 2枚", amount: "" }, { name: "固形コンソメ 2個", amount: "" }],
      steps: [
        "キャベツは食べやすい一口大、ベーコンは1cm幅に切る。",
        "鍋に少量の油を熱してベーコンとキャベツを中火で1分ほどさっと炒める。",
        "水800mlとコンソメを加えて沸騰したら弱火で6〜7分煮て野菜を柔らかくする。",
        "味を見て塩・黒こしょう少々で味を調える。"
      ],
      tip: "具材を最初に軽く炒めてから煮ることで、ベーコンのコクと野菜の甘みがしっかり出ます。", source_url: ""
    },
    "中華": {
      course: "soup", name: "玉ねぎと卵の中華スープ", minutes: 10, cost_for_4: 140,
      ingredients: [{ name: "玉ねぎ 1/2個", amount: "" }, { name: "卵 2個", amount: "" }, { name: "鶏ガラスープの素 小さじ4", amount: "" }],
      steps: [
        "玉ねぎは薄切りにし、卵はボウルでよく溶きほぐしておく。",
        "鍋に水800mlと鶏ガラスープの素・玉ねぎを入れて中火で3〜4分煮る。",
        "スープがしっかり沸騰した状態で溶き卵を細く回し入れ、5秒待ってから大きく一混ぜして火を止める。",
        "仕上げにごま油を2〜3滴垂らして香りを立てる。"
      ],
      tip: "卵を入れた直後に混ぜず5秒待つと濁らない綺麗なかき玉になります。", source_url: ""
    }
  }
};

let lastWinner = null;

function resolveOrigin(origin) {
  if (!origin) return ALLOWED_ORIGINS[0];
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
}
function cors(origin) {
  return { "Access-Control-Allow-Origin": resolveOrigin(origin), "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-App-Code", "Vary": "Origin" };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
function extractText(data) {
  if (data.output_text) return data.output_text;
  const blocks = [];
  for (const step of (data.steps || [])) {
    if (step.type === "model_output") for (const c of (step.content || [])) if (c.type === "text" && c.text) blocks.push(c.text);
  }
  if (blocks.length) return blocks.join("\n");
  const parts = data.candidates?.[0]?.content?.parts || [];
  const ans = parts.filter(p => !p.thought && p.text);
  return (ans.length ? ans : parts).map(p => p.text || "").join("\n");
}
function parseJson(text) {
  if (text && typeof text === "object") return text;
  const cleaned = String(text || "").replace(/```(?:json)?/gi, "").trim();
  const s = cleaned.indexOf("{"), e = cleaned.lastIndexOf("}");
  if (s < 0 || e <= s) throw new Error("AIの返答がJSON形式ではありません。");
  try { return JSON.parse(cleaned.slice(s, e + 1).replace(/,\s*([}\]])/g, "$1")); }
  catch (_) { throw new Error("AIのJSONが途中で切れました。"); }
}
const safeParse = raw => { try { return JSON.parse(raw); } catch (_) { return { error: { message: String(raw || "").slice(0, 150) } }; } };
const safeArray = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
const clone = v => JSON.parse(JSON.stringify(v));
const costOf = (dishes, people) => dishes.reduce((s, d) => s + Math.round((Number(d.cost_for_4) || 0) * people / 4), 0);

function expandDish(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.n ?? raw.name ?? "料理").trim();
  if (DRINK_RE.test(name)) return null;

  let course = COURSE_ALIAS[String(raw.c ?? raw.course ?? "").trim().toLowerCase()] || COURSE_ALIAS[raw.course] || "";
  if (SOUP_RE.test(name)) course = "soup";
  else if (STAPLE_RE.test(name) && !/肉じゃが|生姜焼き|照り焼き/.test(name)) course = "staple";
  else if (MAIN_RE.test(name) && course === "staple") course = "main";
  else if (course === "staple" && !STAPLE_RE.test(name)) course = "main";

  const rawIng = Array.isArray(raw.i ?? raw.ingredients) ? (raw.i ?? raw.ingredients) : [];
  const ingredients = rawIng.map(x => typeof x === "string" ? { name: x, amount: "" } : { name: String(x?.name || ""), amount: String(x?.amount || "") }).filter(x => x.name);
  const rawSteps = raw.s ?? raw.steps;
  const steps = Array.isArray(rawSteps) ? rawSteps.map(String) : (rawSteps ? [String(rawSteps)] : []);
  return {
    course, name,
    minutes: Number(raw.t ?? raw.minutes ?? 15) || 15,
    cost_for_4: Number(raw.p ?? raw.cost_for_4 ?? 200) || 0,
    ingredients, steps,
    tip: String(raw.k ?? raw.tip ?? ""),
    source_url: String(raw.source_url || "")
  };
}

function getFallbackSoup(theme) {
  if (theme === "洋食") return SAVING_FALLBACK.soup["洋食"];
  if (theme === "中華") return SAVING_FALLBACK.soup["中華"];
  return SAVING_FALLBACK.soup["和食"];
}

function shareMainIngredient(nameA, nameB) {
  const keys = ["卵", "たまご", "もやし", "豆腐", "キャベツ", "じゃがいも", "大根", "鮭", "さば", "鶏", "豚", "牛"];
  return keys.some(k => nameA.includes(k) && nameB.includes(k));
}

function checkMeal(inputDishes, people, perPersonBudget, dayNum = 1, mealName = "dinner", theme = "和食") {
  const byCourse = {};
  for (const d of inputDishes) {
    if (!d || !d.course) continue;
    if (mealName === "breakfast" && d.course === "staple" && HEAVY_MORNING_RE.test(d.name)) continue;
    if (mealName === "dinner" && d.course === "staple" && PAN_ONIGIRI_RE.test(d.name)) continue;
    if (d.course === "main" && SIMPLE_EGG_RE.test(d.name)) continue;
    if ((mealName === "lunch" || mealName === "dinner") && d.course === "main" && !MEAT_FISH_RE.test(d.name)) continue;
    if (!byCourse[d.course]) byCourse[d.course] = clone(d);
  }

  if (!byCourse.staple) byCourse.staple = clone(SAVING_FALLBACK.staple[0]);
  if (!byCourse.main) {
    byCourse.main = mealName === "breakfast"
      ? clone(SAVING_FALLBACK.breakfastMain)
      : clone(SAVING_FALLBACK.meatFishMain[(dayNum - 1) % SAVING_FALLBACK.meatFishMain.length]);
  }
  if (!byCourse.soup) byCourse.soup = clone(getFallbackSoup(theme));

  if (byCourse.side && (byCourse.side.name === byCourse.main.name || shareMainIngredient(byCourse.side.name, byCourse.main.name))) {
    delete byCourse.side;
  }
  if (byCourse.kobachi && (
    byCourse.kobachi.name === byCourse.main.name ||
    byCourse.kobachi.name === byCourse.side?.name ||
    shareMainIngredient(byCourse.kobachi.name, byCourse.main.name)
  )) {
    delete byCourse.kobachi;
  }

  const dishes = ["staple", "main", "side", "soup", "kobachi"].map(c => byCourse[c]).filter(Boolean);
  // 朝・昼・夕すべて1人あたり+50円まで許容（予算を余らせずしっかり食べ切るため）
  const budget = (Math.max(0, Number(perPersonBudget) || 0) + 50) * people;
  const totalCost = () => costOf(dishes, people);

  for (const course of ["kobachi", "side"]) {
    if (totalCost() <= budget) break;
    const idx = dishes.findIndex(d => d.course === course);
    if (idx >= 0) dishes.splice(idx, 1);
  }
  for (const course of ["main", "staple", "soup"]) {
    if (totalCost() <= budget) break;
    const idx = dishes.findIndex(d => d.course === course);
    const fb = course === "soup"
      ? getFallbackSoup(theme)
      : course === "main"
        ? (mealName === "breakfast" ? SAVING_FALLBACK.breakfastMain : SAVING_FALLBACK.meatFishMain[0])
        : SAVING_FALLBACK.staple[0];
    if (idx >= 0 && fb && (Number(dishes[idx].cost_for_4) || 0) > fb.cost_for_4) {
      dishes[idx] = clone(fb);
    }
  }
  const valid = ["staple", "main", "soup"].every(c => dishes.some(d => d.course === c));
  return { dishes, valid };
}

function normalizeDays(parsed, days, fallbackTheme) {
  let rows = Array.isArray(parsed.days) ? parsed.days : null;
  if (!rows && (parsed.meals || parsed.b) && days === 1) rows = [parsed];
  if (!rows || rows.length < days) throw new Error(`AIから${days}日分の献立が返りませんでした。`);
  const out = [];
  for (let i = 0; i < days; i++) {
    const row = rows.find(x => Number(x.day) === i + 1) || rows[i];
    if (!row) throw new Error(`${i + 1}日目の献立がありません。`);
    const bRaw = row.meals?.breakfast || row.b || [], lRaw = row.meals?.lunch || row.l || [], dRaw = row.meals?.dinner || row.d || [];
    const dayTheme = String(row.theme || (fallbackTheme === "auto" ? ["和食", "洋食", "中華"][i % 3] : fallbackTheme));
    out.push({
      day: i + 1,
      theme: dayTheme,
      meals: {
        breakfast: bRaw.map(expandDish).filter(Boolean),
        lunch: lRaw.map(expandDish).filter(Boolean),
        dinner: dRaw.map(expandDish).filter(Boolean)
      }
    });
  }
  return out;
}

async function runSingleCandidate(env, task, prompt, maxTokens) {
  const { provider, model, mode } = task;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);
  try {
    if (provider === "groq" || provider === "mistral" || provider === "openrouter") {
      const urls = { groq: "https://api.groq.com/openai/v1/chat/completions", mistral: "https://api.mistral.ai/v1/chat/completions", openrouter: "https://openrouter.ai/api/v1/chat/completions" };
      const keys = { groq: env.GROQ_API_KEY, mistral: env.MISTRAL_API_KEY, openrouter: env.OPENROUTER_API_KEY };
      const headers = { "Content-Type": "application/json", "Authorization": "Bearer " + keys[provider] };
      if (provider === "openrouter") { headers["HTTP-Referer"] = ALLOWED_ORIGINS[0]; headers["X-Title"] = "Uchinogohan"; }
      const body = { model, messages: [{ role: "user", content: prompt }], temperature: 0.4, max_tokens: Math.min(maxTokens, 7500) };
      if (provider !== "openrouter") body.response_format = { type: "json_object" };
      const res = await fetch(urls[provider], { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
      const data = safeParse(await res.text());
      const content = data?.choices?.[0]?.message?.content;
      if (res.ok && content) return { ok: true, data: parseJson(content) };
      return { ok: false, error: `${provider}(${model} ${res.status})：${data?.error?.message || data?.message || "失敗"}` };
    }
    if (provider === "workers_ai") {
      const result = await env.AI.run(model, { messages: [{ role: "user", content: prompt }], max_tokens: 4096, response_format: { type: "json_object" } });
      if (result?.response) return { ok: true, data: parseJson(result.response) };
      return { ok: false, error: `WorkersAI(${model})：空応答` };
    }
    if (provider === "google") {
      const url = mode === "interactions" ? "https://generativelanguage.googleapis.com/v1beta/interactions" : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const payload = mode === "interactions"
        ? { model, input: prompt, store: false, generation_config: { max_output_tokens: maxTokens, thinking_level: "low" } }
        : mode === "gemma"
          ? { contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: Math.min(maxTokens, 8192), temperature: 0.4 } }
          : { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: maxTokens, responseMimeType: "application/json", temperature: 0.4 } };
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY }, body: JSON.stringify(payload), signal: controller.signal });
      const raw = safeParse(await response.text());
      if (response.ok) {
        if (mode === "interactions" && raw.status !== "completed") return { ok: false, error: `${model}：${raw.status}` };
        if (mode !== "interactions" && raw.candidates?.[0]?.finishReason === "MAX_TOKENS") return { ok: false, error: `${model}：上限途切れ` };
        const text = extractText(raw);
        return text ? { ok: true, data: parseJson(text) } : { ok: false, error: `${model}：空応答` };
      }
      const st = response.status, msg = raw?.error?.message || ("HTTP " + st);
      if (st === 401 || st === 403) return { ok: false, fatal: true, error: "Gemini認証エラー：" + msg };
      return { ok: false, error: `${model}(${mode} ${st})：${msg}` };
    }
    return { ok: false, error: "未対応" };
  } catch (e) {
    return { ok: false, error: `${model}：${e.name === "AbortError" ? "タイムアウト" : e.message}` };
  } finally { clearTimeout(timeout); }
}

async function callAI(env, prompt, maxTokens) {
  const allCands = [], raceStarters = [];
  if (env.GROQ_API_KEY) { raceStarters.push({ provider: "groq", model: MODELS_GROQ[0], mode: "chat" }); MODELS_GROQ.slice(1).forEach(m => allCands.push({ provider: "groq", model: m, mode: "chat" })); }
  if (env.MISTRAL_API_KEY) { raceStarters.push({ provider: "mistral", model: MODELS_MISTRAL[0], mode: "chat" }); MODELS_MISTRAL.slice(1).forEach(m => allCands.push({ provider: "mistral", model: m, mode: "chat" })); }
  if (env.OPENROUTER_API_KEY) { raceStarters.push({ provider: "openrouter", model: MODELS_OPENROUTER[0], mode: "chat" }); MODELS_OPENROUTER.slice(1).forEach(m => allCands.push({ provider: "openrouter", model: m, mode: "chat" })); }
  if (env.AI) { raceStarters.push({ provider: "workers_ai", model: MODELS_WORKERS_AI[0], mode: "run" }); MODELS_WORKERS_AI.slice(1).forEach(m => allCands.push({ provider: "workers_ai", model: m, mode: "run" })); }
  if (env.GEMINI_API_KEY) { raceStarters.push({ provider: "google", model: MODELS_GEMMA[0], mode: "gemma" }); MODELS_GEMMA.slice(1).forEach(m => allCands.push({ provider: "google", model: m, mode: "gemma" })); MODELS_GEMINI.forEach(m => allCands.push({ provider: "google", model: m, mode: "generateContent" })); }

  const errors = [];
  if (lastWinner) {
    const res = await runSingleCandidate(env, lastWinner, prompt, maxTokens);
    if (res.ok) return { parsed: res.data, modelUsed: `${lastWinner.provider}:${lastWinner.model}` };
    if (res.fatal) throw new Error(res.error);
    errors.push(res.error);
  }

  const raceList = raceStarters.filter(t => !lastWinner || t.provider !== lastWinner.provider || t.model !== lastWinner.model).slice(0, 3);
  if (raceList.length > 0) {
    try {
      const winner = await Promise.any(raceList.map(async task => {
        const res = await runSingleCandidate(env, task, prompt, maxTokens);
        if (res.ok) return { parsed: res.data, task };
        throw new Error(res.error || "失敗");
      }));
      lastWinner = winner.task;
      return { parsed: winner.parsed, modelUsed: `${winner.task.provider}:${winner.task.model}` };
    } catch (aggErr) {
      if (Array.isArray(aggErr.errors)) aggErr.errors.forEach(e => errors.push(e.message));
    }
  }

  for (const task of allCands) {
    const res = await runSingleCandidate(env, task, prompt, maxTokens);
    if (res.ok) { lastWinner = task; return { parsed: res.data, modelUsed: `${task.provider}:${task.model}` }; }
    if (res.fatal) throw new Error(res.error);
    errors.push(res.error);
  }
  throw new Error("すべてのAIモデルで失敗しました。\n" + errors.join("\n"));
}

function buildCompactPrompt(body, context) {
  const { days, people, budgets, theme, avoid, existing, previous, pantry, expiry } = context;
  const base4B = Math.floor(budgets.breakfast * 4), max4B = Math.floor((budgets.breakfast + 50) * 4);
  const base4L = Math.floor(budgets.lunch * 4), max4L = Math.floor((budgets.lunch + 50) * 4);
  const base4D = Math.floor(budgets.dinner * 4), max4D = Math.floor((budgets.dinner + 50) * 4);
  const lightEx = existing.slice(0, 20).map(r => r.name).join("、"), lightPan = pantry.slice(0, 25).map(p => p.name).join("、");
  const themeInstruction = theme === "auto"
    ? "1日ごとに「和食」「洋食」「中華」のテーマを決め、各日の昼食・夕食は必ずその日のテーマで統一し、和洋中がチグハグに混ざらないようにしてください。各日のオブジェクトに \"theme\":\"和食\" 等を入れてください。"
    : `すべて【${theme}】のテーマで統一し、主食・主菜・汁物・副菜が【${theme}】でまとまるようにしてください。各日のオブジェクトに \"theme\":\"${theme}\" を入れてください。`;

  return `家庭料理AIとして${people}人分の${days}日間の献立を作成。
【4人分合計の予算（予算を余らせずギリギリ〜+50円/人までしっかり使うこと！）】
・朝：目安${base4B}円〜上限${max4B}円（1人+50円までOK）
・昼：目安${base4L}円〜上限${max4L}円（1人+50円までOK）
・夕：目安${base4D}円〜上限${max4D}円（1人+50円までOK）
※ 安く抑えて予算を余らせるのはNGです！上限ギリギリ〜+50円/人までの範囲をしっかり使い切り、満足感のあるボリュームと品数（主食・主菜・汁物＋副菜(d)や小鉢(k)を積極的に追加）にしてください。
【テーマ統一・バランス（厳守）】
・${themeInstruction}
【各食必須・禁止事項（厳守）】
・朝食(b)の主食はご飯・おにぎり・パン（トースト等）のみ。ラーメン・焼きそば・パスタ・チャーハン等の重い麺/炒飯は朝絶対禁止！
・夕食(d)の主食にパン・トースト・クロワッサン・おにぎり・サンドイッチは禁止！必ず温かいご飯・麺・丼等でしっかりお腹いっぱいになる主食にすること。
・昼食(l)と夕食(d)の主菜(m)は必ず「肉料理」または「魚料理」にすること！卵だけ・豆腐だけ・ゆで卵・野菜だけは昼夕の主菜禁止。
・ゆで卵・温泉卵・生卵・目玉焼き単品は全時間帯で禁止！朝食の主菜は「目玉焼きとウインナー」「ベーコンエッグ」「だし巻き卵」「焼き鮭」「納豆と焼き海苔」等のおかずにすること。
・1食の中で主菜と副菜・小鉢の料理名やメイン食材（もやし、卵、キャベツ等）を絶対にかぶらせないこと！
・c:"p"(汁物)＝味噌汁やスープ等のみ！牛乳・お茶・ジュース等の飲み物は絶対に入れないこと。
【初めて作る人にもわかりやすい作り方・コツ】
・s(作り方配列)は切り方・火加減・加熱時間(約○分)・仕上がりの目安まで書いた詳しい4工程前後にすること。
・k(ポイント・コツ)は失敗しないコツと美味しくなる理由を丁寧に1〜2文書くこと。
【在庫優先】${lightPan || "なし"}【期限注意】${JSON.stringify(expiry)}
【登録レシピ】${lightEx || "なし"}【重複禁止】${previous.slice(0, 35).join("、") || "なし"}
【避ける】${avoid.join("、") || "なし"}【使いたい】${body.wanted || "なし"}

以下のJSONのみ出力(Markdown不要):
{"days":[{"day":1,"theme":"和食","b":[料理],"l":[料理],"d":[料理]}]}
料理:{"c":"s|m|d|p|k","n":"料理名","t":15,"p":160,"i":["材料名 4人分量"],"s":["1. 下ごしらえ...","2. 火加減と加熱...","3. 味付け...","4. 仕上げ..."],"k":"失敗しないコツと理由"}`;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors(origin), "Access-Control-Max-Age": "86400" } });
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: "許可されていない接続元です。" }, 403, origin);
    if (request.method !== "POST") return json({ error: "POSTで送信してください。" }, 405, origin);

    try {
      const body = await request.json();
      const accessCode = request.headers.get("X-App-Code") || body.accessCode || "";
      if (!env.APP_ACCESS_CODE || accessCode !== env.APP_ACCESS_CODE) return json({ error: "接続コードが正しくありません。" }, 401, origin);

      const url = new URL(request.url);
      if (url.pathname.endsWith("/import")) {
        const recipeUrl = String(body.url || "").trim();
        if (!recipeUrl) return json({ error: "レシピURLがありません。" }, 400, origin);
        let parsedUrl; try { parsedUrl = new URL(recipeUrl); } catch (_) { return json({ error: "URLの形式が正しくありません。" }, 400, origin); }
        if (!["http:", "https:"].includes(parsedUrl.protocol)) return json({ error: "このURLは読み込めません。" }, 400, origin);
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
        try {
          const page = await fetch(parsedUrl.toString(), { headers: { "User-Agent": "Mozilla/5.0", "Accept": "text/html" }, signal: controller.signal });
          if (!page.ok) throw new Error("ページを取得できませんでした。");
          const html = await page.text(), scripts = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
          let recipe = null;
          const findR = v => { if (!v) return null; if (Array.isArray(v)) { for (const x of v) { const f = findR(x); if (f) return f; } } if (typeof v !== "object") return null; const t = Array.isArray(v["@type"]) ? v["@type"] : [v["@type"]]; if (t.some(x => String(x).toLowerCase() === "recipe")) return v; return v["@graph"] ? findR(v["@graph"]) : null; };
          for (const m of scripts) { try { recipe = findR(JSON.parse(m[1])); if (recipe) break; } catch (_) {} }
          if (!recipe) return json({ error: "レシピ情報を見つけられませんでした。" }, 422, origin);
          const steps = [];
          const col = v => { if (!v) return; if (typeof v === "string") steps.push(v); else if (Array.isArray(v)) v.forEach(col); else if (typeof v === "object") { if (v.text) steps.push(String(v.text)); else if (v.name) steps.push(String(v.name)); if (v.itemListElement) col(v.itemListElement); } };
          col(recipe.recipeInstructions);
          return json({ recipe: { name: recipe.name || "読み込んだレシピ", description: recipe.description || "", ingredients: safeArray(recipe.recipeIngredient, 100).map(x => ({ name: String(x), amount: "" })), steps, source_url: parsedUrl.toString(), minutes: recipe.totalTime || "", image: Array.isArray(recipe.image) ? recipe.image[0] : (typeof recipe.image === "string" ? recipe.image : recipe.image?.url || "") } }, 200, origin);
        } finally { clearTimeout(timer); }
      }

      if (!env.GEMINI_API_KEY && !env.GROQ_API_KEY && !env.MISTRAL_API_KEY && !env.OPENROUTER_API_KEY && !env.AI) {
        return json({ error: "AIキーまたはWorkers AIが設定されていません。" }, 500, origin);
      }
      const days = Math.min(7, Math.max(1, Number(body.days) || 7));
      const people = Math.min(40, Math.max(1, Number(body.people) || 4));
      const theme = String(body.theme || "auto");
      const budgets = { breakfast: Math.max(0, Number(body.budgets?.breakfast) || 0), lunch: Math.max(0, Number(body.budgets?.lunch) || 0), dinner: Math.max(0, Number(body.budgets?.dinner) || 0) };
      const context = { days, people, theme, budgets, avoid: safeArray(body.avoid, 40), existing: safeArray(body.existing, 30), previous: safeArray(body.previous, 50), pantry: safeArray(body.pantry, 35), expiry: body.expiry && typeof body.expiry === "object" ? body.expiry : {} };

      const prompt = buildCompactPrompt(body, context);
      const res = await callAI(env, prompt, 8000);
      const week = normalizeDays(res.parsed, days, theme);

      for (const row of week) {
        for (const mealName of ["breakfast", "lunch", "dinner"]) {
          const checked = checkMeal(row.meals[mealName], people, budgets[mealName], row.day, mealName, row.theme);
          if (!checked.valid) throw new Error(`${row.day}日目の${mealName}に必須品がありません。`);
          row.meals[mealName] = checked.dishes;
        }
      }
      return json({ days: week, meta: { days, people, theme, modelUsed: res.modelUsed } }, 200, origin);
    } catch (error) {
      return json({ error: error.message || "献立の作成に失敗しました。" }, 500, origin);
    }
  }
};

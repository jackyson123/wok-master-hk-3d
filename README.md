# 香港大牌檔・鑊氣神廚 3D · Wok Master HK 3D

> 一鑊一鏟炒出鑊氣 —— 3D 港式大牌檔拋鑊街機遊戲
> Toss the wok, catch flying fried rice, beef ho fun and typhoon-shelter crab in a cel-shaded Hong Kong dai pai dong at night.

[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.187-000?logo=threedotjs)](https://threejs.org/)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

- **Live**：https://wok-master-hk-3d.vercel.app
- **GitHub**：https://github.com/jackyson123/wok-master-hk-3d
- **介面**：繁體中文（廣東話）＋ English 副標

---

## 🇭🇰 中文介紹

### 玩法（一開即玩得明）
你係「明記小炒」大牌檔嘅鑊氣神廚：喺猛火煤氣爐上面翻炒生鐵大鑊，**向上掃（或空白鍵 / W / 撳「拋鑊」掣）拋鑊**，把食材拋到半空；**左右拖曳（或 A / D、方向鍵、◀ ▶ 掣）移動鐵鑊**，喺食材跌落嚟嗰刻接住佢哋。

- **🔥 火候條（Heat Bar）**：猛火一路加熱，中間 **黃金區間**（55%–88%）拋鑊最好 —— 會加「黃金拋鑊」分數同鑊氣 meter。太耐唔拋，火候去到 100% 就會 **燶底**：每秒扣 80 分、連擊清零、鑊底出黑煙。每次拋鑊都會散熱 34%。
- **🔥 鑊氣爆發 Fever**：金色拋鑊同一粒粒接住食材會儲滿「鑊氣」meter；儲滿即爆發 8 秒 —— 分數倍數升至 **×2 / ×3 / ×5**（連擊 8 / 20 以上），全場火花、油鑊金光。
- **連擊倍數**：連續接住食材唔跌，8 連擊 ×2、20 連擊 ×3、40 連擊 ×5；跌咗出鑊就清零。
- **出菜**：每接夠一定數量就出一個碟，每味菜 3 碟，完成後按分數＋燶底次數＋接住率評 **S / A / B** 級。

### 四大模式
| 模式 | 特色 | 盤數 |
| --- | --- | --- |
| 🍚 **揚州炒飯** | 輕身多粒（26 粒飯粒、蝦仁、叉燒、蔥花），拋起散開要接得準 | 每碟 30 粒・3 碟 |
| 🍜 **乾炒牛河** | 易黐底、火候升得最快（0.20/s），河粉牛肉洋蔥要密密拋 | 每碟 22 粒・3 碟 |
| 🦀 **避風塘炒蟹** | 重身大件蟹塊配蒜酥辣椒，拋高節奏感強、分數高 | 每碟 16 粒・3 碟 |
| 🌃 **夜市 Rush** | 60 秒無限挑戰，每 15 秒轉一味（炒飯 → 牛河 → 炒蟹 → 炒飯…），限時衝最高分同 **S / A / B** 等級 | S ≥ 9,000・A ≥ 5,000・B ≥ 2,200 |

- **紀錄**：每味菜最佳分、夜市最高分同級別、靜音設定會存喺瀏覽器 `localStorage`（`wok-master-hk-3d:v1`）。
- **音效**：全 Web Audio 即時合成（無音檔）—— 猛火「轟」底噪（跟火候大細）、拋鑊「鏘」金屬聲、落鑊「滋滋」、連擊、Fever 叮鈴、燶底嘶嘶、出菜音；右上角有靜音掣。

### 操作一覽
| 動作 | 觸控 / 滑鼠 | 鍵盤 |
| --- | --- | --- |
| 拋鑊 | 向上一掃、點一下畫面、或撳底部「拋鑊」掣 | `空白鍵` / `W` / `↑` |
| 移動鐵鑊 | 左右拖曳畫面、或按住 ◀ ▶ | `A` `D` / `←` `→` |
| 暫停 | 右上角 ⏸ | `Esc` / `P` |
| 靜音 | 右上角喇叭 | `M` |
| 開始 / 下一味 / 再嚟 | 畫面上嘅掣 | `Enter` / `空白鍵` |

### 3D 場景（Three.js 卡通黑邊 Diorama）
- **前景**：生鐵大炒鑊（木柄、鐵邊、鑊耳）、藍紅猛火煤氣爐頭（一圈 30 支藍／橙火焰）、動態火舌同熱氣、石油氣罐；火候高時火焰變高變橙、鑊底泛紅；Fever 時轉金色。
- **背景**：綠色鐵皮檔口（波浪鐵皮紋）、紅白間條簷篷、「明記小炒」手寫招牌、菜牌、掛爐燒味、暖黃燈泡串、霓虹招牌「大排檔」「明記小炒」「鑊氣」「宵夜」「WOK HEI」、摺檯摺凳、紅黃膠凳、啤酒箱、桶、遠處城市燈火同月亮。
- **物理與視覺同步**：每個 frame 都會將**每一粒食材**嘅物理位置同旋轉（Euler XYZ → quaternion）寫入對應嘅 `InstancedMesh` 矩陣，拋物線飛起 → 跌落鑊邊 → 喺鑊內彈跳一次 → 落定又可以被下次拋起；跌出鑊就跌落地面、1.25 秒後補貨返鑊。

### 技術架構
```
src/
  app/                 layout.tsx（metadata / OG / icon）、page.tsx、globals.css（Tailwind 4 + 全部 HUD/overlay 樣式）
  components/          GameShell（canvas、輸入、rAF loop、__wok debug API）、Hud、Overlays、icons
  lib/game/            constants、dishes、physics（WokPhysics）、scoring、simulation（GameSim）、storage、rng、types
  lib/scene/           textures（canvas 貼圖 / 霓虹 / 天空 / 城市）、materials（toon + 黑邊）、props（檔口 / 鑊 / 爐 / 枱凳）、world（renderer、鏡頭、粒子、食材同步）、audio（Web Audio）
tests/                 Vitest 單元測試（physics / scoring / simulation）49 個
e2e/                   Playwright E2E（boot / gameplay / motion / stability）× 3 個 viewport
scripts/               shoot.mjs（docs 截圖）、shoot-live.mjs（live 驗證＋下載截圖）
```

- **Next.js 15 App Router + React 19 + TypeScript 5.9 + Tailwind CSS 4 + Three.js 0.187**；全靜態 client-side 遊戲（冇 server route、冇 hydration 風險：唔用 `toLocaleString`、SSR HTML 100% 確定）。
- **WebGL 穩定**：共用材質／幾何、最多 10 個 `InstancedMesh`（全部菜式預先建立、閒置時 `count = 0`）、320 顆 additive 火花＋96 顆 smoke/steam 粒子池、`webglcontextlost`/`restored` 處理、`?quality=low` 降質。
- **效能**：桌面 1440×900 約 500 draw calls、~22k 三角形、18 張貼圖；手機 390×844 約 280 calls、~14k 三角形。headless SwiftShader 只有幾 fps，真機 60 fps 未實測。
- **套用過嘅 skill**：`threejs-game-skills`（AAA graphics：形 → 材質 → 燈光、toon + 描邊、VFX）、`diorama`（小場景層次＋暖燈夜景）、`motion-design-skill`（彈入、脈衝、Fever 節奏）、`game-creator`（每 frame 同步、資源池、QA）。

### 截圖（實機 headless Chromium / SwiftShader）
| 桌面 1440×900 | 手機 390×844 |
| --- | --- |
| ![桌面標題](docs/screenshots/desktop-title.png) | ![手機標題](docs/screenshots/mobile-title.png) |
| ![桌面遊玩](docs/screenshots/desktop-play.png) | ![手機遊玩](docs/screenshots/mobile-play.png) |
| ![拋鑊拋物線](docs/screenshots/desktop-flight.png) | ![手機拋鑊](docs/screenshots/mobile-flight.png) |
| ![鑊氣爆發](docs/screenshots/desktop-fever.png) | ![手機鑊氣爆發](docs/screenshots/mobile-fever.png) |
| ![出菜評級](docs/screenshots/desktop-clear.png) | ![手機出菜評級](docs/screenshots/mobile-clear.png) |

平板 980×1400：`docs/screenshots/tablet-{title,play,flight,fever}.png`

### 開發
需要 **Node.js ≥ 22.14**（Node 22.11 建置 Tailwind 4 會中 ESM `require()` 錯）。

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm run start
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # Vitest 單元測試（49）
npm run test:e2e     # Playwright（1440×900 / 980×1400 / 390×844）
```

- E2E 前先 `npm run build`；Playwright 會自動 `npm run start -p 3418`。
- `BASE=https://wok-master-hk-3d.vercel.app node scripts/shoot-live.mjs` 可驗證 live 站並輸出截圖。
- 遊戲內 `window.__wok` 係測試用 debug API（`getState / toss / setWok / stepFrames / sampleFlight / ingredientAudit / forceHeat / forceFever / loseContext …`）。
- 部署：Vercel（`vercel.json`: framework nextjs、region `hkg1`），全靜態 prerender。

### 已知限制
- 分數同紀錄只存喺本機 `localStorage`，冇線上排行榜。
- headless SwiftShader 環境只有幾 fps；真機 GPU 60 fps 未實測。
- 音效要用家第一次觸控／按鍵後先解鎖（瀏覽器自動播放政策）。

---

## 🇬🇧 English

### The game
A cel-shaded 3D Hong Kong **dai pai dong** wok-tossing arcade game. You are the wok master of “明記小炒”: **swipe up (or press Space / W / the 拋鑊 button) to toss the wok**, sending ingredients into ballistic arcs, and **drag left/right (or A/D, arrow keys, ◀ ▶ pad buttons) to slide the iron wok underneath** and catch them as they fall.

- **Heat bar** — the gas burner keeps heating the wok. Toss inside the **golden zone (55–88%)** for golden-toss bonus points and Wok Hei meter. Let it hit 100% and the wok **burns (燶底)**: −80 points per second, combo reset, black smoke. Every toss cools the wok by 34%.
- **Wok Hei Fever** — golden tosses and catches fill the Wok Hei meter. At 100% Fever triggers for 8 s, raising the multiplier to **×2 / ×3 / ×5** (by combo), with golden flames and sparks everywhere.
- **Combo** — consecutive catches without a miss: 8 → ×2, 20 → ×3, 40 → ×5. A missed catch resets it.
- **Plates** — every N catches serves a plate; 3 plates clear a classic dish, graded **S / A / B** from score, burns and catch accuracy.

### Modes
| Mode | Twists | Plates |
| --- | --- | --- |
| 🍚 **Yangzhou Fried Rice** | 26 light pieces (rice, shrimp, char siu, scallion) scatter wide | 30 catches × 3 |
| 🍜 **Dry-fried Beef Ho Fun** | Sticky and heats fastest (0.20/s) — toss constantly | 22 catches × 3 |
| 🦀 **Typhoon Shelter Crab** | Heavy chunks with garlic and chilli, high-value | 16 catches × 3 |
| 🌃 **Night Market Rush** | 60 s score attack; the dish rotates every 15 s; rank **S ≥ 9,000 / A ≥ 5,000 / B ≥ 2,200** | — |

Records (per-dish best, Rush best + rank, mute) are stored in `localStorage` under `wok-master-hk-3d:v1`. All sound is synthesised live with Web Audio (roaring burner bed tied to heat, metallic toss “鏘”, sizzle, fever chimes, burn hiss) and can be muted.

### Controls
| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Toss the wok | swipe up, tap the playfield, or press 拋鑊 | `Space` / `W` / `↑` |
| Move the wok | drag left/right, or hold ◀ ▶ | `A` `D` / `←` `→` |
| Pause | ⏸ top-right | `Esc` / `P` |
| Mute | speaker top-right | `M` |
| Start / next dish / retry | on-screen buttons | `Enter` / `Space` |

### 3D scene
A Three.js night-market diorama with toon shading and cartoon outlines: a cast-iron wok with a wooden handle over a gas burner with animated blue/orange flame tongues, LPG cylinder, green corrugated-tin stall, striped awning, painted “明記小炒” sign, menu board, hanging roast meats, warm bulb strings, neon signs (大排檔 / 明記小炒 / 鑊氣 / 宵夜 / WOK HEI), folding tables and plastic stools, crates, a city skyline and the moon. **Every frame copies each ingredient's physics pose (position + Euler rotation) into its `InstancedMesh` matrix** — they arc up, bounce once in the wok, settle, relaunch, or fall to the pavement and respawn after 1.25 s.

### Stack & verification
Next.js 15 (App Router, static prerender), React 19, TypeScript 5.9, Tailwind CSS 4, Three.js 0.187, Web Audio; Vitest 49 unit tests; Playwright E2E on **1440×900, 980×1400, 390×844** covering boot/brand/controls, golden toss, miss/burn/fever, rank & records, a full autopilot clear of all three dishes, the 60 s Rush run, per-frame rendered-mesh motion (`sampleFlight` / `ingredientAudit`), drag/swipe input, 120 s simulated soak, 120 s real-time rAF soak (desktop), WebGL context loss/restore and resource pooling.

```bash
npm install
npm run dev        # dev server
npm run build      # production build (Node ≥ 22.14 recommended)
npm test           # unit tests
npm run test:e2e   # Playwright (build first)
BASE=https://wok-master-hk-3d.vercel.app node scripts/shoot-live.mjs   # live verification + screenshots
```

### Known limitations
- Records are local only (no online leaderboard).
- Headless SwiftShader runs at a few fps; real-device 60 fps is not verified here.
- Audio unlocks on the first user gesture (browser autoplay policy).

## License
[MIT](LICENSE) © 2026 Jacky

# 热量账本 · CaliFit Tracker

一款面向个人与小圈子亲友的**本地优先（Local-First）**健康饮食热量与健身记录应用，支持网页端、iOS PWA 主屏安装与 Android 原生 `.apk` 打包。

## 核心特性

- **无 API Key 完整可用（100% 离线开箱即用）**
  - **214 种中式与备赛食物库**：涵盖常见家常菜、外食、**0 油 0 盐备赛生重食材**、**精确到 0.5g/1g 的油盐酱料**与 **62 种高钾消水肿天然食材**，内置**备餐拼盘合并记账**及 **28 道智能缺口精算食谱**（10 道家常美味 + 18 道 IFBB 备赛食谱，支持口味切换、忌口排除与换一批）。
  - **动态代谢、电解质与营养引擎**：内置 Mifflin-St Jeor 基础代谢公式、**EWMA 平滑趋势体重**与 **动态自适应代谢引擎（Adaptive TDEE）**、*Eric Helms / ISSN* `0.5%~1.0%/周` 掉秤防掉肌预警、**4 餐亮氨酸蛋白合成脉冲灯**（`0.4 g/kg/餐`）、**膳食纤维追踪**（`14g / 1000 kcal`），以及随**运动排汗与按需碳循环**动态联动的钠/钾/饮水目标。
  - **专业运动与力量训练日志**：内置**备赛爬坡快走与 Zone 2 黄金燃脂心率区间**、手表直录；力量训练支持**自动带出上次历史重量与 `+2.5kg` 渐进超负荷**、实时 Epley `1RM` 与 **`🏆 PR!` 新纪录徽章**、**单动作历史力量成长曲线**、**8 套经典分化（PPL / 上下肢 / 五分化）与无限自定义课表模板**、**组间休息悬浮倒计时**、热身组（`W`）/`RIR` 标记、*PeerJ 2024* **科学减载模式（减组不减重）**、**每周六大肌群 10~20 有效组进度条**及**每周训练营养复盘战报**。
  - **恢复自调节、补剂舱与体态档案**：支持 1 秒睡眠与恢复体感打卡（缺觉掉肌警示 + 科学 Refeed 碳水回填提醒）、按需开启的 **ISSN A级循证补剂舱**（一水肌酸 28 天饱和度 + 练前咖啡因 `3~6 mg/kg` 剂量与 `16:00` 睡眠禁咖线）、**软尺围度与美国海军体脂率 % / FFMI 测算**，以及 **100% 纯本地隐私双日期形体对比照**（正/侧/背三角度本地压缩保存，绝不上传云端）。
- **可选多模型 AI 增强（自带 Key，仅存本地设备）**
  - **AI 拍照/文字识菜 & 冰箱定制食谱**：自动识别中式家常菜、备赛生重与隐藏烹调用油/调味料，估算热量、三大营养素、纤维与钠钾含量；也可根据冰箱现有食材按剩余缺口生成定制食谱。
  - **AI 自然语言力量训练拆解**：如输入「卧推 60kg 4x10，哑铃飞鸟 12kg 3x12」，自动生成结构化动作与组次。
  - **AI 私人营养教练**：对话自动注入当日实时摄入、剩余热量预算与蛋白质缺口；教练给出新目标时支持**一键应用为每日目标**。
- **本地优先 + 小圈子友好 + 可选云同步**
  - 默认全部数据存在本机 IndexedDB（Dexie v4），支持随时**导出/恢复完整 JSON 备份文件**。
  - 支持生成 `CALIFIT-AI:...` **小圈子共享配置码**，亲友粘贴即可一键启用 AI，无需手动填写接口地址与模型名。
  - 可选接入免费的 **Supabase** 跨端云同步，附带完整 8 张表的建表与 RLS 行级隐私隔离 SQL（同步过程自动剥离 AI API Key、食物照片与形体对比照）。

---

## 本地开发与测试

环境要求：Node.js 20+（推荐 Node.js 22）。

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器
npm run dev

# 3. 运行单元测试（Vitest）
npm test

# 4. 生产构建（TypeScript 检查 + Vite + PWA Service Worker）
npm run build
```

---

## 网页端部署与 iPhone 添加到主屏幕（PWA）

本项目构建产物为纯静态单页应用（`dist/` 目录），可免费部署至任意静态托管平台：

- **Cloudflare Pages**：连接 GitHub 仓库，构建命令填 `npm run build`，输出目录填 `dist`。
- **Vercel**：导入仓库后自动识别 Vite，直接部署。
- **GitHub Pages**：将 `dist/` 发布到 `gh-pages` 分支或使用官方 `actions/deploy-pages` 工作流。

**iPhone / iPad 安装为类原生 App（PWA）**：
1. 使用 iOS **Safari** 打开已部署的 HTTPS 网址。
2. 点击底部工具栏的 **分享** 图标 → 选择 **「添加到主屏幕」**。
3. 桌面图标启动后即可全屏沉浸式使用，并支持离线打开与记录。

---

## 自动编译与下载 Android `.apk`（GitHub Actions）

仓库已内置 Capacitor Android 工程（`android/`）与自动化构建工作流 [`.github/workflows/release-apk.yml`](.github/workflows/release-apk.yml)，无需在本机安装 Android Studio：

### 方式一：推送版本标签自动发布到 GitHub Releases（推荐）

```bash
git tag v1.0.0
git push origin v1.0.0
```

推送后等待约 2~4 分钟，前往 GitHub 仓库的 **Releases** 页面即可直接下载 `CaliFit-Tracker.apk` 并发送到安卓手机安装。

### 方式二：手动触发工作流构建

1. 打开 GitHub 仓库 → **Actions** → 选择 **Build & Release Android APK**。
2. 点击右侧 **Run workflow** 手动触发。
3. 构建完成后在本次运行页面的 **Artifacts** 区域下载 `CaliFit-Tracker-APK` 解压安装。

> 说明：工作流默认使用 Android Gradle `assembleDebug` 生成已包含 v1+v2 签名的可安装 `.apk`，零密钥配置即可直接安装到安卓手机；如需上架应用商店，可自行在 GitHub Secrets 中配置正式发布 Keystore 并改用 `assembleRelease`。

---

## AI 模型推荐配置与小圈子配置码

在应用内进入 **「AI 教练与设置」→「档案与系统设置」→「AI 模型配置」**，点击快捷预设并填入自己的 API Key 即可：

| 服务商预设 | 协议类型 | 推荐文本模型 | 推荐视觉识菜模型 | 特点 |
| :--- | :--- | :--- | :--- | :--- |
| **通义千问 Qwen-VL**（推荐） | OpenAI 兼容 | `qwen-plus` | `qwen-vl-plus` | 国内直连稳定，中式家常菜/外卖识别准确 |
| **DeepSeek** | OpenAI 兼容 | `deepseek-chat` | *(留空)* | 纯文本性价比高，适合文字记餐、力量拆解与教练对话 |
| **Google Gemini** | Gemini | `gemini-2.5-flash` | `gemini-2.5-flash` | 原生多模态图文识菜与长上下文对话 |
| **自定义 OpenAI 兼容** | OpenAI 兼容 | 任意模型名 | 任意视觉模型名 | 支持自建代理或 One-API / OpenRouter 等兼容接口 |

### 小圈子共享配置码用法

1. 已配置好 API Key 的用户在设置页点击 **「生成并复制小圈子配置码」**，获得 `CALIFIT-AI:...` 编码字符串。
2. 将配置码发给信任的家人或朋友。
3. 对方打开应用 → **「档案与系统设置」** → 粘贴配置码并点击 **「粘贴配置码一键导入」** 即可立刻使用 AI 功能。

> ⚠️ 安全提示：配置码包含你的 API Key，请仅在信任的亲友小圈子内私下分享，切勿公开张贴。

---

## 可选：Supabase 免费跨端云同步配置

如果希望在电脑网页与手机 App 之间同步记录，可使用 Supabase 免费套餐（无需自建后端）：

1. 前往 [Supabase](https://supabase.com/) 创建免费项目。
2. 打开项目控制台的 **SQL Editor**，复制并执行仓库中的 [`supabase/schema.sql`](supabase/schema.sql)（也可直接在应用设置页展开 **「查看 / 复制 Supabase 建表与 RLS 隐私隔离 SQL」** 一键复制）。
3. 在 Supabase 控制台的 **Project Settings → API** 获取 **Project URL** 和 **anon public key**。
4. 在应用 **「档案与系统设置」→「Supabase 免费跨端云同步」** 中填入 URL 与 Anon Key，注册或登录邮箱账号，即可随时点击 **「立即双向同步」**。
5. 隐私保护：所有云端表默认开启 `auth.uid() = user_id` 行级安全策略（RLS），每人仅能读写自己的数据，且同步过程不会上传 AI API Key 与食物照片。

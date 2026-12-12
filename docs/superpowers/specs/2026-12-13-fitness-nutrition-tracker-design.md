# 全场景个人健身与热量收支管理系统（AI 增强版）设计规格说明书

- **日期**：2026-12-13
- **目标定位**：自用与小圈子朋友共享的跨端（网页端 + Android APK）个人热量账本、力量/有氧日志与 AI 营养助手
- **核心架构路线**：Local-First（本地离线优先）+ 无 API Key 完整可用 + 多模态 AI 提效增强 + 可选 Supabase 免费云同步

---

## 1. 项目目标与设计原则

### 1.1 核心目标
帮助用户把每天**“吃进去多少（饮食热量与蛋白质/碳水/脂肪）”**和**“消耗掉多少（基础代谢 + 有氧/日常活动 + 力量训练）”**算成一笔清晰的每日热量收支账，降低中式家常菜记录和健身房力量日志记录的操作门槛。

### 1.2 四大工程原则
1. **无 AI Key 完整可用（Graceful Degradation）**：不配置任何大模型 API Key 时，系统依靠内置科学代谢公式引擎、内置离线中式常见食物库与离线运动 METs 库，依然是一套功能 100% 闭环的热量与健身记录软件；配置 API Key 后额外解锁“拍照/一句话识菜、一句话拆解力量训练表、AI 营养教练问答”三大提效功能。
2. **本地优先、零延迟离线可用（Local-First）**：所有读写直接操作设备本地 IndexedDB（`Dexie.js`），0 毫秒界面响应，断网可完整使用，支持本地 JSON 一键备份导出与恢复。
3. **免买服务器实现多端同步（Optional Serverless Sync）**：可选接入免费 Supabase 云数据库（500MB 免费额度，仅同步纯文本结构化账单，不同步原始图片）。登录同一账号后，电脑网页端与手机 App 自动增量同步；通过行级安全策略（RLS）严格隔离小圈子不同朋友的数据隐私。
4. **一套代码多端交付**：同一套前端工程既可静态部署为响应式网页端（电脑宽屏仪表盘 + 手机 Safari/Chrome PWA 桌面图标模式，兼容 iPhone），又可通过 Capacitor + GitHub Actions 自动编译产出可直接安装的 Android `.apk` 发布到 GitHub Releases。

---

## 2. 技术栈与四层解耦架构

### 2.1 技术选型
- **前端核心**：`React 19` + `TypeScript` + `Vite 6`
- **样式与动效**：`Tailwind CSS v4` + `Lucide React`（图标）
- **图表可视化**：`Recharts`（热量缺口柱状图、三大营养素环形/进度条、体重与训练容量折线图）
- **本地数据库与响应式查询**：`Dexie.js 4` + `dexie-react-hooks`（`useLiveQuery`）
- **轻量状态与数据校验**：`Zustand`（UI 瞬态与同步状态）+ `Zod`（严格校验 AI 返回 JSON 与导入备份文件）
- **PWA 与移动端封装**：`vite-plugin-pwa`（离线缓存与 iOS 主屏幕支持）+ `Capacitor 6/7`（Android `.apk` 封装、相机与本地相册调用）
- **可选云同步后端**：`@supabase/supabase-js`（Auth 邮箱登录 + Postgres 数据表增量同步）
- **自动化测试**：`Vitest` + `@testing-library/react`

### 2.2 四层模块边界（严格单向依赖）
```text
src/
├── domain/        # ① 科学计算引擎与离线预设库（纯 TypeScript 函数，零 UI/网络依赖，100% 单元测试覆盖）
│   ├── metabolism.ts     # Mifflin-St Jeor 基础代谢(BMR)、TDEE、减脂/增肌三大营养素目标推荐算法
│   ├── energy.ts         # 运动 METs 消耗计算、力量训练总容量(Volume)统计、每日净热量差汇总
│   ├── presetFoods.ts    # 内置 120+ 常见中式主食/肉蛋奶/蔬果/快餐离线营养数据（每100g及常见份量）
│   └── presetWorkouts.ts # 内置 40+ 常见有氧运动与健身房力量动作库（含部位分类与标准 MET 系数）
├── db/            # ② 本地优先存储层（Dexie 数据库定义、CRUD 封装、JSON 备份导入导出）
├── sync/          # ③ 可选云同步层（Supabase 客户端动态初始化、增量 Push/Pull、LWW 冲突解决与软删除）
├── ai/            # ④ 多模态 AI 适配层（图片前端压缩、Google Gemini 与 OpenAI 兼容接口适配、Zod 结构化解析）
└── features/      # ⑤ 自适应视图交互层（按业务域拆分：dashboard / meals / workouts / coach-settings）
```

---

## 3. 无 API Key 模式 vs 开启 AI 模式功能对照

| 功能模块 | 未配置 AI API Key（默认开箱即用） | 已配置 AI API Key（额外解锁提效包） |
| :--- | :--- | :--- |
| **个人目标定制** | 输入身高、体重、年龄、性别、活动量与目标，**本地科学公式 0 秒算出**每日目标热量与蛋白质/碳水/脂肪克数，支持手动微调 | 额外支持与 **AI 营养教练对话定制目标**（如针对平台期、特殊饮食习惯微调），并一键应用到档案 |
| **每日饮食记录** | 1. 搜索**内置 120+ 中式常见食物离线库**按克数/份数入账<br>2. **“我的常吃”**一键复用收藏菜品<br>3. 手动填写热量与三大营养素 | 额外解锁 **AI 拍照识菜 + 自然语言描述拆解**（自动识别家常菜食材与烹饪油脂，估算热量与三大营养素，确认后入账并可存为常吃） |
| **运动与力量日志** | 1. 选**内置有氧/球类项目 + 时长**自动按体重与 METs 算消耗<br>2. 手动点选动作库记录**力量训练（组数 × 重量kg × 次数）**并算总容量与消耗<br>3. 直接手填运动手表/手环消耗大卡 | 额外解锁 **AI 一句话生成训练日志**（如输入“练胸45分钟，卧推60kg 4组10次…”，自动拆解成动作组数表并匹配肌群强度算出消耗） |
| **看板与趋势复盘** | 100% 可用（今日剩余热量、三大营养素进度条、体重记录、7/30 天收支与体重折线图） | 同左，且 AI 问答会自动读取当日已吃/已练实时数据给出补齐建议（如“今晚吃啥补够剩余 35g 蛋白质”） |
| **备份与多端同步** | 100% 可用（本地离线存储、JSON 导入导出、Supabase 跨端云同步） | 同左（支持生成“小圈子 AI 配置口令”方便朋友一键粘贴导入模型接口配置，可选使用） |

---

## 4. 核心科学计算公式规范（`src/domain/`）

### 4.1 基础代谢（BMR）与每日总消耗基准（TDEE）
采用运动营养学标准 **Mifflin-St Jeor 公式**：
- **男性**：`BMR = 10 × 体重(kg) + 6.25 × 身高(cm) - 5 × 年龄 + 5`
- **女性**：`BMR = 10 × 体重(kg) + 6.25 × 身高(cm) - 5 × 年龄 - 161`
- **日常非刻意运动基准消耗（Base TDEE）**：`BMR × 日常活动系数`
  - 久坐办公：`1.2`
  - 轻度活动（日常通勤走动）：`1.35`
  - 中度活动（站立工作或高频走动）：`1.5`
  - 高体力活动：`1.7`
  *(注：为避免把当天单独记录的健身运动重复算两次，日常活动系数衡量“日常非健身活动底盘”，当天打卡的运动消耗作为动态加成计入今日可支配热量额度，用户也可在设置中选择固定目标不随运动浮动。)*

### 4.2 每日目标热量与三大营养素默认推荐配比
根据目标类型计算推荐每日目标摄入热量 `targetCalories`：
- **减脂（fat_loss）**：`max(BMR, round(BaseTDEE - 450))`
  - 蛋白质：`1.8 g / kg体重`（`1g = 4 kcal`）
  - 脂肪：`0.8 g / kg体重`（`1g = 9 kcal`）
  - 碳水化合物：`剩余热量 / 4`（保底不低于 `80g`）
- **维持健康（maintain）**：`round(BaseTDEE)`
  - 蛋白质：`1.5 g / kg体重`，脂肪：`0.9 g / kg体重`，碳水：`剩余热量 / 4`
- **增肌（muscle_gain）**：`round(BaseTDEE + 280)`
  - 蛋白质：`1.8 g / kg体重`，脂肪：`0.9 g / kg体重`，碳水：`剩余热量 / 4`
*(所有目标数值均支持用户或 AI 建议一键覆盖与手动微调。)*

### 4.3 运动热量消耗与力量训练容量计算
- **标准运动消耗公式**：`caloriesBurned = round(MET × 体重(kg) × (时长分钟 / 60))`
- **力量训练默认 MET 分档**（当用户未手动填手表卡路里时）：
  - 小肌群 / 低密度训练（手臂、肩部孤立等）：`3.8 METs`
  - 常规综合力量训练（胸、背常规组）：`4.8 METs`
  - 大肌群高强度复合训练（深蹲、硬拉、高容量腿部/全身）：`5.8 METs`
- **力量训练总容量（Total Volume）**：`∑ (每组重量 weightKg × 完成次数 reps)`（自重动作 `weightKg = 0` 时单独统计总次数，负重动作累加总举铁公斤数）。
- **手表实测覆盖优先级**：任何运动记录若勾选/填写了 `isManualCalories = true`，一律以用户填入的手表实测卡路里为准。

### 4.4 今日看板核心账单口径
- `今日已摄入 (intakeCalories)` = 当日未软删除的所有 `meal_logs` 热量之和
- `今日运动消耗 (workoutCalories)` = 当日未软删除的所有 `workout_logs` 消耗热量之和
- `今日总消耗估算 (totalBurnedCalories)` = `BaseTDEE + workoutCalories`
- `今日剩余可吃热量 (remainingCalories)` = `targetCalories - intakeCalories + (includeWorkoutInBudget ? workoutCalories : 0)`（默认开启运动消耗折算进可吃额度，可在设置切换开关）
- `今日净热量差 (netDeficit)` = `totalBurnedCalories - intakeCalories`（正数代表热量缺口，负数代表热量盈余）

---

## 5. 数据模型设计（本地 Dexie 与云端 Supabase 对齐）

### 5.1 公共同步元数据接口
```typescript
export type SyncStatus = 'synced' | 'pending';

export interface SyncMeta {
  id: string;              // UUID v4
  updatedAt: number;       // 毫秒时间戳 Date.now()
  deletedAt: number | null;// 软删除毫秒时间戳，未删除为 null
  syncStatus: SyncStatus;  // 仅本地字段，标记是否待推送到 Supabase
}
```

### 5.2 五张核心业务表
1. **`user_profile`（单用户固定主键 `'current'`，云端映射该 `user_id` 唯一记录）**
   - `gender`: `'male' | 'female'`
   - `age`: `number`
   - `heightCm`: `number`
   - `weightKg`: `number`
   - `activityLevel`: `'sedentary' | 'light' | 'moderate' | 'active'`
   - `goalType`: `'fat_loss' | 'maintain' | 'muscle_gain'`
   - `targetCalories`: `number`
   - `targetProteinG`: `number`
   - `targetCarbsG`: `number`
   - `targetFatG`: `number`
   - `includeWorkoutInBudget`: `boolean`

2. **`meal_logs`（饮食记录表，索引：`date`, `updatedAt`, `syncStatus`）**
   - `date`: `string`（本地日期 `'YYYY-MM-DD'`）
   - `mealType`: `'breakfast' | 'lunch' | 'dinner' | 'snack'`
   - `title`: `string`（例如 `"少油番茄炒蛋 + 半碗米饭"`）
   - `portionNote`: `string`（例如 `"约 350g / 1份"`）
   - `calories`: `number`
   - `proteinG`: `number`
   - `carbsG`: `number`
   - `fatG`: `number`
   - `items`: `Array<{ name: string; amountDesc: string; calories: number; proteinG: number; carbsG: number; fatG: number }>`（支持一餐包含多个拆解子项）
   - `source`: `'ai' | 'preset' | 'favorite' | 'manual'`
   - `localPhotoDataUrl?`: `string`（仅保存在本地压缩后的缩略图 Base64，**上云同步时自动剥离该字段**，确保云数据库 0 图片体积占用）

3. **`favorite_foods`（我的常吃菜库表，索引：`updatedAt`, `syncStatus`）**
   - `name`: `string`
   - `defaultPortionDesc`: `string`
   - `calories`: `number`
   - `proteinG`: `number`
   - `carbsG`: `number`
   - `fatG`: `number`

4. **`workout_logs`（运动与力量日志表，索引：`date`, `updatedAt`, `syncStatus`）**
   - `date`: `string`（`'YYYY-MM-DD'`）
   - `category`: `'cardio' | 'strength'`
   - `title`: `string`（例如 `"户外慢跑"` 或 `"胸+三头训练"`）
   - `durationMinutes`: `number`
   - `metValue`: `number`
   - `caloriesBurned`: `number`
   - `isManualCalories`: `boolean`
   - `totalVolumeKg`: `number`（力量训练总容量，有氧为 `0`）
   - `exercises`: `Array<{ name: string; muscleGroup?: string; sets: Array<{ weightKg: number; reps: number }> }>`
   - `notes?`: `string`

5. **`weight_logs`（每日体重表，索引：`date`, `updatedAt`, `syncStatus`）**
   - `date`: `string`（`'YYYY-MM-DD'`，同一日期覆盖更新）
   - `weightKg`: `number`
   - `note?`: `string`

### 5.3 仅存设备本地的配置与会话数据（绝不上云）
- **`chat_messages`（Dexie 本地存储）**：保存与 AI 营养教练的问答历史，支持一键清空。
- **`local_settings`（`localStorage` 存储）**：
  - AI 配置：`provider`（`'openai_compatible' | 'gemini'`）、`baseUrl`、`apiKey`、`textModel`、`visionModel`（内置一键切换通义千问 Qwen-VL / DeepSeek / 豆包 / Gemini / OpenRouter 预设模板）。
  - 云同步配置：`supabaseUrl`、`supabaseAnonKey`、`lastPulledAt` 时间戳。

---

## 6. 页面布局与核心交互流程

### 6.1 自适应布局规范
- **手机端与 Android APK（屏幕宽度 `< 768px`）**：顶部精简日期切换栏 + 中部滚动内容区 + 底部固定 4 Tab 导航栏（适配状态栏与底部全面屏安全间距 `safe-area-inset`）。
- **电脑网页端（屏幕宽度 `>= 768px`）**：左侧固定品牌与导航侧边栏 + 右侧双栏/三栏宽屏工作区（看板页同屏展示今日营养圆环与近 7/30 天热量/体重双趋势图）。

### 6.2 四大核心视图
1. **今日看板（Dashboard）**
   - 顶部日期选择器（默认今天，可翻看补记历史日期）。
   - 核心热量收支主卡：剩余可吃大字提示 + 已摄入 / 运动消耗 / 基础代谢明细 + 今日净热量缺口标签。
   - 三大营养素卡片：蛋白质、碳水、脂肪克数进度条（吃超标时颜色醒目提示）。
   - 今日体重快捷打卡条 + 近 7 天 / 30 天「净热量收支 & 体重趋势」图表。
   - 今日已记三餐与运动时间线摘要（支持点击直接编辑或软删除）。

2. **记饮食（Meals）**
   - 餐次切换（早餐 / 午餐 / 晚餐 / 加餐）与 3 种录入面板 Tab：
     - **Tab 1：AI 识菜（拍照 + 一句话）**：支持调用相机拍照或相册选图 + 输入文字补充（如“少油，只吃了半盘”）；未配 API Key 时显示温和引导卡片并自动聚焦到离线食物库 Tab。AI 解析后弹出**可编辑预览卡**（展示拆解子食材、可拖动 `0.25x ~ 2.0x` 分量倍率滑块、可勾选“同时存入我的常吃”），确认后写入 `meal_logs`。
     - **Tab 2：常吃与内置食物库**：上方展示“我的常吃”（一键入账），下方实时搜索内置 120+ 中式常见食物（选克数/份数自动折算热量与三大营养素）。
     - **Tab 3：手动快记**：直接填写食物名称、热量与三大营养素克数。

3. **记运动（Workouts）**
   - 顶部模式切换：**「有氧 / 日常运动」** 与 **「力量训练日志」**。
   - **有氧模式**：选内置运动项目（跑步、快走、骑行、跳绳、游泳、球类等）+ 填时长，实时预览结合当前体重算出的消耗卡路里；也可一键切换“直接填手表卡路里”。
   - **力量训练模式**：
     - 若已配 AI Key，顶部提供**「AI 一句话拆解训练」输入框**（如*“练背50分钟，引体向上4组8次，高位下拉50kg 4组10次”*），点解析自动填充下方结构化动作表格并匹配推荐强度系数。
     - 结构化动作编辑器：从内置动作库选动作（或自定义名称），快速增删组数（默认自动复制上一组的重量与次数，撸铁记录极快），实时显示**本次总容量（kg）**与估算消耗热量（支持手动改写为手表卡路里）。

4. **AI 教练 & 设置（Coach & Settings）**
   - **上半区 / 子标签 1：AI 营养教练对话**：
     - 内置快捷提问气泡（*“帮我评估身体数据并定制每日营养目标”*、*“看我今天已吃的数据，晚饭吃什么好？”*、*“平台期怎么调整碳水？”*）。
     - 系统自动在 System Prompt 中注入用户当前档案及**今日实时摄入/消耗差值摘要**。当 AI 返回结构化目标建议时，消息气泡下方渲染**「一键应用为我的每日目标」**按钮。
   - **下半区 / 子标签 2：个人档案、AI 配置、云同步与备份**：
     - **个人档案与本地公式测算器**：修改身高/体重/年龄/活动量/目标，点“按科学公式重新计算推荐目标”无需 AI 即可立即生成目标值。
     - **AI 模型设置**：选预设厂商、填 API Key、提供“测试连接”按钮，以及“导出/导入小圈子 AI 配置码”（Base64 配置串，方便发给不懂技术的朋友一键粘贴）。
     - **数据管理与云同步**：本地 JSON 备份导出/导入；可选填写 Supabase URL & Anon Key 并使用邮箱登录，显示上次同步时间与“立即同步”按钮，附带一键复制的 Supabase 初始化建表（含 RLS 隐私隔离）SQL 说明。

---

## 7. 关键容错、同步机制与安全保障

### 7.1 图片前端压缩（防卡顿、省 Token、省存储）
- 用户拍照或选择原图后，统一在前端通过 HTML5 `<canvas>` 等比缩放到长边不超过 `1024px`，输出 `image/jpeg`（质量 `0.75`，体积约 `100~180 KB`）用于发送给多模态视觉模型；若保存本地缩略图预览，进一步生成 `256px` 微缩图（`< 20 KB`），且绝不上传至 Supabase。

### 7.2 AI 输出严格校验与兜底保护
- 所有结构化 AI 请求（识菜、拆解力量动作、生成营养目标）均通过精心约束的 JSON Prompt 搭配 `Zod` Schema 解析（自动剥离 Markdown 代码块包裹或前后多余文字）。
- 当网络超时、API Key 无效、模型不支持图片或额度耗尽时：
  1. 捕获异常并翻译为清晰的中文原因提示（如“当前选择的模型不支持图片识别，请切换视觉模型如 Qwen-VL / Gemini，或改用纯文字描述”）。
  2. **绝不清空用户已选的照片和已输入的文本**，并提供“切换手动填写”快捷按钮。

### 7.3 双向增量同步与防冲突规则
- **写入路径**：UI 操作 -> 写本地 Dexie（`updatedAt = Date.now()`, `syncStatus = 'pending'`）-> 若已登录 Supabase 且在线，防抖（1.5 秒）触发后台同步。
- **同步事务**：
  1. **Push**：查询本地所有 `syncStatus === 'pending'` 的记录（剥离本地专用字段后附带 `user_id`），批量 `upsert` 至 Supabase，成功后将本地标记为 `'synced'`。
  2. **Pull**：按 `updated_at > lastPulledAt` 从 Supabase 拉取远端增量记录；与本地同 `id` 记录比较 `updatedAt`，仅当远端更新时间更新（且本地非更新的未同步修改）时覆盖本地；若 `deletedAt !== null`，本地保留软删除记录使列表自动隐藏，防止已删数据复活。

### 7.4 GitHub 开源与安装包分发安全
- 代码仓库不包含任何硬编码密钥；所有密钥由用户在客户端本地配置。
- GitHub Actions 自动打包工作流（`.github/workflows/release-apk.yml`）：在推送 `v*` 标签或手动触发 `workflow_dispatch` 时，自动编译前端、同步 Capacitor Android 工程，并使用标准签名（支持仓库 Secrets 自定义签名，未配置 Secrets 时自动使用内置构建签名确保产出的 `.apk` 100% 可在安卓手机直接点击安装），自动发布到 GitHub Releases。

---

## 8. 质量验证与测试标准

1. **科学计算与解析层单元测试（Vitest）**：
   - 验证男女不同身高/体重/年龄/目标下的 BMR、TDEE 与三大营养素克数计算准确性。
   - 验证有氧与力量 METs 消耗公式、手表手动卡路里覆盖优先级、力量训练总容量汇总。
   - 验证每日剩余可吃热量与净热量差在含软删除记录时的汇总准确性。
   - 验证 AI 返回各种边缘文本（带 ` ```json ` 包裹、字段缺失、数值为字符串）时的提取与 Zod 校验容错逻辑。
   - 验证 LWW（最后写入胜出）与软删除合并算法的数据一致性。
2. **构建与多端工程验证**：
   - `npm test` 全部单元测试通过。
   - `npm run build` TypeScript 类型零错误、Vite 生产静态包与 PWA 清单正常生成。
   - Capacitor Android 工程初始化完整（`android/` 目录、相机与网络权限声明齐全）且 `.github/workflows/release-apk.yml` 流水线语法与签名步骤校验无误。

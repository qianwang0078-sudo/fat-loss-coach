# 减脂教练 2.0 (Fat Loss Coach v2.0)

> [!NOTE]
> **版本隔离说明**：2.0 版本已与 1.0 完全隔离（使用独立的 `localStorage` 键名 `fitsculpt_*_v2`、Windows 独立配置目录 `FitSculptV2` 与 Android 独立包名 `com.fitsculpt.jianzhi.v2`），可与 1.0 同机并存且互不覆盖；支持直接导入 1.0 导出的 JSON 数据备份文件。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Tech](https://img.shields.io/badge/Stack-HTML%20%2F%20CSS%20%2F%20Vanilla%20JS-007AFF.svg)](#项目结构)
[![Platform](https://img.shields.io/badge/Platform-Web%20%7C%20Windows%20%7C%20Android-success.svg)](#快速开始与下载)

专为 **「科学减脂、保留肌肉、塑造线条」** 打造的极简个人健康管理软件。采用苹果风格（Apple HIG）质感界面，支持亮/暗色主题切换与丝滑微动效，零服务端依赖、全部数据本地存储，开箱即用。

---

## 核心功能

1. **苹果风格极简 UI 与主题动效**
   - 清爽毛玻璃卡片、顺滑过渡与微交互动画，支持亮色 / 暗色模式一键切换，桌面端与移动端自适应布局。
2. **科学减脂营养计算器**
   - 支持 **Mifflin-St Jeor** 与 **Katch-McArdle** 瘦体重公式（填写体脂率自动启用）。
   - 自动计算 BMR 基础代谢、TDEE 总消耗、安全减脂热量缺口、**蛋白质（防掉肌核心）**、碳水、优质脂肪、建议饮水量及 Zone 2 燃脂心率区间。
   - 支持 **训练日 / 休息日** 营养配比一键切换，内置 28 种常见减脂食物库并支持自定义录入。
3. **每日体重与 7 日移动均线走势**
   - 记录每日晨起空腹体重、体脂率、腰围与备注。
   - 交互式折线图同时展示每日实测体重与 **7 日移动平均趋势线**，过滤水分波动，识别真减脂、掉肌风险与平台期。
4. **动态无氧 + 有氧训练计划**
   - 结合体重趋势、饮食达标情况、场地器械（健身房 / 哑铃 / 居家自重）与每周训练天数，动态匹配「保肌优先 / 标准减脂 / 破局燃脂」方案。
   - 提供先无氧后有氧的具体动作、组数、次数、休息时间、有氧时长及心率区间，支持一键填入训练打卡。
5. **AI 减脂教练（双模式）**
   - **内置全景诊断引擎（离线立即可用）**：结合近期体重速率、蛋白达成率与训练结构，生成明日 3 步行动清单。
   - **在线大模型私教对话**：内置 **DeepSeek**、**Google Gemini** 及 OpenAI 兼容接口配置面板，填入你自己的 API Key 即可基于真实数据实时对话（密钥仅保存在本地浏览器）。
6. **2D 十表情 Q 版互动看板娘**
   - 内置 10 种表情贴纸的悬浮 Q 版小助手，支持点击结合实时减脂数据互动反馈，支持按住拖拽自由停靠在屏幕左/右边缘或靠边隐藏。

---

## 快速开始与下载

### 方式一：直接使用网页版（零安装）
1. 下载或克隆本仓库：
   ```bash
   git clone https://github.com/qianwang0078-sudo/fat-loss-coach.git
   ```
2. 双击目录中的 **`index.html`** 或 **`启动减脂教练2.0.bat`**，即可在浏览器中直接运行（也可开启 GitHub Pages 在线访问）。

### 方式二：下载桌面版 / 安卓安装包
前往本仓库的 [**GitHub Releases**](../../releases) 页面下载预编译包：
- **Windows 桌面版**：`FatLossCoach-v2.0.0-win.exe`
- **Android 手机版**：`FatLossCoach-v2.0.0-android.apk`

---

## 项目结构

```text
fat-loss-coach/
├── index.html              # 主页面入口
├── 启动减脂教练2.0.bat        # Windows 快捷启动脚本
├── css/
│   └── style.css           # 苹果风样式表（含亮/暗主题与动效）
├── js/
│   ├── data.js             # localStorage 持久化、食物库与演示数据
│   ├── nutrition.js        # BMR/TDEE 与宏量营养素计算模块
│   ├── training.js         # 动态无氧 + 有氧训练方案生成
│   ├── charts.js           # 体重走势与 7 日移动均线图表
│   ├── ai-coach.js         # 本地全景诊断与 DeepSeek/Gemini 接口
│   ├── mascot.js           # 2D Q 版看板娘交互控制器
│   ├── snap-fx.js          # 主题特效与粒子动画模块
│   ├── ui-popups.js        # 弹窗与引导交互组件
│   └── app.js              # 主应用状态与事件控制器
├── assets/
│   └── mascots/            # 10 张 2D Q 版表情贴纸 PNG
├── LICENSE                 # MIT 开源协议
└── .gitignore
```

---

## 隐私说明与免责声明

- **数据隐私**：所有个人体重、饮食、训练记录以及 API Key 均仅保存在用户本地浏览器 `localStorage` 中，不经过任何第三方统计或遥测服务器；支持随时导出 / 恢复 JSON 备份。
- **健康免责**：本软件提供的热量估算、训练动作与 AI 建议仅供日常健康管理参考，不能替代专业医师或注册营养师的诊断与指导。
- **素材声明**：本项目源代码采用 [MIT License](./LICENSE) 开源；`assets/mascots/` 目录下的 Q 版角色贴纸仅作个人演示使用，如需用于商业分发请自行替换为拥有商用授权的视觉素材。

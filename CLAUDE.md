# CLAUDE.md

## 语言偏好

- 所有对话、回复、注释请使用**中文**。
- 代码命名和英文术语保持不变。

## 项目概述

这是一个基于 Three.js 的 FPS 浏览器游戏，采用模块化结构（7 个 JS 文件 + 1 个 CSS + 1 个 HTML）。

## 加载顺序

```
Three.js CDN → core.js → weapons.js → enemies.js → player.js → ui.js → main.js
```

## 文件说明

| 文件 | 内容 |
|------|------|
| `index.html` | DOM 结构 + CDN 脚本加载 |
| `styles.css` | 所有 UI 样式 |
| `core.js` | Three.js 初始化、场景、灯光、地图生成、碰撞体、建筑系统 |
| `weapons.js` | 武器配置/模型、射击/换弹、音频、手雷、准星 |
| `enemies.js` | 敌人/Boss AI、波次、掉落、弹痕、伤害飘字 |
| `player.js` | 玩家状态、输入处理、碰撞检测、翻越、移动 |
| `ui.js` | 小地图、商店菜单、HUD 更新、粒子动画 |
| `main.js` | 主循环 loop()、自适应窗口 |

## 关键系统

- **3D AABB 碰撞**：`colliders[]` 数组，由 `addCollider()` 填充
- **翻越系统**：按空格贴近 vaultable 半墙/桌子时触发
- **建筑生成**：`generateCityBlock()` 创建 400×400 地图上的 8 栋大型建筑

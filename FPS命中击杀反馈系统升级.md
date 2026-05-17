# FPS 命中/击杀反馈系统升级提示词（P0）

> **目标**：在现有射击系统基础上，新增多感官命中/击杀反馈层，解决"打中敌人但缺乏物理确认"的手感空洞问题。通过屏幕震动、准星变色标记、击杀图标，构建完整的"射击→命中→击杀"爽感闭环。
> **约束**：单文件 HTML + Three.js，纯 UI/相机层改动，不破坏现有武器/伤害/AI 逻辑。

---

## 一、问题诊断

现有射击反馈仅有：
- 伤害飘字（白色/金色数字）
- 敌人受击闪白（0.06s）
- headshot 慢镜（时间缩放）

**缺失的反馈维度**：
| 维度 | 现状 | 玩家感受 |
|------|------|----------|
| **触觉/物理** | 无屏幕震动 | "像打在棉花上" |
| **视觉即时确认** | 无准星反馈 | 不确定是否命中 |
| **击杀仪式感** | 仅飘字+慢镜 | 消灭感不够强烈 |

---

## 二、系统架构：三层反馈

```
命中身体 → 轻微震动 + 准星变红
命中头部 → 中度震动 + 准星变金 + 时间慢镜（已有）
击杀敌人 → 强烈震动 + 准星爆金X + 击杀图标 + 击杀音效
```

---

## 三、第一层：屏幕震动（Screen Shake）

### 3.1 震动参数表

| 触发条件 | recoilX 增量 | recoilY 增量 | 持续帧数 | 衰减系数 |
|----------|-------------|-------------|---------|---------|
| 命中身体 | 0.015 | 0 | 2 | 0.7 |
| 命中头部 | 0.04 | (rand-0.5)*0.02 | 5 | 0.82 |
| 击杀普通 | 0.05 | (rand-0.5)*0.03 | 6 | 0.8 |
| 击杀精英 | 0.06 | (rand-0.5)*0.04 | 8 | 0.75 |
| 击杀 Boss | 0.08 | (rand-0.5)*0.05 | 10 | 0.7 |

> **注意**：震动通过修改 `recoilX` / `recoilY` 实现，复用现有后坐力衰减系统（`recoilX *= 0.82` 每帧），不新增独立变量。

### 3.2 代码注入点

在 `shoot()` 函数的命中判定分支内，命中后立即注入震动：

```js
// 命中身体（非 headshot）
if (enemy.hp > 0) {
    recoilX += 0.015;
    triggerHitMarker('body'); // 见第二层
}

// 命中头部
if (isHeadshot) {
    recoilX += 0.04;
    recoilY += (Math.random() - 0.5) * 0.02;
    triggerHitMarker('head');
}

// 击杀（在 enemy.hp <= 0 判定内）
if (enemy.hp <= 0 && enemy.alive) {
    enemy.alive = false;
    // ... 现有击杀逻辑 ...

    // 新增震动
    recoilX += 0.05;
    recoilY += (Math.random() - 0.5) * 0.03;

    triggerHitMarker('kill');
    showKillIcon(enemy.type); // 见第三层
}
```

> **关键**：震动在 `shoot()` 内**立即触发**，而非下一帧，确保玩家扣扳机的瞬间感受到反馈。

---

## 四、第二层：准星命中标记（Hit Marker）

### 4.1 设计规格

**触发时机**：命中判定成功后**立即**执行，与屏幕震动同步。

**视觉表现**：

| 类型 | 准星变化 | 持续时间 | 恢复方式 |
|------|---------|---------|---------|
| **命中身体** | 4 根线 + 中心点变为红色 `#ff3333` | 80ms | 线性恢复白色 |
| **命中头部** | 4 根线 + 中心点变为金色 `#ffcc00`，线长增加 20% | 120ms | 弹性恢复 |
| **击杀** | 准星中心爆出金色 X 标记（4 条斜线），原十字线隐藏 | 150ms | 淡出 |

### 4.2 实现方式

复用现有准星 DOM 结构，通过 CSS 类切换实现：

```css
/* 基础准星线 */
.ch-line {
  background: var(--ch-color);
  transition: background-color 0.05s, transform 0.05s;
}

/* 命中身体：变红 */
.ch-line.hit-body {
  background: #ff3333 !important;
  box-shadow: 0 0 8px #ff3333;
}

/* 命中头部：变金 + 放大 */
.ch-line.hit-head {
  background: #ffcc00 !important;
  box-shadow: 0 0 12px #ffcc00;
  transform: scale(1.3);
}

/* 击杀 X 标记 */
.kill-x {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 24px;
  transform: translate(-50%, -50%);
  opacity: 0;
  pointer-events: none;
}

.kill-x::before,
.kill-x::after {
  content: '';
  position: absolute;
  width: 24px;
  height: 3px;
  background: #ffcc00;
  box-shadow: 0 0 10px #ffcc00;
  left: 0;
  top: 10px;
}

.kill-x::before { transform: rotate(45deg); }
.kill-x::after  { transform: rotate(-45deg); }

.kill-x.active {
  opacity: 1;
  animation: killXPop 0.15s ease-out;
}

@keyframes killXPop {
  0%   { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
  50%  { transform: translate(-50%, -50%) scale(1.2); opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1.0); opacity: 1; }
}
```

### 4.3 JavaScript 控制逻辑

```js
let hitMarkerTimer = 0;
let hitMarkerType = 'none'; // 'none' | 'body' | 'head' | 'kill'

function triggerHitMarker(type) {
  hitMarkerType = type;

  const lines = document.querySelectorAll('.ch-line');
  const center = document.querySelector('.ch-center');
  const killX = document.getElementById('killX'); // 需新增 DOM

  // 清除旧状态
  lines.forEach(l => {
    l.classList.remove('hit-body', 'hit-head');
  });
  if (killX) killX.classList.remove('active');

  if (type === 'body') {
    lines.forEach(l => l.classList.add('hit-body'));
    if (center) center.style.background = '#ff3333';
    hitMarkerTimer = 0.08;
  } 
  else if (type === 'head') {
    lines.forEach(l => l.classList.add('hit-head'));
    if (center) center.style.background = '#ffcc00';
    hitMarkerTimer = 0.12;
  } 
  else if (type === 'kill') {
    // 击杀时隐藏原准星，显示 X
    lines.forEach(l => l.style.opacity = '0');
    if (center) center.style.opacity = '0';
    if (killX) killX.classList.add('active');
    hitMarkerTimer = 0.15;
  }
}

function updateHitMarker(dt) {
  if (hitMarkerTimer <= 0) return;

  hitMarkerTimer -= dt;

  if (hitMarkerTimer <= 0) {
    // 恢复默认状态
    const lines = document.querySelectorAll('.ch-line');
    const center = document.querySelector('.ch-center');
    const killX = document.getElementById('killX');

    lines.forEach(l => {
      l.classList.remove('hit-body', 'hit-head');
      l.style.opacity = '1';
    });

    if (center) {
      center.style.background = crosshairConfig.color; // 恢复自定义颜色
      center.style.opacity = crosshairConfig.opacity;
    }

    if (killX) {
      killX.classList.remove('active');
      killX.style.opacity = '0';
    }

    hitMarkerType = 'none';
  }
}
```

### 4.4 DOM 新增元素

在现有 `#crosshair` 内部新增 `killX`：

```html
<div id="crosshair">
  <div class="ch-line ch-top"></div>
  <div class="ch-line ch-bottom"></div>
  <div class="ch-line ch-left"></div>
  <div class="ch-line ch-right"></div>
  <div class="ch-center"></div>
  <div id="killX" class="kill-x"></div> <!-- 新增 -->
</div>
```

---

## 五、第三层：击杀确认图标（Kill Feed）

### 5.1 设计规格

**位置**：屏幕右上角，HUD 区域外，不遮挡准星和敌人。

**视觉**：
- 小型骷髅图标（Canvas 绘制或 emoji `💀`）
- 右侧显示敌人类型标签（"NORMAL" / "ELITE" / "BOSS"）
- 背景：半透明黑底 + 左侧金色竖条

**动画**：
- 入场：从右侧滑入（`translateX(100px) → 0`），0.2s
- 停留：1.5s
- 离场：向上淡出（`translateY(-20px)` + `opacity: 0`），0.3s

**连杀叠加**：
- 1 秒内连续击杀，图标不新增，而是在现有图标上叠加数字 `x2` → `x3`
- 数字放大跳动动画

### 5.2 DOM 结构

```html
<!-- 右上角击杀确认区 -->
<div id="killFeed" style="
  position: absolute;
  right: 20px;
  top: 80px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
  z-index: 50;
"></div>
```

### 5.3 JavaScript 逻辑

```js
const killFeed = document.getElementById('killFeed');
let killFeedItems = [];
let lastKillTime = 0;
let killCombo = 0;

function showKillIcon(enemyType) {
  const now = performance.now();

  // 连杀判定：1 秒内
  if (now - lastKillTime < 1000) {
    killCombo++;
    // 更新最后一个 item 的连杀数
    const lastItem = killFeedItems[killFeedItems.length - 1];
    if (lastItem) {
      lastItem.combo = killCombo;
      const comboEl = lastItem.el.querySelector('.kf-combo');
      if (comboEl) {
        comboEl.textContent = `x${killCombo}`;
        comboEl.style.animation = 'none';
        comboEl.offsetHeight; // 强制重排
        comboEl.style.animation = 'comboPop 0.2s ease-out';
      }
      // 重置停留计时
      lastItem.life = 1.5;
      return;
    }
  } else {
    killCombo = 1;
  }

  lastKillTime = now;

  // 创建新 item
  const el = document.createElement('div');
  el.style.cssText = `
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: rgba(0,0,0,0.6);
    border-left: 3px solid #ffcc00;
    border-radius: 0 4px 4px 0;
    font-size: 14px;
    color: white;
    transform: translateX(100px);
    opacity: 0;
    transition: all 0.2s ease-out;
  `;

  const typeLabel = enemyType === 'elite' ? 'ELITE' : enemyType === 'boss' ? 'BOSS' : 'KILL';
  const typeColor = enemyType === 'elite' ? '#ffaa00' : enemyType === 'boss' ? '#aa00ff' : '#ffcc00';

  el.innerHTML = `
    <span style="font-size: 18px;">💀</span>
    <span style="color: ${typeColor}; font-weight: bold;">${typeLabel}</span>
    <span class="kf-combo" style="color: #ffcc00; font-weight: bold; margin-left: 4px;"></span>
  `;

  killFeed.appendChild(el);

  // 入场动画
  requestAnimationFrame(() => {
    el.style.transform = 'translateX(0)';
    el.style.opacity = '1';
  });

  const item = { el, life: 1.5, combo: 1 };
  killFeedItems.push(item);
}

function updateKillFeed(dt) {
  for (let i = killFeedItems.length - 1; i >= 0; i--) {
    const item = killFeedItems[i];
    item.life -= dt;

    if (item.life <= 0) {
      // 离场动画
      item.el.style.transform = 'translateY(-20px)';
      item.el.style.opacity = '0';

      setTimeout(() => {
        if (item.el.parentNode) {
          item.el.parentNode.removeChild(item.el);
        }
      }, 300);

      killFeedItems.splice(i, 1);
    }
  }
}
```

### 5.4 CSS 动画补充

```css
@keyframes comboPop {
  0%   { transform: scale(1); }
  50%  { transform: scale(1.5); }
  100% { transform: scale(1); }
}
```

---

## 六、击杀音效增强（可选）

在现有击杀音效基础上，叠加一层"确认感"音效：

```js
function playKillConfirmSound(enemyType) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  // 两层音高：底层 + 顶层和声
  osc.type = 'square';
  osc.frequency.setValueAtTime(440, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.08);

  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.15);

  // Boss/精英额外低音层
  if (enemyType === 'elite' || enemyType === 'boss') {
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.type = 'sine';
    osc2.frequency.value = 220;
    gain2.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
    osc2.connect(gain2);
    gain2.connect(audioCtx.destination);
    osc2.start();
    osc2.stop(audioCtx.currentTime + 0.3);
  }
}
```

---

## 七、主循环集成

在 `loop()` 函数中，于现有 `updateUI(dt)` 之后新增：

```js
if (!paused && !gameOver) {
    // ... 现有更新 ...
    updateHitMarker(dt);
    updateKillFeed(dt);
}
```

---

## 八、代码约束

1. **单文件**：所有新增代码嵌入现有 HTML。
2. **零新增几何体**：所有反馈均为 DOM/CSS/相机层，不新增 Three.js Mesh。
3. **不破坏现有系统**：
   - `shoot()` 内仅在命中判定后插入震动和标记触发，不改动射线检测、伤害计算。
   - `recoilX/recoilY` 复用现有后坐力衰减系统，不新增独立变量。
   - 准星颜色恢复时读取 `crosshairConfig.color`，兼容自定义颜色系统。
4. **性能**：DOM 操作仅发生在命中瞬间，非每帧执行。

---

## 九、交付格式

直接输出完整可运行的**单文件 HTML**，包含：
- 所有现有功能。
- 全新命中/击杀反馈系统（屏幕震动 + 准星标记 + 击杀图标 + 音效）。

保持代码风格一致。

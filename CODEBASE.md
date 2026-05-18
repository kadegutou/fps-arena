# FPS Arena - 代码总览

> 基于 Three.js 的浏览器端第一人称射击游戏（FPS）完整代码说明。

---

## 一、项目概述

这是一个在浏览器中运行的程序化 FPS 竞技场游戏。玩家在一个随机生成的室内地图中对抗多波敌人，最终挑战 Boss。游戏使用 **Three.js** 进行 3D 渲染，所有音效通过 **Web Audio API** 程序化生成，没有外部资源依赖。

### 核心特性

- **程序化地图生成**：每次游戏随机生成 8~12 个房间（仓库/走廊/办公室/路口），通过 MST + 冗余走廊连接
- **4 种武器**：手枪、步枪、霰弹枪、手雷，每种都有独立的 3D 模型和射击手感
- **进阶移动**：WASD 移动、空格跳跃、Shift 冲刺、Ctrl 滑铲、自动翻越（Vault）
- **ADS 瞄准**：右键开镜，FOV 缩放 + 武器模型 LOD
- **波次系统**：5 波敌人（3/5/7/10/12 个），第 5 波后召唤 Boss
- **升级商店**：波次间隙按 `B` 开启，消耗分数升级火力/弹匣/移速/换弹
- **环境特效**：飘尘粒子、排气蒸汽、荧光灯呼吸、弹痕贴花、墙面污渍
- **完整反馈系统**：命中标记、击杀 X、伤害飘字、连杀播报、爆头慢动作

---

## 二、技术栈

| 技术 | 用途 |
|------|------|
| Three.js (r160) | 3D 渲染、场景图、几何体、材质、光照 |
| Web Audio API | 程序化音效（射击、爆炸、受击、拾取等） |
| Pointer Lock API | 鼠标视角控制 |
| localStorage | 准星配置、最高分持久化 |
| CSS3 | HUD、菜单、动画、小地图 |

---

## 三、文件结构

```
GAME/
├── index.html      # 页面骨架，所有 UI DOM 结构
├── styles.css      # 全局样式、准星、菜单、HUD
├── core.js         # 场景初始化、地图生成、碰撞体、环境特效
├── player.js       # 玩家控制、输入、移动/跳跃/滑铲/翻越、升级
├── weapons.js      # 武器数据、武器模型、射击逻辑、手雷系统
├── enemies.js      # 敌人/Boss AI、波次系统、掉落物、胜利/失败
├── ui.js           # 小地图、商店、UI 更新、伤害数字、击杀播报
└── main.js         # 主循环（requestAnimationFrame）
```

**加载顺序**（`index.html` 底部）：
```html
<script src="three.min.js"></script>
<script src="core.js"></script>
<script src="weapons.js"></script>
<script src="enemies.js"></script>
<script src="player.js"></script>
<script src="ui.js"></script>
<script src="main.js"></script>
```

---

## 四、全局状态总览

所有文件共享同一全局作用域（非模块化），关键全局变量如下：

### 4.1 场景与渲染

| 变量 | 来源 | 说明 |
|------|------|------|
| `scene` | `core.js` | Three.js Scene，含雾效、天空球 |
| `camera` | `core.js` | PerspectiveCamera(75, aspect, 0.1, 300) |
| `renderer` | `core.js` | WebGLRenderer，启用阴影、ACES 色调映射 |
| `raycaster` | `core.js` | THREE.Raycaster，用于射击和 AI 视线检测 |

### 4.2 游戏状态

| 变量 | 来源 | 说明 |
|------|------|------|
| `paused` | `core.js` | 是否暂停（PointerLock 失去焦点时触发） |
| `gameOver` | `core.js` | 游戏是否结束 |
| `started` | `core.js` | 游戏是否已开始 |
| `timeScale` | `core.js` | 时间缩放（爆头慢动作时降为 0.2） |
| `globalTime` | `core.js` | 全局累计时间，用于环境动画 |

### 4.3 核心数组

| 变量 | 来源 | 说明 |
|------|------|------|
| `walls[]` | `core.js` | 所有可射击的墙/障碍物 Mesh，用于 raycast |
| `colliders[]` | `core.js` | AABB 碰撞体数组，用于玩家/敌人移动碰撞 |
| `rooms[]` | `core.js` | 房间信息数组（含位置、尺寸、类型） |
| `enemies[]` | `enemies.js` | 活跃敌人对象数组 |
| `pickups[]` | `enemies.js` | 地面掉落物数组 |
| `barrels[]` | `core.js` | 可爆炸油桶数组 |
| `bulletMarks[]` | `enemies.js` | 弹痕/污渍/贴花数组 |
| `explosionFragments[]` | `core.js` | 爆炸碎片对象池（40 个） |
| `dustSystems[]` | `core.js` | 飘尘粒子系统数组 |
| `steamSystems[]` | `core.js` | 排气蒸汽系统数组 |

---

## 五、各模块详解

### 5.1 core.js —— 场景与地图

#### 5.1.1 场景初始化

- 创建 `THREE.Scene`，设置线性雾 `Fog(0x9aa0aa, 50, 180)`
- 程序化天空球：使用 `ShaderMaterial` 渲染渐变天空（顶部蓝灰 → 地平线暖黄 → 底部米灰）
- 相机：FOV 75，之后通过 ADS 插值到 45
- 渲染器：启用 `PCFSoftShadowMap`、`ACESFilmicToneMapping`
- 灯光：半球光 `HemisphereLight` + 平行光 `DirectionalLight`（投射阴影）

#### 5.1.2 碰撞体系统

```javascript
function addCollider(mesh, type, heightOverride)
```

从 `BoxGeometry` 参数提取宽高深，生成 AABB 碰撞体：

```javascript
{
  minX, maxX, minY, maxY, minZ, maxZ,
  vaultable: type === 'halfwall' || type === 'desk',
  vaultHeight: topY
}
```

- `vaultable`：标记该碰撞体是否可被玩家翻越
- 玩家碰撞使用圆柱近似：半径 0.5，高度 `player.height`（默认 1.8，滑铲时 0.9）

#### 5.1.3 地图生成算法

**步骤 1：生成房间池**

生成 `8~12` 个房间，类型分布：
- `storage` (40%)：大房间，12~18 x 12~18
- `corridor` (30%)：狭长走廊，4~6 x 20~40
- `office` (20%)：中等房间，10~14 x 10~14
- `junction` (10%)：十字路口，10 x 10

每个房间尝试 20 次随机放置，避免 AABB 重叠（含 4 单位间距）。

**步骤 2：MST 连接**

使用类 Kruskal 算法：从已连接集合出发，每次找距离最近的未连接房间，用 Manhattan 距离衡量。通过 `connectRooms()` 建立走廊。

**步骤 3：冗余连接**

额外生成 `2~4` 条随机走廊，提升地图连通率，降低死胡同概率。

**步骤 4：创建房间与装饰**

| 房间类型 | 特征 |
|----------|------|
| `storage` | 3 面墙带缺口（宽 5），1 面完整墙；天花板；日落漏光条；2~4 个箱子 |
| `corridor` | 仅两侧平行墙（开放式）；荧光灯管每 10 单位；两端红色应急灯 |
| `office` | 2 面墙带缺口（宽 5），2 面完整墙；天花板；2~3 个隔间半墙 + 办公桌 |
| `junction` | 无围墙，4 根角柱；中央油桶 |

**步骤 5：走廊连接**

`connectRooms(a, b)` 随机选择 X 优先或 Z 优先的 L 形路径：
- 走廊宽度 5，两侧各建平行墙 + 路缘石
- 转角处建一根装饰柱

**步骤 6：动态覆盖物**

在房间生成后，额外添加：
- `storage` / `junction`：升降平台 + 斜坡
- `corridor`：半墙掩体
- `office`：低平台掩体
- 全局：箱子堆（地图四角）

#### 5.1.4 环境特效

**飘尘粒子**

每个 corridor 房间独立一个 `THREE.Points` 系统（150 粒子）：
- 粒子在房间内缓慢漂移，带正弦波动
- 碰到边界反弹

**排气蒸汽**

随机选取 3 个 storage 房间，每个房间一个蒸汽源：
- 间歇发射 20 个粒子
- 粒子上升时做正弦摆动，生命周期 2~3 秒

**环境贴花**

`createEnvDecal(type, x, z, rotation)` 程序化生成 Canvas 纹理：
- `oil`：黑色椭圆油污
- `crack`：地面裂缝线条
- `plate`：金属盖板

`generateMap()` 还会在 storage/office 墙面上生成墙污渍（水渍/污垢）：
- 使用 `PlaneGeometry` 贴到墙面
- `polygonOffset` 避免 z-fighting

#### 5.1.5 边界与对象池

- 地图边界：四面不可见墙（限制在 ±80 范围内）
- 爆炸碎片对象池：40 个 `BoxGeometry` 预先创建，使用时激活
- 枪口火焰：`PointLight(0xffaa33)` 附着在相机上

---

### 5.2 player.js —— 玩家控制

#### 5.2.1 玩家属性

```javascript
const player = {
  height: 1.8,           // 当前眼高
  targetHeight: 1.8,     // 目标眼高（滑铲时 0.9）
  hp: 100,
  speed: 11,             // 当前移速
  baseSpeed: 11,         // 基础移速（受升级影响）
  sprintSpeed: 18,
  slideSpeed: 25,
  yaw: 0, pitch: 0,      // 视角弧度
  ads: false,            // 是否瞄准
  sprinting: false,
  sliding: false,
  slideTimer: 0,         // 滑铲剩余时间
  slideStunTimer: 0,     // 滑铲硬直
  stamina: 3,            // 耐力（冲刺消耗）
  vel: new THREE.Vector3(),
  canJump: true,
  vaulting: false,       // 是否正在翻越
  upgrades: {damage:0, mag:0, speed:0, reload:0}
};
```

#### 5.2.2 输入映射

| 按键 | 功能 |
|------|------|
| `W/A/S/D` | 移动 |
| `鼠标移动` | 视角（PointerLock） |
| `鼠标左键` | 射击/手雷蓄力 |
| `鼠标右键` | 切换 ADS |
| `Shift` | 冲刺（消耗耐力） |
| `Ctrl` | 滑铲（冲刺中按下） |
| `空格` | 跳跃 / 翻越 |
| `1/2/3/4` | 切换武器 |
| `R` | 换弹 |
| `B` | 打开商店 |
| `Esc` | 关闭商店 / 暂停 |

#### 5.2.3 移动与碰撞

每帧执行流程（`updatePlayer(dt)`）：

1. **翻越更新**：若 `vaulting`，沿贝塞尔曲线插值翻越动画
2. **移动向量计算**：基于 `camera.getWorldDirection()` 计算前进/右方向
3. **冲刺状态**：移动时消耗耐力，停止/无移动时恢复
4. **脚步声**：移动且着地时，每 0.35 秒播放程序化脚步噪声
5. **位置预测**：`next = current + move * speed * dt`
6. **碰撞检测**：`collide(next)` 使用 AABB 与 `colliders[]` 逐一检测
7. **墙滑**：若 `next` 碰撞，分别尝试仅 X 移动和仅 Z 移动
8. **角落挤出**：若 X/Z 均失败，向四个方向轻微试探 `±0.03`，避免死锁
9. **滑铲**：沿固定方向高速滑行 0.35 秒，期间无敌；结束后 0.3 秒硬直

#### 5.2.4 重力与平台

```javascript
player.vel.y -= 22 * dt;   // 重力加速度
camera.position.y += player.vel.y * dt;
```

着陆检测：
- **着陆器表面**：若脚底与碰撞体顶部距离 `< 0.05`，则吸附到表面，重置跳跃
- **平台着陆**：若上一帧在碰撞体上方、本帧穿过其顶面且垂直速度向下，则吸附到平台顶面
- **地面**：若 `y <= player.height`，吸附到地面

着陆时播放程序化落地音效，并给镜头一个微小后坐力。

#### 5.2.5 翻越（Vault）

触发条件：
- 站在地面（`camera.y <= player.height + 0.1`）
- 前方 1.2 单位处有可翻越碰撞体（`halfwall` / `desk`）
- 障碍物高度在 0.7~1.5 之间

动画：0.4 秒内从起点插值到目标点（前方 2.0 单位，高度 = 障碍物顶 + 玩家身高），叠加正弦弧线。

#### 5.2.6 升级系统

| 升级 | 效果 | 最高等级 | 花费 |
|------|------|----------|------|
| 火力升级 | 伤害 +10% | 5 | 200 |
| 扩容弹匣 | 弹匣 +5 | 5 | 150 |
| 轻装上阵 | 移速 +8% | 3 | 150 |
| 快速换弹 | 换弹时间 -15% | 3 | 150 |

---

### 5.3 weapons.js —— 武器系统

#### 5.3.1 武器数据

| 武器 | 弹匣 | 伤害 | 散布 | 后坐力 | 射速 | 自动 |
|------|------|------|------|--------|------|------|
| Pistol | 15 | 34 | 0.003 | 0.03 | 0.35s | ❌ |
| Rifle | 30 | 24 | 0.008 | 0.06 | 0.09s | ✅ |
| Shotgun | 8 | 18 | 0.06 | 0.12 | 0.7s | ❌ |
| Grenade | 1 | 100 | 0 | 0.01 | — | ❌ |

#### 5.3.2 武器模型（程序化）

4 把武器全部使用 Three.js 基础几何体拼接，挂在 `camera` 下的 `weaponGroup` 中：

- **Pistol**：下枪身（聚合物）+ 滑套（金属）+ 枪管 + 握把 + 扳机护圈 + 准星/照门
- **Rifle**：上/下机匣 + 握把 + 弹匣 + 枪管 + 护木 + 枪口装置 + 枪托 + 瞄准镜
- **Shotgun**：机匣 + 双管 + 木质泵动护木 + 木质枪托 + 照门
- **Grenade**：弹体 + 顶部螺纹 + 拉环 + 安全握片 + 破片槽

#### 5.3.3 武器切换动画

使用 `setInterval` 分两段插值：
1. 旧武器以 0.08/帧 的速度下沉，直到下移 1.0 单位后隐藏
2. 新武器从 `y=-1.3` 以 0.25 系数向目标位置 `-0.35` 逼近

#### 5.3.4 ADS（瞄准）系统

右键切换 `player.ads`：
- FOV 从 75 插值到 45
- 武器模型从 `(0.45, -0.35, -0.90)` 移动到 `(0.12, -0.05, -0.35)`，缩放从 1.15 到 0.55
- `updateWeaponADSVisibility()` 遍历武器部件，根据 `name` 和 `userData.adsRole` 决定显示/隐藏：
  - `hide_in_ads`：握把、弹匣、枪托等非必要部件
  - `keep_in_ads`：枪管、准星、照门等瞄准相关部件
  - `slide`/`mag`/`pump`：特殊部件有独立 adsRole

#### 5.3.5 射击逻辑

`shoot()` 流程：

1. 状态检查（暂停/结束/换弹/冲刺/滑铲/硬直）
2. 扣除弹药，更新 HUD
3. 播放程序化射击音效（不同武器使用不同波形：square/sawtooth/triangle）
4. 施加后坐力（`recoilX` + `recoilY`）
5. 枪口闪光（`PointLight` 瞬间高亮）
6. 武器后坐动画（Z 轴瞬移 + 滑套/弹匣/泵动部件动画）

**Raycast 命中判定**（每发弹丸独立 raycast）：

```javascript
raycaster.setFromCamera(mouseOffset, camera);
```

命中优先级：
1. **油桶**：若距离最近，扣减油桶 HP，HP 归零时爆炸
2. **Boss**：单独 raycast，伤害受武器类型影响（霰弹枪对 Boss 1.2x）
3. **敌人**：检测 `hit.object.name === 'head'` 判定爆头；精英怪有 30% 概率戴头盔（首次爆头只破盔）；爆头 2.5x 伤害 + 慢动作
4. **墙面**：生成弹痕贴花（`bulletMark`）

#### 5.3.6 手雷系统

手雷使用独立的蓄力机制：
- **蓄力**：按住左键，蓄力条从 0% 到 100%，1.5 秒充满，充满变红并播放提示音
- **投掷**：松开左键，根据蓄力时长计算初速度（10~24 m/s），22° 仰角水平抛出
- **物理**：抛物线飞行 + 重力（-22 m/s²），最多弹地 2 次，第 2 次后进入 2 秒倒计时
- **爆炸**：伤害半径 8，对敌人/玩家/Boss/油桶均造成伤害，留下焦痕和爆炸光球
- **上限**：场上最多 3 颗活跃手雷，超出时最早的手雷立即爆炸

#### 5.3.7 命中/击杀反馈

- **命中标记（Hit Marker）**：准星线条变色（身体=红，爆头=金），持续 0.08~0.15 秒
- **击杀 X**：准星中央显示金色 X 标记，带缩放动画
- **击杀播报（Kill Feed）**：右上角滑入击杀卡片，1 秒内连续击杀显示连击数
- **爆头慢动作**：`timeScale = 0.2`，白边闪光，播放高音音效
- **伤害飘字**：世界坐标转屏幕坐标，向上飘动并淡出
- **音效**：击杀确认音（精英/Boss 额外加低频轰鸣）

---

### 5.4 enemies.js —— 敌人与 AI

#### 5.4.1 敌人生成

```javascript
function enemySpawn(x, z, hpMul, speedMul, type='normal')
```

敌人结构（`THREE.Group`）：
- `body`：红色主体（精英为橙色），`castShadow`
- `headVisual`：粉色头部（精英头盔为灰色）
- `headCollision`：不可见碰撞盒，`name='head'`，用于爆头判定
- `glow`：红色点光源
- `spawnLight`：出生时的蓝色光，0.3 秒内淡出

出生动画：1 秒内从 `y=-2` 上升到 `y=1.25`，同时缩放从 0 到 1。

#### 5.4.2 波次配置

```javascript
const waves = [3, 5, 7, 10, 12];
```

| 波次 | 敌人数量 | 精英数量 |
|------|----------|----------|
| 1 | 3 | 0 |
| 2 | 5 | 1 |
| 3 | 7 | 1 |
| 4 | 10 | 2 |
| 5 | 12 | 2 |

每波敌人的 HP 和速度随波次递增：`hpMul = 1 + wave * 0.2`（精英 x2.5），`speedMul = 1 + wave * 0.12`（精英 x0.8）。

#### 5.4.3 敌人 AI

每帧 `updateEnemies(dt)` 更新所有敌人：

**状态机**：
- `patrol`：随机方向漫游
- `chase`：向玩家直线移动，距离 < 20 时射击

**视线检测**：
```javascript
function canSeePlayer(enemy)
```
从敌人位置向玩家位置发射 raycast，若射线先击中墙壁则不可见。

**绕墙**：
若CHASE时前进方向被墙阻挡，向侧面偏移尝试绕行。

**射击**：
敌人使用红色激光射线可视化弹道，`damage(5)` 或 `damage(10)`（精英）。

#### 5.4.4 Boss

第 5 波清空普通敌人后召唤。Boss 属性：
- HP: 500，体型 4x5x4
- 双模式切换（每 8 秒）：
  - **Range**：以 4 m/s 靠近玩家，距离 > 15 时发射 2 连射，每发 8 伤害
  - **Charge**：以 12 m/s 冲锋 1 秒，贴近时造成 15 伤害并击退玩家

Boss 受击时全身变白 0.2 秒作为反馈。

#### 5.4.5 掉落物系统

敌人死亡时：
- 普通敌人：30% 概率掉落（60% 弹药 / 30% 手雷 / 10% 生命）
- 精英敌人：必定掉落生命 + 弹药
- Boss：掉落大量生命和弹药

掉落物旋转漂浮，20 秒后消失。拾取范围 2 单位。

#### 5.4.6 油桶

- HP: 3，受击变黄色闪烁
- 爆炸：半径 8，对敌人造成 80 伤害，对玩家 30 伤害
- 爆炸后生成焦痕贴花和 10 个碎片

#### 5.4.7 胜利/失败

- **win()**：显示 "YOU WIN"，统计分数/连击/击杀/时间/最高分
- **lose()**：显示 "YOU DIED"，统计同上
- 新纪录写入 `localStorage.setItem('fps_best', score)`

---

### 5.5 ui.js —— 界面与 HUD

#### 5.5.1 小地图

- 圆形 200x200，右下角
- 使用 CSS `div` 绘制房间轮廓线（`minimapWall`）
- 玩家箭头：蓝色三角，实时旋转
- 敌人圆点：普通（红，6px）/ 精英（橙，8px）/ Boss（紫，12px），距离 > 80 不显示

#### 5.5.2 商店

波次间隙按 `B` 打开：
- 显示当前分数
- 4 种升级按钮，带等级/花费/描述
- 已 max 或分数不足时置灰
- 购买后立即应用并重新渲染

#### 5.5.3 准星系统

| 武器 | 准星样式 |
|------|----------|
| Pistol/Rifle/Grenade | 十字线（4 条 + 中心点） |
| Shotgun | 空心圆 |

准星扩散受以下因素影响：
- 基础扩散（武器固有）
- 移动惩罚（步行 +6，冲刺 +12，滑铲/空中 +30）
- 开火惩罚（每次射击累加，0.3 秒内衰减）
- ADS 倍率 x0.25

准星支持自定义：颜色预设、颜色选择器、透明度滑块、黑边描边开关。配置保存到 `localStorage`。

#### 5.5.4 其他 UI

- **伤害数字**：20 个对象池，屏幕坐标向上飘动
- **低血量反馈**：HP ≤ 30 时四边血红渐变 + 心跳音效（1.2 秒间隔）+ 轻微呼吸抖动
- **连击系统**：3 秒内连续击杀累加，倍率 `1 + combo * 0.2`
- **时间显示**：`MM:SS` 格式
- **耐力条**：左下角绿色横条，耗尽变红

---

### 5.6 main.js —— 主循环

```javascript
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min((now - prev) / 1000, 0.1);  // 上限 0.1s 防跳帧
  const gameDt = dt * timeScale;
  
  // 1. 相机与后坐力
  camera.rotation.y = player.yaw + recoilY;
  camera.rotation.x = player.pitch - recoilX;
  recoilX *= 0.82; recoilY *= 0.82;
  
  // 2. ADS FOV 插值
  camera.fov = lerp(75, 45, adsLerp);
  
  // 3. 自动射击（步枪）
  if(mouseDown && w.auto && fireCooldown <= 0) shoot();
  
  // 4. 更新所有子系统
  updatePlayer(gameDt);
  updateWeapon(gameDt);
  updatePickups(gameDt);
  updateBarrelsAndFragments(gameDt);
  updateBulletMarks(gameDt);
  updateDamageNumbers(gameDt);
  updateLowHpFeedback(gameDt);
  updateUI(gameDt);
  updateHitMarker(gameDt);
  updateKillFeed(gameDt);
  updateEnemies(gameDt);
  updateBoss(gameDt);
  updateGrenades(gameDt);
  updateBreathingLights(globalTime);
  updateDust(gameDt, globalTime);
  updateSteam(gameDt);
  
  // 5. 渲染
  renderer.render(scene, camera);
}
```

---

## 六、关键设计模式

### 6.1 对象池（Object Pooling）

| 对象池 | 数量 | 用途 |
|--------|------|------|
| `explosionFragments` | 40 | 爆炸碎片复用 |
| `damageNumberPool` | 20 | 伤害数字 DOM 复用 |
| `minimapEnemyDots` | 30 | 小地图敌人圆点复用 |
| `grenadeTrailPool` | 20 | 手雷尾迹粒子复用 |
| `grenadeLightBalls` | 5 | 爆炸光球复用 |

### 6.2 临时向量复用

大量使用 `THREE.Vector3` 临时变量避免 GC：
- `tempForward`, `tempRight`, `tempMove`, `tempNext`, `tempV`, `tempExplosionPos`
- `tempScreen`（伤害数字投影）
- `tempLinePoints[2]`（敌人激光）
- `_gnTempDir`, `_gnTempPos`（手雷系统）

### 6.3 全局状态通信

所有 JS 文件共享同一全局作用域，通过全局变量直接通信。没有使用 ES Module、AMD 或任何模块化方案。

---

## 七、已修复的 Bug 记录

| Bug | 根因 | 修复 |
|-----|------|------|
| 建筑封闭导致玩家/敌人被困 | `office` 四面完整墙，`storage` 仅 2 个缺口 | `office` 加 2 个缺口，`storage` 增至 3 个缺口，冗余连接 2~4 条 |
| 墙面黑斑随视角移动 | 贴花材质 `depthTest: false` | 改为 `depthTest: true` + `polygonOffset` |
| 玩家卡在墙角 | 墙滑失败时无退路 | X/Z 分离滑动 + 四方向微量挤出 `±0.03` |
| 射击无故中断 | `shoot()` 内 `if(!enemy) return` 中断整个函数 | 改为 `continue`（仅跳过当前弹丸） |
| Boss 战不打也通关 | 第 5 波清空后进入"下一波"倒计时，调用 `nextWave()` 直接 `win()` | Boss 存活时阻止进入倒计时 |

---

## 八、潜在扩展点

1. **模块化重构**：当前全局变量过多，可迁移到 ES Module + 状态管理
2. **纹理加载**：当前全部程序化生成，可引入外部纹理提升画质
3. **导航系统**：敌人 AI 使用简单 raycast + 漫游，可引入 A* 或 Recast 导航网格
4. **多人联机**：基于 WebRTC 或 WebSocket 的 P2P/CS 架构扩展
5. **存档系统**：当前仅保存最高分，可扩展为完整波次/升级存档
6. **性能优化**：
   - 使用 InstancedMesh 替代大量独立墙体
   - 实现视锥剔除（Frustum Culling）
   - 碰撞体使用空间分割（Quadtree/Octree）

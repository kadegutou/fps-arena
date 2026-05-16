# FPS 武器程序化建模重构提示词

> **目标**：将现有"火柴盒"级别的基础几何体武器，升级为具有可辨识轮廓、材质区分、功能细节的**程序化组合模型**，在单文件 Three.js 约束下达到"独立游戏级"武器辨识度。
> **约束**：单文件 HTML + Three.js，**禁止外部模型文件**（.gltf/.obj/.fbx），所有几何体必须通过 Three.js 原生几何体（Box/Cylinder/Torus 等）组合 + 材质参数程序化生成。

---

## 一、现有问题诊断

当前武器模型由 1~3 个基础几何体直接拼接，存在以下问题：

| 武器 | 现有组成 | 问题 |
|------|----------|------|
| **手枪** | 长方体枪身 + 圆柱枪管 | 无滑套、无握把角度、无扳机、无弹匣，像"订书机" |
| **步枪** | 长方体机匣 + 长方体瞄准镜 | 无枪管、无护木、无枪托、无握把、无弹匣，像"望远镜" |
| **霰弹枪** | 长方体机匣 + 双圆柱枪管 | 无泵动护木、无枪托、无扳机护圈，像"双管音箱" |

**核心缺失**：
- **功能部件缺失**：滑套、弹匣、枪托、护木、扳机——这些部件是玩家"看懂"武器类型的第一视觉锚点。
- **材质单一**：所有部件共用同一种 `MeshStandardMaterial`，无金属/塑料/木质区分。
- **比例失调**：现有尺寸基于"视觉占位"而非真实比例，步枪和霰弹枪在屏幕中占比过小，缺乏重量感。

---

## 二、设计原则

1. ** silhouette 优先**：轮廓必须一眼可辨（手枪的 L 形、步枪的 T 形、霰弹枪的细长双管）。
2. **功能部件显性化**：弹匣、枪托、滑套/泵动护木必须作为独立几何体存在。
3. **材质三分法**：金属（枪管/滑套）、聚合物（握把/枪托）、木质（霰弹枪枪托可选）。
4. **动画适配**：新模型必须兼容现有切枪动画（上下位移动画）和射击后坐力（z 轴位移）。
5. **性能控制**：单把武器总 Mesh 数 ≤ 12 个，总顶点数控制在可忽略级别。

---

## 三、材质系统标准化

定义三种标准化材质，供所有武器复用：

```js
// 金属（枪管、滑套、机匣金属部分）
const matMetal = new THREE.MeshStandardMaterial({
  color: 0x2a2a2a,      // 深枪金属色
  metalness: 0.85,
  roughness: 0.35,
  envMapIntensity: 1.0
});

// 聚合物/塑料（握把、弹匣、枪托垫、护木）
const matPolymer = new THREE.MeshStandardMaterial({
  color: 0x1a1a1a,      // 深灰黑
  metalness: 0.0,
  roughness: 0.92
});

// 木质（霰弹枪枪托、手枪握把贴片可选）
const matWood = new THREE.MeshStandardMaterial({
  color: 0x5c3a21,      // 深胡桃木
  metalness: 0.0,
  roughness: 0.75
});

// 自发光/荧光（准星、指示灯，极少使用）
const matGlow = new THREE.MeshBasicMaterial({
  color: 0x00ffcc
});
```

> **注意**：所有材质在 `createWeaponModels()` 中统一创建一次，武器部件通过 `clone()` 复用（Three.js 材质共享机制）。

---

## 四、手枪建模规格（Pistol）

**目标轮廓**：经典半自动手枪的 L 形侧影，滑套可动暗示。

### 4.1 部件清单与几何体

| 部件 | 几何体 | 尺寸 (w×h×d) | 材质 | 位置偏移 (x, y, z) | 备注 |
|------|--------|--------------|------|-------------------|------|
| **机匣/下枪身** | BoxGeometry | 0.18×0.22×0.45 | matPolymer | (0, -0.05, 0.1) | 手枪主体，握把根部 |
| **握把** | BoxGeometry | 0.16×0.35×0.18 | matPolymer | (0, -0.28, 0.15) | 向后下方倾斜 15° |
| **滑套** | BoxGeometry | 0.19×0.18×0.55 | matMetal | (0, 0.02, -0.05) | 覆盖枪管上方，可暗示往复运动 |
| **枪管** | CylinderGeometry | 半径 0.035，长 0.4 | matMetal | (0, 0.02, -0.35) | 从滑套前端伸出 |
| **扳机护圈** | TorusGeometry | 半径 0.06，管径 0.015 | matMetal | (0, -0.12, 0.22) | 半圆环，开口向前 |
| **扳机** | BoxGeometry | 0.04×0.08×0.03 | matMetal | (0, -0.12, 0.25) | 位于护圈内 |
| **弹匣底部** | BoxGeometry | 0.14×0.06×0.16 | matMetal | (0, -0.48, 0.15) | 弹匣底座，略宽于握把 |
| **准星** | BoxGeometry | 0.02×0.04×0.02 | matMetal | (0, 0.12, -0.32) | 滑套顶部前端 |
| **照门** | BoxGeometry | 0.06×0.03×0.02 | matMetal | (0, 0.12, 0.15) | 滑套顶部后端 |

### 4.2 组装代码框架

```js
function createPistol() {
  const group = new THREE.Group();

  // 机匣
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.45), matPolymer);
  frame.position.set(0, -0.05, 0.1);
  frame.castShadow = true;
  group.add(frame);

  // 握把（向后倾斜 15°）
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.35, 0.18), matPolymer);
  grip.position.set(0, -0.28, 0.15);
  grip.rotation.x = Math.PI * 0.083; // 15°
  grip.castShadow = true;
  group.add(grip);

  // 滑套
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.18, 0.55), matMetal);
  slide.position.set(0, 0.02, -0.05);
  slide.castShadow = true;
  slide.name = 'slide'; // 标记，用于射击动画
  group.add(slide);

  // 枪管
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.4, 8),
    matMetal
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.35);
  group.add(barrel);

  // 扳机护圈（Torus 半环）
  const guard = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.015, 8, 16, Math.PI),
    matMetal
  );
  guard.position.set(0, -0.12, 0.22);
  guard.rotation.y = Math.PI / 2; // 调整环平面
  group.add(guard);

  // 扳机
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.03), matMetal);
  trigger.position.set(0, -0.12, 0.25);
  group.add(trigger);

  // 弹匣底座
  const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.16), matMetal);
  magBase.position.set(0, -0.48, 0.15);
  group.add(magBase);

  // 准星 & 照门
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.02), matMetal);
  frontSight.position.set(0, 0.12, -0.32);
  group.add(frontSight);

  const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), matMetal);
  rearSight.position.set(0, 0.12, 0.15);
  group.add(rearSight);

  return group;
}
```

### 4.3 射击动画适配

现有射击后坐力通过 `currentWeaponModel.position.z = -0.5` 实现。

新模型中，**滑套（slide）独立运动**：

```js
// 在 shoot() 中，当 currentWeapon === 0 时：
const slide = currentWeaponModel.getObjectByName('slide');
if (slide) {
  // 滑套后坐：向后（+z 方向，因为枪指向 -z）
  slide.position.z += 0.08;
  setTimeout(() => {
    slide.position.z -= 0.08; // 复位
  }, 80);
}
```

> 手枪射击时，玩家会看到滑套"咔哒"后坐，比整体位移更有真实感。

---

## 五、步枪建模规格（Rifle）

**目标轮廓**：T 形长枪，枪管+护木突出，弹匣下垂，枪托后伸。

### 5.1 部件清单

| 部件 | 几何体 | 尺寸 (w×h×d) | 材质 | 位置偏移 | 备注 |
|------|--------|--------------|------|---------|------|
| **上机匣** | BoxGeometry | 0.22×0.28×0.65 | matMetal | (0, 0, 0.1) | 核心主体 |
| **下机匣/握把座** | BoxGeometry | 0.20×0.20×0.40 | matPolymer | (0, -0.22, 0.15) | 连接握把 |
| **握把** | BoxGeometry | 0.14×0.32×0.14 | matPolymer | (0, -0.42, 0.22) | 向后倾斜 10° |
| **扳机护圈** | TorusGeometry | 半径 0.05，管径 0.012 | matMetal | (0, -0.22, 0.35) | 半环 |
| **弹匣** | BoxGeometry | 0.12×0.45×0.18 | matPolymer | (0, -0.55, 0.28) | 弧形底部用圆柱近似 |
| **枪管** | CylinderGeometry | 半径 0.04，长 0.7 | matMetal | (0, 0.02, -0.55) | 从上机匣前端伸出 |
| **护木/ handguard** | BoxGeometry | 0.24×0.22×0.55 | matPolymer | (0, -0.02, -0.35) | 包围枪管前半段 |
| **枪口装置** | CylinderGeometry | 半径 0.045，长 0.08 | matMetal | (0, 0.02, -0.92) | 消焰器/鸟笼 |
| **枪托** | BoxGeometry | 0.18×0.20×0.45 | matPolymer | (0, -0.05, 0.55) | 向后上方倾斜 20° |
| **枪托垫** | BoxGeometry | 0.20×0.24×0.06 | matPolymer | (0, -0.02, 0.78) | 抵肩处加宽 |
| **瞄准镜底座** | BoxGeometry | 0.12×0.04×0.20 | matMetal | (0, 0.16, 0.05) | 皮卡汀尼导轨段 |
| **瞄准镜筒** | CylinderGeometry | 半径 0.035，长 0.25 | matMetal | (0, 0.22, 0.05) | 水平放置 |
| **瞄准镜目镜/物镜** | CylinderGeometry | 半径 0.04，长 0.04 | matPolymer | (0, 0.22, -0.10 / 0.20) | 两端镜片外框 |

### 5.2 组装要点

- **枪托倾斜**：`rotation.x = -Math.PI * 0.11`（约 20° 后上倾斜），形成经典 T 形。
- **护木镂空暗示**：在护木表面贴 2~3 条细缝（极扁的黑色 Box），暗示散热孔，不增加几何复杂度。
- **弹匣弧度**：底部用 `CylinderGeometry(0.06, 0.06, 0.12, 8)` 旋转 90° 作为弹匣底部圆头，比纯 Box 更像真实弹匣。

### 5.3 射击动画适配

```js
// 射击时：枪身整体后坐 + 枪口上跳
const recoilZ = -0.5;
const recoilY = 0.03;
currentWeaponModel.position.z = recoilZ;
currentWeaponModel.rotation.x = recoilY;

// 弹匣轻微晃动（可选）
const mag = currentWeaponModel.getObjectByName('mag');
if (mag) {
  mag.rotation.z = 0.02;
  setTimeout(() => mag.rotation.z = 0, 100);
}
```

---

## 六、霰弹枪建模规格（Shotgun）

**目标轮廓**：细长双管/泵动，枪托后伸，护木可前后滑动暗示。

### 6.1 部件清单

| 部件 | 几何体 | 尺寸 | 材质 | 位置偏移 | 备注 |
|------|--------|------|------|---------|------|
| **机匣** | BoxGeometry | 0.22×0.30×0.40 | matMetal | (0, 0, 0) | 主体 |
| **枪管×2** | CylinderGeometry | 半径 0.038，长 0.85 | matMetal | (-0.05/0.05, 0.02, -0.55) | 双管平行 |
| **泵动护木** | BoxGeometry | 0.28×0.26×0.35 | matWood | (0, -0.02, -0.40) | 包围枪管中段，木质 |
| **枪托** | BoxGeometry | 0.18×0.22×0.50 | matWood | (0, -0.02, 0.50) | 木质，向后倾斜 18° |
| **枪托垫** | BoxGeometry | 0.20×0.26×0.06 | matPolymer | (0, 0, 0.76) | 黑色橡胶垫 |
| **扳机护圈** | TorusGeometry | 半径 0.055 | matMetal | (0, -0.15, 0.22) | 半环 |
| **照门** | BoxGeometry | 0.04×0.03×0.02 | matMetal | (0, 0.18, 0.15) | 机匣顶部 |

### 6.2 组装要点

- **木质区分**：霰弹枪是唯一大量使用 `matWood` 的武器，枪托和泵动护木用深胡桃木色，与金属机匣形成材质对比。
- **双管间距**：两枪管中心距 0.10，视觉上清晰可辨为"双管霰弹枪"。
- **泵动暗示**：泵动护木比枪管略粗，视觉上暗示"可前后滑动装填"。

---

## 七、手雷建模规格（Grenade，预留）

当手雷作为 4 号武器实现时，模型规格：

| 部件 | 几何体 | 尺寸 | 材质 | 备注 |
|------|--------|------|------|------|
| **弹体** | CylinderGeometry | 半径 0.06，高 0.18 | matPolymer | 主体，深绿 `#335511` |
| **顶部螺纹** | CylinderGeometry | 半径 0.065，高 0.03 | matMetal | 弹体顶部 |
| **拉环** | TorusGeometry | 半径 0.04，管径 0.008 | matMetal | 顶部侧面 |
| **安全握片** | BoxGeometry | 0.12×0.08×0.02 | matPolymer | 弹体侧面 |
| **分段刻痕** | 3 个 TorusGeometry | 半径 0.061，管径 0.003 | matMetal | 弹体表面等分环绕 | 暗示破片槽 |

---

## 八、模型尺寸与屏幕占比校准

现有武器在屏幕右下角的占位感不足，新模型整体放大 15%：

```js
// 在 weaponModels.forEach 中：
weaponModels.forEach(v => {
  v.position.set(0.45, -0.35, -0.9); // 比原来略外扩
  v.scale.setScalar(1.15);            // 整体放大 15%
  weaponGroup.add(v);
  v.visible = false;
});
```

**ADS 位置调整**：
- 手枪 ADS：`(0, -0.15, -0.5)` —— 举到眼前
- 步枪 ADS：`(0, -0.05, -0.4)` —— 贴腮
- 霰弹枪 ADS：`(0, -0.10, -0.45)` —— 腰际抬高

---

## 九、阴影与渲染优化

- **所有武器部件**：`castShadow = true`，`receiveShadow = true`（除了弹匣内部等不可见面）。
- **材质共享**：`matMetal`、`matPolymer`、`matWood` 全局各创建一次，所有部件通过引用复用，不重复实例化 Material。
- **几何体复用**：如多个相同尺寸的螺丝/准星，可复用 `Geometry` 实例（Three.js 允许共享 geometry，但注意 matrixWorld 更新）。

---

## 十、代码约束

1. **单文件**：所有 `createPistol / createRifle / createShotgun` 函数嵌入现有 `<script>`。
2. **保留现有接口**：`weaponModels` 数组结构不变，`switchWeapon()` 逻辑不变。
3. **向后兼容**：若某部件查找失败（如 `getObjectByName('slide')`），静默跳过动画，不报错。
4. **性能**：单武器 Mesh 数 ≤ 12，总 draw call 增加可忽略。

---

## 十一、交付格式

直接输出完整可运行的**单文件 HTML**，包含：
- 所有现有功能（武器、敌人、Boss、商店、HUD、手雷蓄力投掷、柔光晨间美术、动态准星扩散、自定义准星颜色等）。
- 全新程序化武器模型（手枪/步枪/霰弹枪/手雷）。

保持代码风格一致：
- `const` / `let` 声明
- 中文注释分区
- 函数式组织

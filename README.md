# 断穹 · 东京

驾驶机甲飞越黄昏的东京，潜入东京湾，或在楼群之间加速突破音障。按 **1、2、3** 随时切换机体。用玄扇召唤火鸟，操控流霞的棱镜折射光束，或驾驶白鸢用光波切开大楼。

**[在线试玩《断穹 · 东京》](https://hideaway007.github.io/duanqiong/)** · [下载离线版 断穹.html](https://github.com/hideaway007/duanqiong/raw/refs/heads/main/%E6%96%AD%E7%A9%B9.html) · [下载完整源码 ZIP](https://github.com/hideaway007/duanqiong/archive/refs/heads/main.zip)

双击 `断穹.html` 就能玩，不需要联网或安装。推荐新版 Chrome 或 Edge，用鼠标加键盘。

## 操作
| 按键 | 动作 |
|---|---|
| 鼠标 / WASD | 瞄准 / 移动 |
| 空格 / C | 上升 / 下降，松手自动悬停；贴着海面按住 C 会潜入水下，按空格或开火会破水而出 |
| Shift | 点按急闪，按住变形成飞行形态极速推进，持续两秒多突破音障；极速时可以撞穿大楼 |
| 1 / 2 / 3 | 切换机体：玄扇、流霞、白鸢（标题页和暂停页也能选） |
| 左键、右键或 R、Q、E、G、F | 各机体的专属招式，见下表；R 和右键相同，F 是大招，能量满时可用 |
| T | 重建城市 |
| H | 隐藏或显示界面 |
| Esc | 暂停、传送到其他地点、设置 |

## 三台机体
| 按键 | 玄扇（扇舞） | 流霞（棱光） | 白鸢（重炮） |
|---|---|---|---|
| 左键（长按） | 飞羽：弧线飞向准星 | 霞针：三连发，会拐弯追踪 | 光弹：长枪与翼尖连射 |
| 右键（按住锁定，松开） | 千羽：插满目标再一起引爆 | 浮光：浮游棱镜飞过去逐个射击 | 导弹齐射 |
| Q（蓄力） | 焚风：最多三道火龙卷 | 折光：光束经棱镜散成七道 | 断空：最多三道光波，切断大楼 |
| E（蓄力） | 朱雀：火鸟，飞行途中可用鼠标带着转弯 | 霞雨：划定范围，降下光雨 | 贯星：巨炮，可以扫射 |
| G | 天扇：天降巨扇拍平街区 | 归墟：引力井，先吸后炸 | 陨星：重爆弹 |
| F | 炎天：升起小太阳砸向城市 | 万霞：天上的光环向内收拢 | 天穿：六翼组成炮膛 |

## 本地开发

```
npm ci
npm run dev        # 打开 http://localhost:5188
npm test           # 城市破坏和评分的逻辑测试
npm run build      # 重新生成 断穹.html
npm run build:pages  # 生成可部署到 GitHub Pages 的 dist-pages/ 目录
node tools/e2e.mjs file 1   # 用真实按键试玩成品并统计帧率，最后的数字是机体编号
node tools/shot.mjs index.html fuzz tools/fuzz.js       # 随机乱按压测（先开 npm run dev）
node tools/shot.mjs index.html fuzz tools/fuzz-sea.js   # 潜水和破水压测
```
- 飞行手感：`src/config.js` 的 `FLY`
- 武器：`src/combat/xuan.js`、`liu.js`、`bai.js`，每台一个文件；瞄准和伤害结算在 `combat.js`
- 招式用的特效模型（火鸟、龙卷、引力井等）：`src/fx/magic.js`
- 爆炸：`src/fx/fx.js`；火球和烟的形状在 `src/fx/volume.js`
- 机体外形、姿态、喷口：`src/mech/xuan.js`、`liu.js`、`bai.js`；加新机体就照着写一个文件，再登记到 `src/mech/player.js` 的 `MECHS` 和 `src/combat/combat.js` 的 `kits`（顺序要一致）
- 海面、尾迹和水下：`src/world/ocean.js`；水下光柱和镜头水珠在 `src/gfx/post.js`
- 时间和天色：`src/gfx/core.js` 的太阳角度、`src/gfx/sky.js`
- 地图：`tools/fetch-map.mjs` 下载原始数据，`tools/build-map.mjs` 转成 `src/data/tokyo.bin`。`mapdata/` 只在重做地图时需要。

## 把 Tripo 模型做成机体
仓库已包含「玄扇」的游戏模型 `src/data/xuan.bin`。如果你想用自己的 GLB 制作机体，需要安装 Blender。
```
blender -b --factory-startup --disable-autoexec -P tools/bake-mech.py -- 模型.glb 临时目录
blender -b --factory-startup -P tools/split-mech.py -- 临时目录 src/data/xuan.bin --preview 临时目录/预览
```
1. 第一步减面到约 11 万，并把原模型的凹凸、颜色和遮蔽烘焙成贴图，约两分半钟。
2. 第二步在关节处切开、绑到骨骼、把手脚转成直立，压缩成一个文件；预览图按骨头上色。换模型时要重新量关节位置，改 `split-mech.py` 开头的坐标和 `classify()` 里的切分规则。
3. 扇翼、裙甲、关节球头由 `src/mech/xuan.js` 生成，因为它们要逐片运动。

## 地图数据
- 建筑位置、轮廓、实测高度：国土交通省 PLATEAU（经 indigo-lab 的东京 23 区矢量瓦片）
- 道路、铁路、水面：国土地理院 地理院地图矢量瓦片
- 公园绿地：© OpenStreetMap 贡献者（ODbL）

真实范围约 12.9 × 11.4 公里，四周再用镜像延伸 2.4 公里。建筑外墙、招牌和广告为程序生成的虚构内容。

仓库已包含转换好的东京地图，运行和构建都不需要重新下载瓦片。原始数据缓存未随仓库发布。若需重做地图，请留意绿地数据文件 `mapdata/green.json` 需要另行准备。

## 许可

本项目的原创代码使用 [MIT 许可证](LICENSE)。玄扇的模型数据、东京地图及 Three.js 的来源和许可说明见[第三方声明](THIRD_PARTY.md)。

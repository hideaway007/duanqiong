# 断穹 · 东京

驾驶变形机甲「玄扇」飞越黄昏的东京。你可以潜入东京湾，从水下破浪升空，也可以在楼群间加速突破音障，用光波切开沿途的大楼。

**[下载离线版 断穹.html](https://github.com/hideaway007/duanqiong/raw/refs/heads/main/%E6%96%AD%E7%A9%B9.html)** · [下载完整源码 ZIP](https://github.com/hideaway007/duanqiong/archive/refs/heads/main.zip)

双击 `断穹.html` 就能玩，不需要联网或安装。推荐新版 Chrome 或 Edge，用鼠标加键盘。

## 操作
| 按键 | 动作 |
|---|---|
| 鼠标 / WASD | 瞄准 / 移动 |
| 空格 / C | 上升 / 下降，松手自动悬停；贴着海面按住 C 会潜入水下，按空格或开火会破水而出 |
| Shift | 点按急闪，按住变形成飞行形态极速推进，持续两秒多突破音障；极速时可以撞穿大楼 |
| 左键（长按） | 光弹速射 |
| 右键或 R | 按住锁定，松开导弹齐射 |
| Q | 光波「断空」，蓄满连发三道，把沿途的楼切断 |
| E | 蓄力巨炮「贯星」，发射时可以扫射 |
| G | 重爆弹「陨星」 |
| F | 大招「天穿」，能量满时可用 |
| T | 重建城市 |
| H | 隐藏或显示界面 |
| Esc | 暂停、传送到其他地点、设置 |

## 本地开发
```
npm ci
npm run dev        # 打开 http://localhost:5188
npm test           # 城市破坏和评分的逻辑测试
npm run build      # 重新生成 断穹.html
node tools/e2e.mjs file   # 用真实按键试玩成品并统计帧率
node tools/shot.mjs index.html fuzz tools/fuzz.js       # 随机乱按压测（先开 npm run dev）
node tools/shot.mjs index.html fuzz tools/fuzz-sea.js   # 潜水和破水压测
```
- 飞行手感：`src/config.js` 的 `FLY`
- 武器：`src/combat/combat.js`
- 爆炸：`src/fx/fx.js`；火球和烟的形状在 `src/fx/volume.js`
- 机甲外形和涂装：`src/mech/model.js`（全部由代码生成，骨骼位置在文件开头的 `J` 和 `PAIR`）；悬停、飞行形态等姿态在 `src/mech/pose.js`
- 海面、尾迹和水下：`src/world/ocean.js`；水下光柱和镜头水珠在 `src/gfx/post.js`
- 时间和天色：`src/gfx/core.js` 的太阳角度、`src/gfx/sky.js`
- 地图：`tools/fetch-map.mjs` 下载原始数据，`tools/build-map.mjs` 转成 `src/data/tokyo.bin`。`mapdata/` 只在重做地图时需要。

## 地图数据
- 建筑位置、轮廓、实测高度：国土交通省 PLATEAU（经 indigo-lab 的东京 23 区矢量瓦片）
- 道路、铁路、水面：国土地理院 地理院地图矢量瓦片
- 公园绿地：© OpenStreetMap 贡献者（ODbL）

真实范围约 12.9 × 11.4 公里，四周再用镜像延伸 2.4 公里。建筑外墙、招牌和广告为程序生成的虚构内容。

仓库已包含转换好的东京地图，运行和构建都不需要重新下载瓦片。原始数据缓存未随仓库发布。若需重做地图，请留意绿地数据文件 `mapdata/green.json` 需要另行准备。

## 许可

本项目的原创代码使用 [MIT 许可证](LICENSE)。离线版中的 Three.js 和地图数据分别遵循各自的许可，详见[第三方声明](THIRD_PARTY.md)。

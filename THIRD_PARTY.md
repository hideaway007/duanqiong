# 第三方声明

## 玄扇模型

「玄扇」的主体由 Tripo 生成，经 Blender 减面、贴图烘焙、关节切分和骨骼绑定后，保存为 `data-full/xuan.bin`。游戏加载压缩版 `src/data/xuan.bin`，离线版 `断穹.html` 也包含这份数据。仓库未收录原始高模。项目原创代码的 MIT 许可不涵盖该模型数据。如需单独提取或再分发模型，请先确认相应授权。

## 东京地图

游戏使用以下数据制作了 `data-full/tokyo.bin` 和压缩版 `src/data/tokyo.bin`，并将压缩版地图嵌入离线版 `断穹.html`。处理代码见 [tools/build-map.mjs](tools/build-map.mjs) 和 [tools/mini/tokyo.mjs](tools/mini/tokyo.mjs)。数据经裁切、投影、简化和栅格化处理，游戏场景仅供娱乐。

- 建筑轮廓与高度来自国土交通省 [Project PLATEAU](https://www.mlit.go.jp/plateau/)，使用 [indigo-lab 整理的东京 23 区矢量瓦片](https://github.com/indigo-lab/plateau-tokyo23ku-building-mvt-2020)。
- 道路、铁路、水体等由日本国土地理院的[地理院地图矢量瓦片](https://maps.gsi.go.jp/development/ichiran.html)加工制作。
- 公园绿地数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，按 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。

上述数据沿用各来源的许可条件，项目代码的 MIT 许可不涵盖这些数据。

## Three.js

离线版包含 [Three.js](https://threejs.org/)。下文保留其许可全文。

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```

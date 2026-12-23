# 第二步：把 bake-mech.py 的结果拆件、绑到游戏骨骼上，写成游戏直接读取的二进制文件。
# 用法：blender -b --factory-startup -P tools/split-mech.py -- 烘焙目录 输出.bin [--preview 前缀]
# 下面的关节位置和切分规则是按「玄扇」这台模型量出来的；换模型时改 JT 和 classify()。
# 坐标：Y 朝上、面朝 +Z、左侧为 +X，单位米。原模型是 A 字站姿，输出时手臂转回下垂、双腿转回竖直。
import bpy, bmesh, sys, json, gzip, struct, os, math
import numpy as np
from mathutils import Vector, Matrix
av = sys.argv[sys.argv.index('--') + 1:]; DIR, OUT = os.path.abspath(av[0]), os.path.abspath(av[1]); PV = av[av.index('--preview') + 1] if '--preview' in av else None
SH, EL, HA, TH, KN, AN = map(np.array, ([1.83, 14.02, -0.55], [3.10, 12.08, -0.66], [4.50, 9.85, -0.41], [0.98, 10.85, 0.10], [1.50, 6.88, -0.17], [2.00, 1.36, -0.45]))
ARM = math.atan2(HA[0] - SH[0], SH[1] - HA[1]); LEG = math.atan2(AN[0] - TH[0], TH[1] - AN[1]); print('RESULT 手臂外张 %.1f 度，腿外撇 %.1f 度' % (math.degrees(ARM), math.degrees(LEG)))
def turn(P, o, a):  # 在正面平面里绕 o 转，正值为向外抬（左侧）
    c, s = math.cos(a), math.sin(a); d = P - o; return np.stack([d[..., 0] * c - d[..., 1] * s, d[..., 0] * s + d[..., 1] * c, d[..., 2]], -1) + o
BN = ['pelvis', 'waist', 'chest', 'head', 'pad', 'sh', 'el', 'ha', 'th', 'kn', 'an']; I = {n: i for i, n in enumerate(BN)}
bpy.ops.wm.open_mainfile(filepath=DIR + '/low.blend'); me = next(o for o in bpy.data.objects if o.type == 'MESH').data
bm = bmesh.new(); bm.from_mesh(me)
def cut(p, n, keep):  # 只切 keep 选中的面，切口是平的
    fs = [f for f in bm.faces if keep(f.calc_center_median())]
    if fs: bmesh.ops.bisect_plane(bm, geom=list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs, dist=1e-4, plane_co=Vector(p), plane_no=Vector(n).normalized())
sa, ca = math.sin(ARM), math.cos(ARM); T = lambda x, y: (x - SH[0]) * sa - (y - SH[1]) * ca; U = lambda x, y: (x - SH[0]) * ca + (y - SH[1]) * sa; TE, TW = T(EL[0], EL[1]), T(HA[0], HA[1])
for s in (1, -1):
    m = np.array([s, 1, 1]); ax, up = (s * sa, -ca, 0), (s * ca, sa, 0); far = lambda c: c.x * s > 1.1
    cut((s * 1.36, 0, 0), (1, 0, 0), lambda c: far(c) and 12.6 < c.y < 14.8 and c.x * s < 1.7); cut(SH * m + np.array(up) * 0.50, up, lambda c: far(c) and T(c.x * s, c.y) < 1.7 and c.y > 12.8)
    cut(EL * m, ax, lambda c: far(c) and abs(T(c.x * s, c.y) - TE) < 0.7); cut(HA * m, ax, lambda c: far(c) and abs(T(c.x * s, c.y) - TW) < 0.5)
    leg = lambda c: 0 < c.x * s < 3; cut((0, 7.0, 0), (0, 1, 0), lambda c: leg(c) and abs(c.y - 7) < 0.6 and c.z < 0.5); cut((0, 1.64, 0), (0, 1, 0), lambda c: leg(c) and abs(c.y - 1.64) < 0.5)
    cut((0, 11.32, 0), (0, 1, 0), lambda c: 0.3 < c.x * s < 2 and abs(c.y - 11.32) < 0.4); cut((s * 0.47, 0, 0), (1, 0, 0), lambda c: 0 < c.x * s < 0.9 and 9.9 < c.y < 11.5)
bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
n = len(me.polygons); C = np.empty(n * 3); me.polygons.foreach_get('center', C); C = C.reshape(-1, 3); X, Y, Z = np.abs(C[:, 0]), C[:, 1], C[:, 2]; t, u = T(X, Y), U(X, Y); own = np.full(n, I['chest'])
def classify():
    own[Y < 12.35] = I['pelvis']; leg = (Y < 11.32) & (X < 3.2) & ((X > 0.47) | (Y < 10.05)); own[leg] = I['th']; own[leg & ((Y < 7.0) | ((Y < 7.36) & (Z > 0.42)))] = I['kn']; own[leg & (Y < 1.64)] = I['an']
    arm = (X > 1.36) & (Y < 14.75) & (Y > 7) & (t > -0.6) & (X > 1.36 + np.clip(12.6 - Y, 0, 2) * 0.62); own[arm] = I['sh']; own[arm & ((t > TE) | ((t > TE - 0.42) & (np.abs(u) > 0.40)))] = I['el']; own[arm & (t > TW)] = I['ha']
    own[(Y > 12.9) & (t < 1.65) & (((u > 0.50) & (X > 1.36)) | ((X > 1.30) & (Y > 14.42)))] = I['pad']; own[Y > 15.0] = I['head']
classify(); own[(Z < -1.0) & (X < 1.86) & (Y > 13.8) & (Y < 14.8)] = I['chest']; own[(own == I['head']) & (X > 1.2)] = I['pad']
# 去掉零星错分的小片：反复取邻面多数
ek = {}; lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); F = lv.reshape(-1, 3)
E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); fid = np.tile(np.arange(n), 3); o = np.lexsort((E[:, 1], E[:, 0])); E, fid = E[o], fid[o]; same = (E[1:] == E[:-1]).all(1); A, B = fid[:-1][same], fid[1:][same]
for _ in range(8):
    H = np.zeros((n, len(BN)), np.int16); np.add.at(H, (A, own[B]), 1); np.add.at(H, (B, own[A]), 1); mj = H.argmax(1); fix = (H[np.arange(n), own] == 0) & (H.max(1) >= 2)
    if not fix.any(): break
    own[fix] = mj[fix]
print('RESULT 每段面数', {k: int((own == i).sum()) for k, i in I.items()}, '总', n)
# ---- 展开到逐角顶点 ----
V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); P = V.reshape(-1, 3)[lv]; N = np.empty(len(lv) * 3); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); uv = np.empty(len(lv) * 2); me.uv_layers.active.data.foreach_get('uv', uv); UV = uv.reshape(-1, 2); W = np.repeat(own, 3); side = np.where(np.repeat(C[:, 0], 3) >= 0, 1, -1)
ss = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); b0, b1, w = W.copy(), W.copy(), np.ones(len(W))
torso = np.isin(W, (I['pelvis'], I['waist'], I['chest'])); y, z, x = P[:, 1], P[:, 2], np.abs(P[:, 0]); plate = (z > 0.42) & (y > 12.15) & (x < 1.0); wc = np.where(plate, 1, ss(12.25, 12.9, y)); wp = np.where(plate, 0, 1 - ss(12.0, 12.35, y))
lo = torso & (wc <= 0); b0[lo], b1[lo], w[lo] = I['pelvis'], I['waist'], wp[lo]; hi = torso & (wc > 0); b0[hi], b1[hi], w[hi] = I['chest'], I['waist'], wc[hi]
nk = np.isin(W, (I['head'], I['chest'])) & (x < 1.25) & (y > 14.6); wh = ss(14.95, 15.25 + np.clip(0.8 - z, 0, 2) * 0.40, y); b0[nk], b1[nk], w[nk] = I['head'], I['chest'], wh[nk]
# ---- 转回直立：手臂下垂、双腿竖直、脚底放平 ----
def pose(mask_names, o, a):
    for s in (1, -1):
        q = np.isin(W, [I[k] for k in mask_names]) & (side == s); m = np.array([s, 1, 1]); P[q] = turn(P[q] * m, o, a) * m; N[q] = turn(N[q] * m, np.zeros(3), a) * m
an2, kn2 = turn(AN, TH, -LEG), turn(KN, TH, -LEG); pose(['an'], AN, LEG); pose(['th', 'kn', 'an'], TH, -LEG); pose(['sh', 'el', 'ha'], SH, -ARM); el2, ha2 = turn(EL, SH, -ARM), turn(HA, SH, -ARM); dy = -P[W == I['an'], 1].min(); print('RESULT 脚底修正', round(dy, 3))
J = {k: [round(float(q), 3) for q in v] for k, v in {'sh': SH, 'el': el2, 'ha': ha2, 'th': TH, 'kn': kn2, 'an': an2}.items()}; print('RESULT 关节', J)
key = np.concatenate([np.round(P, 4), np.round(N, 2), np.round(UV, 5), b0[:, None], b1[:, None], np.round(w[:, None], 2)], 1); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); mn, mx = P.min(0), P.max(0)
pr = lambda i: np.where(np.isin(i, [I[k] for k in ('pad', 'sh', 'el', 'ha', 'th', 'kn', 'an')]) & (side < 0), i + 16, i)   # 右侧骨骼编号加 16
sec = [('p', np.round((P[fi] - mn) / (mx - mn) * 65535).astype('<u2')), ('u', np.round(np.clip(np.stack([UV[fi, 0], 1 - UV[fi, 1]], 1), 0, 1) * 65535).astype('<u2')), ('i', inv.astype('<u4')), ('n', np.round(np.clip(N[fi], -1, 1) * 127).astype('i1')), ('b', np.stack([pr(b0)[fi], pr(b1)[fi], np.round(w[fi] * 255).astype(int)], 1).astype('u1'))]
tex = []
for name, size, q in (('color', 2048, 90), ('orm', 2048, 82), ('normal', 2048, 92)):
    im = bpy.data.images.load(f'{DIR}/{name}.png'); im.colorspace_settings.name = 'sRGB' if name == 'color' else 'Non-Color'; im.scale(size, size); f = f'{DIR}/{name}.webp'; im.file_format = 'WEBP'; im.save(filepath=f, quality=q); tex.append((name, open(f, 'rb').read()))
head = {'verts': len(fi), 'tris': n, 'lo': mn.tolist(), 'hi': mx.tolist(), 'bones': BN, 'sec': [[k, d.nbytes] for k, d in sec], 'tex': [[k, len(d)] for k, d in tex]}; hj = json.dumps(head).encode(); hj += b' ' * (-(len(hj) + 4) % 4)
geo = gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(d.tobytes() for _, d in sec), 9); open(OUT, 'wb').write(struct.pack('<I', len(geo)) + geo + b''.join(d for _, d in tex)); print('RESULT 写出 %.2f MB，几何 %.2f MB，贴图' % (os.path.getsize(OUT) / 1e6, len(geo) / 1e6), {k: round(len(d) / 1e6, 2) for k, d in tex}, '顶点', len(fi))
if PV:
    pal = np.array([[.9, .3, .3], [.95, .7, .2], [.35, .6, .95], [.9, .9, .4], [.6, .3, .9], [.3, .85, .5], [.95, .5, .8], [.4, .9, .9], [.85, .55, .3], [.5, .6, .3], [.7, .7, .75]]); m2 = bpy.data.meshes.new('v'); m2.from_pydata(P.tolist(), [], np.arange(len(P)).reshape(-1, 3).tolist()); a = m2.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER'); cl = np.ones((len(P), 4)); cl[:, :3] = pal[b0] * w[:, None] + pal[b1] * (1 - w[:, None]); a.data.foreach_set('color', cl.ravel()); m2.color_attributes.active_color = a
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
    sc = bpy.context.scene; sc.collection.objects.link(bpy.data.objects.new('v', m2)); sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.color_type = 'VERTEX'; sh.show_cavity = True; cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 18.4; cd.clip_end = 200; cm = bpy.data.objects.new('c', cd); sc.collection.objects.link(cm); sc.camera = cm; sc.render.resolution_x = 700; sc.render.resolution_y = 1100
    for tag, d in (('a', (0, 0, 1)), ('b', (1, 0, 0.35)), ('c', (0, 0, -1))):
        zz = Vector(d).normalized(); xx = Vector((0, 1, 0)).cross(zz).normalized(); yy = zz.cross(xx); p = Vector((0, 8.8, 0)) + zz * 60; cm.matrix_world = Matrix(((xx.x, yy.x, zz.x, p.x), (xx.y, yy.y, zz.y, p.y), (xx.z, yy.z, zz.z, p.z), (0, 0, 0, 1))); sc.render.filepath = f'{PV}-{tag}.png'; bpy.ops.render.render(write_still=True)

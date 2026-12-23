# 第一步：把外部高模（Tripo 等导出的 GLB）减面，并把原模型的细节烘焙到新贴图上。
# 用法：blender -b --factory-startup --disable-autoexec -P tools/bake-mech.py -- 模型.glb 输出目录 [--tris 110000] [--size 4096] [--height 17.4]
# 输出：low.blend（减面后的模型，已换算成游戏坐标：Y 朝上、面朝 +Z、脚底为 0）和 color/orm/normal 三张 PNG。
import bpy, sys, os, time
import numpy as np
av = sys.argv[sys.argv.index('--') + 1:]; opt = lambda k, d: av[av.index(k) + 1] if k in av else d
SRC, OUT = os.path.abspath(av[0]), os.path.abspath(av[1]); TRIS, SIZE, H = int(opt('--tris', 110000)), int(opt('--size', 4096)), float(opt('--height', 17.4)); os.makedirs(OUT, exist_ok=True); T0 = time.time()
say = lambda *a: print('RESULT', f'{time.time() - T0:.0f}s', *a, flush=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=SRC); ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(o in ms)
bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
if len(ms) > 1: bpy.ops.object.join()
hi = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = hi.data
c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); G = np.stack([c[:, 0], c[:, 2], -c[:, 1]], 1); k = H / np.ptp(G[:, 1]); G *= k; G[:, 1] -= G[:, 1].min(); G[:, 0] -= (G[:, 0].max() + G[:, 0].min()) / 2; G[:, 2] -= (G[:, 2].max() + G[:, 2].min()) / 2
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.vertices.foreach_set('co', G.ravel()); me.update(); say('读入', len(me.polygons), '面')
lo = hi.copy(); lo.data = me.copy(); bpy.context.scene.collection.objects.link(lo); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
w = lo.modifiers.new('w', 'WELD'); w.merge_threshold = 0.0008; bpy.ops.object.modifier_apply(modifier='w'); say('焊接后顶点', len(lo.data.vertices), '面', len(lo.data.polygons))
d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = TRIS / len(lo.data.polygons); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); say('减面后', len(lo.data.polygons))
w = lo.modifiers.new('w', 'WELD'); w.merge_threshold = 0.002; bpy.ops.object.modifier_apply(modifier='w')
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.uv_layers.new(name='UV'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.uv.smart_project(angle_limit=1.22, island_margin=0.0012, area_weight=0.0); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_auto_smooth(angle=0.9) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
for m in list(lo.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
say('展开贴图坐标')
# ---- 烘焙：颜色和金属粗糙度都走自发光通道，避免金属表面烘成黑色 ----
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.render.use_persistent_data = True
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(x, 'use', x.type == 'METAL') for x in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: say('用 CPU 烘焙', e)
hm = hi.data.materials[0]; nt = hm.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); em = nt.nodes.new('ShaderNodeEmission'); cb = nt.nodes.new('ShaderNodeCombineColor'); src = lambda s: b.inputs[s].links[0].from_socket if b.inputs[s].is_linked else None
lm = bpy.data.materials.new('low'); lm.use_nodes = True; lo.data.materials.clear(); lo.data.materials.append(lm); tn = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = tn
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
def bake(name, kind, srgb=False, **kw):
    im = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; tn.image = im
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.05, max_ray_distance=0.16, margin=6, margin_type='EXTEND', **kw); im.filepath_raw = f'{OUT}/{name}.png'; im.file_format = 'PNG'; im.save(); say('烘焙', name); return im
s = src('Base Color'); nt.links.new(s, em.inputs['Color']) if s else None; old = out.inputs['Surface'].links[0].from_socket; nt.links.new(em.outputs[0], out.inputs['Surface']); bake('color', 'EMIT', True)
for sock, ch in (('Roughness', 'Green'), ('Metallic', 'Blue')):
    q = src(sock); (nt.links.new(q, cb.inputs[ch]) if q else setattr(cb.inputs[ch], 'default_value', b.inputs[sock].default_value))
nt.links.new(cb.outputs[0], em.inputs['Color']); rm = bake('rm', 'EMIT'); nt.links.new(old, out.inputs['Surface']); bake('normal', 'NORMAL', normal_space='TANGENT')
sc.cycles.samples = 24; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 1.6; ao = bake('ao', 'AO')
a = np.empty(SIZE * SIZE * 4, np.float32); r = np.empty_like(a); ao.pixels.foreach_get(a); rm.pixels.foreach_get(r); r[0::4] = a[0::4]; rm.pixels.foreach_set(r); rm.filepath_raw = f'{OUT}/orm.png'; rm.save()
bpy.data.objects.remove(hi); [bpy.data.meshes.remove(m) for m in list(bpy.data.meshes) if m.users == 0]; lm.node_tree.nodes.remove(tn); [bpy.data.images.remove(i) for i in list(bpy.data.images)]; bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/low.blend'); say('完成')

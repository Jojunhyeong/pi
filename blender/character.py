"""캐리커처 캐릭터를 Blender 로 만든다(코드만으로, 화면 없이).

    python3 blender/character.py bongpal            prompts/cast.json 의 bongpal → public/models/bongpal.glb
    python3 blender/character.py bongpal --preview  미리보기 그림(out/models/bongpal-*.png)도 렌더

부품마다 따로 내보낸다(three.js 쪽 Caricature 리그의 관절 위치에 그대로 끼운다).
  head   : 머리·얼굴·목(하나로 이어진 매끈한 메시)   원점 = 목 관절
  eye_L/R: 눈알(흰자·홍채·동공)                     원점 = 눈 중심(돌리면 시선이 움직인다)
  lid_L/R: 윗눈꺼풀  셰이프키 blink                  원점 = 눈 중심
  brow_L/R, mouth(셰이프키 open|wide|round|smile|frown), hair, glasses
  torso  : 재킷 몸통 + 셔츠·넥타이·옷깃              원점 = 엉덩이
  arm_L/R: 소매 + 손                                 원점 = 어깨
  thigh_L/R, shin_L/R(구두 포함)                     원점 = 엉덩이 관절 / 무릎
좌표: Blender 는 Z 위, 캐릭터는 -Y 를 본다(glTF 로 내보내면 three.js 의 +Z 정면, Y 위가 된다).
"""
import json
import math
import os
import sys

import bpy  # bpy 를 먼저 불러야 bmesh·mathutils 가 생긴다
import bmesh
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[1:]
CID = args[0] if args else 'bongpal'
PREVIEW = '--preview' in args
who = json.load(open(os.path.join(ROOT, 'prompts', 'cast.json')))[CID]

HW = who.get('headW', 1.0)
NOSE = who.get('nose', 0.16)
BUILD = {'stout': 1.2, 'slim': 0.9}.get(who.get('build'), 1.03)
HAIR_STYLE = who.get('hairStyle', 'short')

# 리그 관절 위치(three.js Caricature 와 같은 값, three 의 Y = Blender 의 Z)
HIP = 0.98
SHOULDER_Z = HIP + 0.86
NECK_Z = HIP + 1.12
HEAD_C = NECK_Z + 0.56  # 머리 중심


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def srgb_to_lin(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def shade(hexc, k):
    return '#' + ''.join(f'{max(0, min(255, round(v * 255 * k))):02x}' for v in hex_rgb(hexc))


bpy.ops.wm.read_factory_settings(use_empty=True)  # 빈 장면에서 시작(재질을 만들기 전에)
MATS = {}


def mat(name, hexc, rough=0.6, metal=0.0, sss=0.0, coat=0.0, sheen=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb_to_lin(hex_rgb(hexc)), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        b.inputs['Subsurface Scale'].default_value = 0.05
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
    MATS[name] = m
    return m


SKIN = mat('skin', who['skin'], 0.5, sss=0.25, sheen=0.15)
SUIT = mat('suit', who['shirt'], 0.78, sheen=0.4)
LAPEL = mat('lapel', shade(who['shirt'], 0.82), 0.6, sheen=0.3)
PANTS = mat('pants', who['pants'], 0.78, sheen=0.3)
SHIRT = mat('shirt', who.get('shirtIn', '#f4f3ef'), 0.55)
HAIR = mat('hair', who.get('hair', '#2b2018'), 0.55, sheen=0.5)
BROW = mat('brow', who.get('brow', shade(who.get('hair', '#2b2018'), 0.85)), 0.8)
LIP = mat('lip', who.get('lip', '#b5675c'), 0.42, sss=0.2)
MOUTH_IN = mat('mouth_in', '#3b0d12', 0.7)
TEETH = mat('teeth', '#f3efe6', 0.25)
EYE_W = mat('eye_white', '#f7f5f0', 0.15, coat=0.6)
IRIS = mat('iris', who.get('iris', '#4a2f1e'), 0.35)
PUPIL = mat('pupil', '#080808', 0.1, coat=1.0)
SHOE = mat('shoe', who.get('shoes', '#1d1a18'), 0.22, coat=0.9)
TIE = mat('tie', who.get('tie', '#c92a2a'), 0.35, sheen=0.3) if who.get('tie') else None


# ---------- 도우미 ----------
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def obj_from_bm(bm, name, material=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material:
        me.materials.append(material)
    return ob


def ellipsoid(name, center, radii, segs=48, rings=32, material=None, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    m = Matrix.Diagonal((*radii, 1.0))
    if rot:
        m = rot.to_4x4() @ m
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ m, verts=bm.verts)
    return obj_from_bm(bm, name, material)


def capsule(name, a, b, r, material=None, segs=32):
    """a→b 를 잇는 캡슐(반지름 r)"""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2 + 2, radius=r)
    # 위쪽 반구는 b 로, 아래쪽 반구는 a 로 늘린다
    L = d.length
    for v in bm.verts:
        v.co.z += L / 2 if v.co.z > 0 else -L / 2
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), verts=bm.verts)
    return obj_from_bm(bm, name, material)


def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def union_remesh(name, parts, voxel=0.012, smooth=6, material=None, subtract=()):
    """여러 덩어리를 하나의 매끈한 표면으로 녹여 붙인다(합친 뒤 복셀 리메시 = 합집합)."""
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for p in parts:
        p.select_set(True)
    base = parts[0]
    bpy.context.view_layer.objects.active = base
    if len(parts) > 1:
        bpy.ops.object.join()
    base.name = name
    r = base.modifiers.new('remesh', 'REMESH')
    r.mode = 'VOXEL'
    r.voxel_size = voxel
    apply_mods(base)
    for sub in subtract:
        m = base.modifiers.new('d', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.object = sub
        apply_mods(base)
        bpy.data.objects.remove(sub)
    if smooth:
        sm = base.modifiers.new('smooth', 'CORRECTIVE_SMOOTH')
        sm.iterations = smooth
        sm.smooth_type = 'LENGTH_WEIGHTED'
        sm.use_only_smooth = True
        apply_mods(base)
    base.data.materials.clear()
    if material:
        base.data.materials.append(material)
    for poly in base.data.polygons:
        poly.use_smooth = True
    base.select_set(False)
    return base


def decimate(ob, ratio):
    m = ob.modifiers.new('dec', 'DECIMATE')
    m.ratio = ratio
    apply_mods(ob)
    for poly in ob.data.polygons:
        poly.use_smooth = True


def surface_y(ob, x, z, y_from=-3.0):
    """정면(-Y)에서 쏜 광선이 처음 닿는 표면의 y"""
    dg = bpy.context.evaluated_depsgraph_get()
    ok, loc, nor, idx = ob.evaluated_get(dg).ray_cast(Vector((x, y_from, z)), Vector((0, 1, 0)))
    return (loc.y, nor) if ok else (None, None)


def set_origin(ob, point):
    """원점을 point 로 옮긴다(모양은 제자리)"""
    p = Vector(point)
    ob.data.transform(Matrix.Translation(-p))
    ob.location = p


# ---------- 머리 ----------
def build_head():
    c = Vector((0, 0, HEAD_C))
    parts = [
        ellipsoid('cranium', c, (0.58 * HW, 0.57, 0.64)),
        ellipsoid('jaw', c + Vector((0, -0.05, -0.21)), (0.5 * HW, 0.5, 0.44)),
        ellipsoid('cheekL', c + Vector((-0.22 * HW, -0.26, -0.16)), (0.22, 0.24, 0.18)),
        ellipsoid('cheekR', c + Vector((0.22 * HW, -0.26, -0.16)), (0.22, 0.24, 0.18)),
        ellipsoid('chin', c + Vector((0, -0.41, -0.43)), (0.17, 0.13, 0.12)),
        ellipsoid('browridge', c + Vector((0, -0.47, 0.21)), (0.4 * HW, 0.1, 0.07)),
        ellipsoid('nose', c + Vector((0, -0.6, -0.05)), (NOSE * 0.95, NOSE * 1.1, NOSE * 0.88)),
        capsule('bridge', c + Vector((0, -0.53, 0.12)), c + Vector((0, -0.6, -0.02)), 0.05),
        ellipsoid('earL', c + Vector((-0.57 * HW, 0.0, -0.02)), (0.07, 0.12, 0.15)),
        ellipsoid('earR', c + Vector((0.57 * HW, 0.0, -0.02)), (0.07, 0.12, 0.15)),
        capsule('neck', Vector((0, 0.02, NECK_Z - 0.05)), Vector((0, 0.02, HEAD_C - 0.3)), 0.16),
    ]
    # 콧방울
    for s in (-1, 1):
        parts.append(ellipsoid(f'nostril{s}', c + Vector((s * NOSE * 0.62, -0.5, -0.1)), (NOSE * 0.42, NOSE * 0.5, NOSE * 0.36)))
    sockets = [ellipsoid(f'sock{s}', c + Vector((s * 0.2, -0.5, 0.09)), (0.13, 0.12, 0.12)) for s in (-1, 1)]
    head = union_remesh('head', parts, voxel=0.009, smooth=14, material=SKIN, subtract=sockets)
    ls = head.modifiers.new('lap', 'LAPLACIANSMOOTH')
    ls.lambda_factor = 0.6
    ls.iterations = 6
    ls.use_volume_preserve = True
    apply_mods(head)
    decimate(head, 0.3)
    return head


def deselect():
    for o in bpy.context.scene.objects:
        o.select_set(False)


def build_eye(side, c):
    deselect()
    ec = c + Vector((side * 0.2, -0.46, 0.09))
    white = ellipsoid(f'eye{side}', ec, (0.122, 0.122, 0.122), 40, 28, EYE_W)
    iris = ellipsoid(f'iris{side}', ec + Vector((0, -0.1, 0)), (0.064, 0.03, 0.064), 32, 16, IRIS)
    pupil = ellipsoid(f'pupil{side}', ec + Vector((0, -0.115, 0)), (0.032, 0.014, 0.032), 24, 12, PUPIL)
    for o in (iris, pupil):
        o.select_set(True)
    white.select_set(True)
    bpy.context.view_layer.objects.active = white
    bpy.ops.object.join()
    white.name = 'eye_L' if side < 0 else 'eye_R'
    set_origin(white, ec)
    for p in white.data.polygons:
        p.use_smooth = True
    return white, ec


def build_lid(side, ec):
    """윗눈꺼풀: 위쪽 반구 껍질. 셰이프키 blink = 앞으로 90도 내려 눈을 덮는다"""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=0.128)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context='VERTS')
    # 열린 상태: 뒤로 젖혀 둔다(위쪽 흰자가 살짝 가려지는 정도)
    open_rot = Matrix.Rotation(math.radians(-30), 4, 'X')
    bmesh.ops.transform(bm, matrix=open_rot, verts=bm.verts)
    ob = obj_from_bm(bm, 'lid_L' if side < 0 else 'lid_R', SKIN)
    for p in ob.data.polygons:
        p.use_smooth = True
    sol = ob.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = 0.012
    apply_mods(ob)
    ob.shape_key_add(name='Basis')
    k = ob.shape_key_add(name='blink')
    # 닫힘: 열린 각도에서 앞(-Y)·아래로 128도 돌린다(-38 → +90)
    close = Matrix.Rotation(math.radians(120), 3, 'X')
    for i, v in enumerate(ob.data.vertices):
        k.data[i].co = close @ v.co
    ob.location = ec
    return ob


def build_brow(side, head, c):
    x = side * 0.21
    z = c.z + 0.26
    y, _ = surface_y(head, x, z)
    y = (y if y is not None else c.y - 0.55) - 0.01
    bm = bmesh.new()
    # 안쪽이 두껍고 바깥쪽으로 가늘어지는 눈썹(점 몇 개를 잇는 캡슐 띠)
    ob_parts = []
    pts = [(-0.11, 0.0, 1.0), (-0.03, 0.012, 1.1), (0.06, 0.008, 0.95), (0.12, -0.012, 0.7)]
    for i in range(len(pts) - 1):
        (x0, z0, w0), (x1, z1, w1) = pts[i], pts[i + 1]
        t = who.get('browThick', 0.034)
        ob_parts.append(capsule(f'b{i}', (x0 * -side, 0, z0), (x1 * -side, 0, z1), t * (w0 + w1) / 2))
    brow = union_remesh('brow_L' if side < 0 else 'brow_R', ob_parts, voxel=0.006, smooth=4, material=BROW)
    decimate(brow, 0.4)
    brow.data.transform(Matrix.Diagonal((1.15, 0.6, 1.25, 1)))
    brow.location = (x, y, z)
    brow.rotation_euler = (math.radians(-8), 0, side * math.radians(-6))
    return brow


def build_mouth(head, c):
    """입: 안쪽(어두운 입속+윗니) + 입술 고리. 셰이프키로 벌림·옆으로·오므림·웃음·찡그림"""
    z = c.z - 0.27
    y, _ = surface_y(head, 0, z)
    y = y if y is not None else c.y - 0.53
    w = 0.13
    bm = bmesh.new()
    R, r = w, 0.028
    segU, segV = 64, 16
    verts = []
    for i in range(segU):
        u = 2 * math.pi * i / segU
        row = []
        for j in range(segV):
            v = 2 * math.pi * j / segV
            # 가로로 긴 타원 고리, 가운데로 갈수록 입술이 도톰하게
            thick = r * (0.75 + 0.45 * abs(math.sin(u)))
            cx, cz = math.cos(u) * R, math.sin(u) * R * 0.18
            px = cx + math.cos(u) * math.cos(v) * thick * 0.6
            pz = cz + math.sin(u) * math.cos(v) * thick * 0.6 + (0.006 if math.sin(u) > 0 else -0.004)
            py = -math.sin(v) * thick * 0.75
            row.append(bm.verts.new((px, py, pz)))
        verts.append(row)
    for i in range(segU):
        for j in range(segV):
            a, b = verts[i][j], verts[(i + 1) % segU][j]
            cc, d = verts[(i + 1) % segU][(j + 1) % segV], verts[i][(j + 1) % segV]
            bm.faces.new((a, b, cc, d))
    lips = obj_from_bm(bm, 'lips', LIP)
    inner = ellipsoid('inner', (0, 0.035, 0), (w * 0.95, 0.04, 0.05), 32, 16, MOUTH_IN)
    teeth = ellipsoid('teeth', (0, 0.018, 0.016), (w * 0.8, 0.022, 0.026), 32, 12, TEETH)
    deselect()
    for o in (inner, teeth):
        o.select_set(True)
    lips.select_set(True)
    bpy.context.view_layer.objects.active = lips
    bpy.ops.object.join()
    mouth = lips
    mouth.name = 'mouth'
    for p in mouth.data.polygons:
        p.use_smooth = True
    me = mouth.data
    base = [v.co.copy() for v in me.vertices]
    mouth.shape_key_add(name='Basis')

    def key(name, fn):
        k = mouth.shape_key_add(name=name)
        for i, co in enumerate(base):
            k.data[i].co = fn(co.copy())

    def edge(co):  # 입꼬리 쪽일수록 1
        return min(1.0, abs(co.x) / w)

    # 벌림(아): 아래쪽 절반이 내려가고 입속이 커진다
    key('open', lambda co: co + Vector((0, 0.0, (-0.1 * (1 - edge(co) ** 2)) if co.z < 0.004 else -0.012 * (1 - edge(co) ** 2))))
    # 옆으로(이·에)
    key('wide', lambda co: Vector((co.x * 1.22, co.y, co.z * 0.8 + (-0.02 * (1 - edge(co)) if co.z < 0 else 0))))
    # 오므림(오·우)
    key('round', lambda co: Vector((co.x * 0.66, co.y - 0.02 * (1 - edge(co)), co.z * 1.8 + (-0.035 if co.z < 0 else 0.01))))
    # 웃음 / 찡그림: 입꼬리를 올리거나 내린다
    key('smile', lambda co: co + Vector((math.copysign(0.012, co.x) * edge(co), 0.015 * edge(co) ** 2, 0.045 * edge(co) ** 2)))
    key('frown', lambda co: co + Vector((0, 0.01 * edge(co) ** 2, -0.04 * edge(co) ** 2)))
    mouth.location = (0, y + 0.01, z)
    mouth.rotation_euler = (math.radians(12), 0, 0)
    return mouth


def build_hair(head, c):
    st = HAIR_STYLE
    parts = []
    if st == 'none':
        for s in (-1, 1):
            parts.append(ellipsoid(f'tuft{s}', c + Vector((s * 0.55 * HW, 0.12, 0.02)), (0.1, 0.3, 0.2)))
    else:
        # 정수리를 덮는 껍질: 머리통보다 살짝 크게, 이마선은 높게
        parts.append(ellipsoid('cap', c + Vector((0, 0.08, 0.12)), (0.61 * HW, 0.6, 0.55)))
        if st == 'slick':
            parts.append(ellipsoid('pomp', c + Vector((0.05, -0.3, 0.5)), (0.44 * HW, 0.28, 0.15), rot=Matrix.Rotation(math.radians(-25), 3, 'X')))
        elif st == 'comb':
            parts.append(ellipsoid('sweep', c + Vector((0.1, -0.22, 0.5)), (0.48 * HW, 0.3, 0.14), rot=Matrix.Rotation(math.radians(-12), 3, 'Y')))
        elif st == 'long':
            parts.append(ellipsoid('back', c + Vector((0, 0.18, -0.25)), (0.64 * HW, 0.42, 0.62)))
            parts.append(ellipsoid('bang', c + Vector((0.12, -0.38, 0.4)), (0.38 * HW, 0.2, 0.16), rot=Matrix.Rotation(math.radians(-20), 3, 'Y')))
        elif st == 'perm':
            import random
            rnd = random.Random(7)
            for i in range(60):
                a = rnd.random() * math.pi * 2
                e = rnd.random() * 1.1
                p = Vector((math.cos(a) * math.sin(e) * 0.6 * HW, math.sin(a) * math.sin(e) * 0.58 + 0.05, math.cos(e) * 0.6 + 0.1))
                if p.y < -0.3 and p.z < 0.42:
                    continue
                parts.append(ellipsoid(f'curl{i}', c + p, (0.14, 0.14, 0.14), 16, 10))
        else:  # short
            parts.append(ellipsoid('front', c + Vector((0, -0.32, 0.47)), (0.42 * HW, 0.24, 0.13)))
        for s in (-1, 1):
            parts.append(ellipsoid(f'side{s}', c + Vector((s * 0.52 * HW, 0.1, 0.12)), (0.12, 0.34, 0.26)))
    hair = union_remesh('hair', parts, voxel=0.012, smooth=6, material=HAIR)
    # 얼굴을 덮지 않게: 앞쪽 아래(이마 아래)를 깎는다
    if st not in ('none', 'perm'):
        cut = ellipsoid('cut', c + Vector((0, -0.58, -0.08)), (0.66 * HW, 0.52, 0.5))
        m = hair.modifiers.new('cut', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.object = cut
        apply_mods(hair)
        bpy.data.objects.remove(cut)
    # 빗질 결: 앞뒤 방향 물결 무늬로 살짝 들어가고 나온다
    tex = bpy.data.textures.new('comb', 'WOOD')
    tex.wood_type = 'BANDNOISE'
    tex.noise_scale = 0.08
    tex.turbulence = 3
    d = hair.modifiers.new('strands', 'DISPLACE')
    d.texture = tex
    d.strength = 0.012
    d.texture_coords = 'GLOBAL'
    apply_mods(hair)
    decimate(hair, 0.4)
    return hair


def build_glasses(c):
    if not who.get('glasses'):
        return None
    gm = mat('glasses', who['glasses'], 0.3, metal=0.6)
    objs = []
    for sd in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.135, minor_radius=0.013, major_segments=48, minor_segments=10,
                                         location=(sd * 0.2, -0.64, c.z + 0.09), rotation=(math.pi / 2, 0, 0))
        objs.append(bpy.context.active_object)
    objs.append(capsule('bridgeg', (-0.075, -0.645, c.z + 0.11), (0.075, -0.645, c.z + 0.11), 0.011))
    for sd in (-1, 1):
        objs.append(capsule(f'arm{sd}', (sd * 0.33, -0.62, c.z + 0.1), (sd * 0.56 * HW, -0.05, c.z + 0.06), 0.011))
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    g = objs[0]
    g.name = 'glasses'
    g.data.materials.clear()
    g.data.materials.append(gm)
    for p in g.data.polygons:
        p.use_smooth = True
    g.select_set(False)
    return g


# ---------- 몸 ----------
def build_torso():
    b = BUILD
    parts = [
        ellipsoid('chest', (0, 0, HIP + 0.62), (0.47 * (1 + (b - 1) * 0.4), 0.32 * b, 0.42)),
        ellipsoid('belly', (0, -0.03 * b, HIP + 0.3), (0.42 * b, 0.32 * b, 0.36)),
        ellipsoid('hips', (0, 0, HIP + 0.08), (0.4 * b, 0.28 * b, 0.2)),
        ellipsoid('shL', (-0.42, 0.02, HIP + 0.86), (0.17, 0.17, 0.12)),
        ellipsoid('shR', (0.42, 0.02, HIP + 0.86), (0.17, 0.17, 0.12)),
        capsule('collar', (0, 0.02, HIP + 0.92), (0, 0.02, HIP + 1.04), 0.19),
    ]
    torso = union_remesh('torso', parts, voxel=0.014, smooth=8, material=SUIT)
    decimate(torso, 0.3)
    # 앞판 장식: 셔츠 V, 넥타이, 옷깃, 단추를 표면에 붙인다
    extras = []
    zt, zb = HIP + 1.02, HIP + 0.62
    def front(x, z):
        y, _ = surface_y(torso, x, z)
        return (y if y is not None else -0.33) - 0.004
    if who.get('outfit', 'suit') != 'cardigan':
        bm = bmesh.new()
        pts = [(-0.15, zt), (0.15, zt), (0.0, zb)]
        vs = [bm.verts.new((x, front(x, z) - 0.002, z)) for x, z in pts]
        bm.faces.new(vs)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=6, use_grid_fill=True)
        for v in bm.verts:
            v.co.y = front(v.co.x, v.co.z) - 0.003
        extras.append(obj_from_bm(bm, 'shirtV', SHIRT))
        if TIE:
            bm = bmesh.new()
            outline = [(-0.04, zt - 0.01), (0.04, zt - 0.01), (0.028, zt - 0.07), (0.07, zt - 0.47), (0.0, zt - 0.56), (-0.07, zt - 0.47), (-0.028, zt - 0.07)]
            vs = [bm.verts.new((x, 0, z)) for x, z in outline]
            f = bm.faces.new(vs)
            bmesh.ops.triangulate(bm, faces=[f])
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3)
            for v in bm.verts:
                v.co.y = front(v.co.x, v.co.z) - 0.012
            res = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
            for v in [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]:
                v.co.y -= 0.012
            extras.append(obj_from_bm(bm, 'tie', TIE))
        for s in (-1, 1):  # 옷깃: V 를 따라 내려오는 띠
            bm = bmesh.new()
            n = 10
            row_a, row_b = [], []
            for i in range(n + 1):
                t = i / n
                x0 = s * (0.15 - 0.15 * t)
                z0 = zt - (zt - zb) * t
                x1 = x0 + s * 0.085
                row_a.append(bm.verts.new((x0, front(x0, z0) - 0.008, z0)))
                row_b.append(bm.verts.new((x1, front(x1, z0) - 0.008, z0 + 0.02)))
            for i in range(n):
                bm.faces.new((row_a[i], row_a[i + 1], row_b[i + 1], row_b[i]))
            ob = obj_from_bm(bm, f'lapel{s}', LAPEL)
            sol = ob.modifiers.new('sol', 'SOLIDIFY')
            sol.thickness = 0.012
            apply_mods(ob)
            extras.append(ob)
        for zb_ in (HIP + 0.46, HIP + 0.3):
            extras.append(ellipsoid(f'btn{zb_}', (0.02, front(0.02, zb_) - 0.006, zb_), (0.022, 0.01, 0.022), 16, 8, LAPEL))
    deselect()
    for o in extras:
        o.select_set(True)
        for p in o.data.polygons:
            p.use_smooth = True
    torso.select_set(True)
    bpy.context.view_layer.objects.active = torso
    if extras:
        bpy.ops.object.join()
    set_origin(torso, (0, 0, HIP))
    return torso


def build_arm(side):
    sx = side * 0.5
    top = Vector((sx, 0, SHOULDER_Z))
    sleeve = union_remesh(
        'sleeve', [capsule('s1', top, top + Vector((0, 0, -0.45)), 0.13), capsule('s2', top + Vector((0, 0, -0.45)), top + Vector((0, -0.02, -0.82)), 0.115)],
        voxel=0.012, smooth=6, material=SUIT,
    )
    decimate(sleeve, 0.35)
    cuff = capsule('cuff', top + Vector((0, -0.02, -0.82)), top + Vector((0, -0.02, -0.86)), 0.095, SHIRT)
    hc = top + Vector((0, -0.03, -0.95))
    hand = union_remesh(
        'hand',
        [
            ellipsoid('palm', hc, (0.075, 0.1, 0.1)),
            capsule('fingers', hc + Vector((0, -0.02, -0.06)), hc + Vector((0, -0.04, -0.14)), 0.062),
            capsule('thumb', hc + Vector((-side * 0.06, -0.06, 0.0)), hc + Vector((-side * 0.07, -0.1, -0.06)), 0.03),
        ],
        voxel=0.007, smooth=5, material=SKIN,
    )
    decimate(hand, 0.4)
    deselect()
    for o in (cuff, hand):
        o.select_set(True)
    sleeve.select_set(True)
    bpy.context.view_layer.objects.active = sleeve
    bpy.ops.object.join()
    sleeve.name = 'arm_L' if side < 0 else 'arm_R'
    set_origin(sleeve, top)
    return sleeve


def build_leg(side):
    hx = side * 0.2
    hip = Vector((hx, 0, 1.0))
    knee = hip + Vector((0, 0, -0.5))
    thigh = union_remesh('thigh', [capsule('t', hip, knee + Vector((0, 0, 0.02)), 0.165)], voxel=0.014, smooth=4, material=PANTS)
    decimate(thigh, 0.35)
    thigh.name = 'thigh_L' if side < 0 else 'thigh_R'
    set_origin(thigh, hip)
    shin = union_remesh('shin', [capsule('s', knee, knee + Vector((0, 0, -0.38)), 0.15)], voxel=0.014, smooth=4, material=PANTS)
    decimate(shin, 0.35)
    shoe = union_remesh(
        'shoe', [ellipsoid('sh', knee + Vector((0, -0.07, -0.44)), (0.15, 0.24, 0.09)), ellipsoid('heel', knee + Vector((0, 0.06, -0.45)), (0.13, 0.12, 0.08))],
        voxel=0.01, smooth=5, material=SHOE,
    )
    decimate(shoe, 0.4)
    deselect()
    shoe.select_set(True)
    shin.select_set(True)
    bpy.context.view_layer.objects.active = shin
    bpy.ops.object.join()
    shin.name = 'shin_L' if side < 0 else 'shin_R'
    set_origin(shin, knee)
    return thigh, shin


# ---------- 조립 ----------
c = Vector((0, 0, HEAD_C))
head = build_head()
eyes, lids = [], []
for s in (-1, 1):
    e, ec = build_eye(s, c)
    eyes.append(e)
    lids.append(build_lid(s, ec))
brows = [build_brow(s, head, c) for s in (-1, 1)]
mouth = build_mouth(head, c)
hair = build_hair(head, c)
glasses = build_glasses(c)
torso = build_torso()
arms = [build_arm(s) for s in (-1, 1)]
legs = [build_leg(s) for s in (-1, 1)]

# 얼굴 부품은 목 관절 기준으로(three.js 에서 머리와 함께 돈다)
set_origin(head, (0, 0, NECK_Z))
for o in [hair] + ([glasses] if glasses else []):
    set_origin(o, (0, 0, NECK_Z))

for o in bpy.context.scene.objects:
    o.select_set(False)

out_dir = os.path.join(ROOT, 'public', 'models')
os.makedirs(out_dir, exist_ok=True)
glb = os.path.join(out_dir, f'{CID}.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_morph=True, export_apply=False, export_yup=True)
print('내보냄', glb, os.path.getsize(glb) // 1024, 'KB')
bpy.ops.wm.save_as_mainfile(filepath=f'/tmp/{CID}.blend')

# ---------- 미리보기 ----------
if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = int(os.environ.get('SAMPLES', 48))
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.08, 0.1, 0.16, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6

    def light(name, kind, loc, energy, size=1.0, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if kind == 'AREA':
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, HEAD_C - 0.6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)

    light('key', 'AREA', (-2.2, -3.2, 3.6), 380, 2.5, (1, 0.96, 0.9))
    light('fill', 'AREA', (2.6, -2.6, 2.4), 110, 3, (0.85, 0.9, 1))
    light('rim', 'AREA', (0.5, 3.0, 3.6), 420, 2, (1, 0.85, 0.75))
    cam_d = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    shots = {
        'full': ((0.9, -6.2, 2.1), (0, 0, 1.65), 40),
        'face': ((0.35, -2.3, HEAD_C + 0.05), (0, 0, HEAD_C - 0.02), 40),
    }
    pdir = os.path.join(ROOT, 'out', 'models')
    os.makedirs(pdir, exist_ok=True)
    keys = mouth.data.shape_keys.key_blocks

    def pose_face(**kw):
        for k in keys[1:]:
            k.value = kw.get(k.name, 0.0)
        for l in lids:
            l.data.shape_keys.key_blocks['blink'].value = kw.get('blink', 0.0)

    for name, (loc, target, lens) in shots.items():
        cam.location = loc
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        cam_d.lens = lens
        sc.render.resolution_x, sc.render.resolution_y = (900, 1100) if name == 'full' else (900, 900)
        variants = [('neutral', {})] if name == 'full' else [('neutral', {}), ('ah', {'open': 0.9}), ('ee', {'wide': 1, 'open': 0.25}), ('oh', {'round': 1, 'open': 0.4}), ('smile', {'smile': 1, 'open': 0.15})]
        for vname, kw in variants:
            pose_face(**kw)
            sc.render.filepath = os.path.join(pdir, f'{CID}-{name}-{vname}.png')
            bpy.ops.render.render(write_still=True)
            print('렌더', sc.render.filepath)

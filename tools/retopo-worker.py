"""Rebuild the moving suit in bind space. Run with Python 3, numpy and Pillow.
Only reads worker.glb. The runtime mesh is triangulated; the OBJ keeps quad
loops and welded positions for editing. Dimensions below are suit metres.
"""
import io
import json
import struct
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
art = root / 'art/station'
src = (art / 'worker.glb').read_bytes()
end = 20 + struct.unpack_from('<I', src, 12)[0]
g = json.loads(src[20:end])


def view(i):
    v = g['bufferViews'][i]
    start = end + 8 + v['byteOffset']
    return src[start:start + v['byteLength']]


def get(i):
    a = g['accessors'][i]
    dtype = {5126: '<f4', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(view(a['bufferView']), dtype).reshape(a['count'], -1)


def unit(v):
    return v / np.maximum(1e-10, np.linalg.norm(v, axis=-1, keepdims=True))


mesh = g['meshes'][0]['primitives'][0]
a = mesh['attributes']
xyz = get(a['POSITION']).astype(float) * 1.78
normal = get(a['NORMAL'])
uv = get(a['TEXCOORD_0'])
faces = get(mesh['indices']).reshape(-1, 3)
weld, ids = np.unique(xyz, axis=0, return_inverse=True)
tri = ids.reshape(-1)[faces]
images = [np.asarray(Image.open(io.BytesIO(view(i['bufferView'])))) for i in g['images']]
# Preserve the original density on the rigid hardware, with a separate strip
# of continuous fabric for each moving part. V is down in these glTF images.
atlas = np.array([4096, 2048])
maps = np.zeros((3, atlas[1], atlas[0], 3), dtype=np.uint8)
maps[:, :, :2048] = images
old = np.column_stack((xyz, normal, uv*2048))[faces]
keep = np.ones(len(tri), dtype=bool)
cut_faces, strips, quads = [], [], []
panels = []
tau = 2*np.pi


def patches(lo, hi):
    # Components in the open band, independent of UV cuts and split normals.
    y = weld[tri, 1]
    active = np.flatnonzero((y.min(1) < hi) & (y.max(1) > lo))
    links = {}
    for i in active:
        for v in tri[i]:
            links.setdefault(v, []).append(i)
    todo = set(active)
    while todo:
        stack = [todo.pop()]
        comp = []
        while stack:
            i = stack.pop()
            comp.append(i)
            for v in tri[i]:
                for k in links.pop(v, []):
                    if k in todo:
                        todo.remove(k)
                        stack.append(k)
        if len(comp) > 200:
            yield np.asarray(comp)


def split_edge(a, b, y):
    # Always evaluate from the lower end. Identical edge cuts must weld even
    # if two incident triangles have opposite winding or different UVs.
    if a[1] > b[1]:
        a, b = b, a
    r = a + (b-a)*((y-a[1])/(b[1]-a[1]))
    r[1] = y
    r[3:6] = unit(r[3:6])
    return r


def rim(comp, height, sign):
    # Clip JUST the two end caps, leaving the existing UVs on each outside
    # piece. Walk the cut segments by connectivity, not polar order: a fold
    # in the fabric can cross the same angle three times.
    links = {}
    cut = {}
    for i in comp:
        t = old[i]
        inside = (t[:, 1] - height)*sign > 0
        if not inside.any():
            continue
        polygon, segment = [], []
        for k in range(3):
            if inside[k-1] != inside[k]:
                p = split_edge(t[k-1], t[k], height)
                key = tuple(p[:3])
                polygon.append(p)
                cut[key] = p
                segment.append(key)
            if inside[k]:
                polygon.append(t[k])
        a, b = segment
        links.setdefault(a, []).append(b)
        links.setdefault(b, []).append(a)
        for j in range(2, len(polygon)):
            cut_faces.append([polygon[0], polygon[j-1], polygon[j]])
    ring = []
    start = next(iter(links))
    v = start
    while v in links:
        ring.append(cut[v])
        a, b = links.pop(v)
        v = a if a in links else b
    assert not links, ('multiple boundary loops', height, len(links))
    return np.array(ring)


def tangent(tris, uv_tri):
    d = uv_tri[:, 1:] - uv_tri[:, :1]
    p = tris[:, 1:] - tris[:, :1]
    sign = np.where(d[:, 0, 0]*d[:, 1, 1] >= d[:, 0, 1]*d[:, 1, 0], 1., -1.)
    return unit((p[:, 0]*d[:, 1, 1:2]-p[:, 1]*d[:, 0, 1:2])*sign[:, None]), sign


def sample(image, uv):
    xy = np.clip(uv-.5, 0., 2046.9999)
    i = xy.astype(np.int32)
    x, y = i.T
    a, b = (xy-i).T[:, :, None]
    return ((1-a)*image[y, x]+a*image[y, x+1])*(1-b) + ((1-a)*image[y+1, x]+a*image[y+1, x+1])*b


def raster(p, w, h, depth, vertical):
    # Rasterise the source triangles in the new cylindrical chart. At folded
    # or overlapping cloth the outermost layer wins. Include a periodic seam.
    ids = np.full((h, w), -1, dtype=np.int32)
    st = np.zeros((h, w, 2))
    z = np.full((h, w), -1.)
    for i, t in enumerate(p):
        x0, y0 = np.ceil(t.min(axis=0)-.5).astype(int)
        x1, y1 = np.floor(t.max(axis=0)-.5).astype(int)
        if vertical:
            x0,x1=max(x0,0),min(x1,w-1)
        else:
            y0,y1=max(y0,0),min(y1,h-1)
        if y0 > y1 or x0 > x1:
            continue
        (a, b), (c, d) = t[1:] - t[0]
        det = a*d-b*c
        if abs(det) < 1e-10:
            continue
        x = np.arange(x0, x1+1)+.5-t[0, 0]
        y = np.arange(y0, y1+1)[:, None]+.5-t[0, 1]
        s, u = (x*d-y*c)/det, (y*a-x*b)/det
        j, k = np.where((s >= -1e-8) & (u >= -1e-8) & (s+u <= 1.00000001))
        if not len(j):
            continue
        f, g = s[j, k], u[j, k]
        j, k = (j+y0)%h, (k+x0) % w
        r = depth[i, 0]*(1-f-g)+depth[i, 1]*f+depth[i, 2]*g
        ok = r > z[j, k]
        j, k = j[ok], k[ok]
        z[j, k] = r[ok]
        ids[j, k] = i
        st[j, k, 0], st[j, k, 1] = f[ok], g[ok]
    assert np.all(ids >= 0), ('uncovered texels', int((ids < 0).sum()), np.where(ids<0)[0].min(), np.where(ids<0)[0].max())
    return ids, st


def bake(src, chart, depth, box):
    x, y, w, h = box
    vertical = h > 2*w
    ids, st = raster(chart*[w, h], w, h, depth,vertical)
    old_t, sign = tangent(src[:, :, :3], src[:, :, 6:])
    new_t, orientation = tangent(src[:, :, :3], chart)
    for start in range(0, h, 64):
        f = ids[start:start+64]
        nrow = len(f)
        f = f.ravel()
        u = st[start:start+64].reshape(-1, 2)
        weights = np.column_stack((1-u.sum(1), u))
        attr = np.einsum('ij,ijk->ik', weights, src[f])
        n = unit(attr[:, 3:6])
        for i, image in enumerate(images):
            color = sample(image, attr[:, 6:])
            if i == 2:
                # Preserve the direction of the high frequency PBR detail
                # when rotating from the original atlas to the new tangent basis.
                def frame(t, handed):
                    a = unit(t[f]-n*(n*t[f]).sum(1)[:, None])
                    return a, np.cross(n, a)*handed[f, None]
                t, b = frame(old_t, sign)
                tn, bn = frame(new_t, orientation)
                d = color/127.5-1.
                v = t*d[:, :1]+b*d[:, 1:2]+n*d[:, 2:3]
                color = (unit(np.column_stack(((v*tn).sum(1), (v*bn).sum(1), d[:, 2])))+1.)*127.5
            maps[i, y+start:y+start+nrow, x:x+w] = np.clip(color+.5, 0, 255).reshape(nrow, w, 3)
    # Periodic gutters for mip filtering at the inner seam.
    if vertical:
        maps[:,y:y+h,x-16:x]=maps[:,y:y+h,x:x+1]
        maps[:,y:y+h,x+w:x+w+16]=maps[:,y:y+h,x+w-1:x+w]
        maps[:,y-12:y,x-16:x+w+16]=maps[:,y+h-12:y+h,x-16:x+w+16]
        maps[:,y+h:y+h+12,x-16:x+w+16]=maps[:,y:y+12,x-16:x+w+16]
        return
    maps[:, y:y+h, x-16:x] = maps[:, y:y+h, x+w-16:x+w]
    maps[:, y:y+h, x+w:x+w+16] = maps[:, y:y+h, x:x+16]
    maps[:, y-12:y, x-16:x+w+16] = maps[:, y:y+1, x-16:x+w+16]
    maps[:, y+h:y+h+12, x-16:x+w+16] = maps[:, y+h-1:y+h, x-16:x+w+16]


def bridge(lower, upper):
    # Stitch rings of dissimilar lengths along the shorter available diagonal.
    l = u = 0
    while l+1 < len(lower) or u+1 < len(upper):
        a, b = lower[l], upper[u]
        if u+1 == len(upper) or (l+1 < len(lower) and
                np.linalg.norm(lower[l+1, :3]-b[:3]) < np.linalg.norm(upper[u+1, :3]-a[:3])):
            l += 1
            strips.append([a, b, lower[l]])
        else:
            u += 1
            strips.append([a, b, upper[u]])


def garment(comp, kind, lo, hi, heights, columns, box):
    assert keep[comp].all()
    keep[comp] = False
    src = old[comp]
    side = np.sign(src[:, :, 0].mean()) if kind != 'Waist' else 0
    name = kind + ('.R' if side > 0 else '.L' if side < 0 else '')
    # Intersect the surface with transverse planes. The chart centre follows
    # the A-pose sleeve, including the forearm's forward bend.
    y = np.array([lo, *heights, hi])
    e = np.unique(np.sort(np.concatenate([tri[comp][:, [k-1, k]] for k in range(3)]),axis=1),axis=0)
    a, b = weld[e[:, 0]], weld[e[:, 1]]
    centers = []
    for h in y:
        cross = (a[:, 1] < h) != (b[:, 1] < h)
        p, q = a[cross], b[cross]
        loop = p + (q-p)*((h-p[:, 1])/(q[:, 1]-p[:, 1]))[:, None]
        centers.append((loop.min(0)+loop.max(0))/2)
    centers = np.array(centers)
    theta = np.pi if side > 0 else (0 if side < 0 else -np.pi/2)
    def chart(t):
        x = t[..., 0]-np.interp(t[..., 1], y, centers[:, 0])
        z = t[..., 2]-np.interp(t[..., 1], y, centers[:, 2])
        u = np.mod((np.arctan2(z, x)-theta)/tau, 1)
        v = (hi-t[..., 1])/(hi-lo)
        return np.stack((u, v), -1), np.hypot(x, z)
    xy, radius = chart(src)
    seam = np.ptp(xy[:, :, 0], axis=1) > .5
    xy[:, :, 0] += seam[:, None] & (xy[:, :, 0] < .5)
    if kind == 'Waist':
        xy = np.stack((1-xy[...,1],xy[...,0]),axis=-1)
    bake(src, xy, radius, box)
    def place(t, u):
        v=(hi-t[:, 1])/(hi-lo)
        if kind == 'Waist':
            u,v=1-v,u
        t[:, 6] = box[0] + u*box[2]
        t[:, 7] = box[1] + v*box[3]
        return t
    def boundary(h, sign):
        r = rim(comp, h, sign)
        uv = chart(r)[0][:, 0]
        if np.diff(np.unwrap(uv*tau)).sum() < 0:
            r, uv = r[::-1], uv[::-1]
        k = np.argmin(np.abs(uv-np.round(uv)))
        r = np.roll(r, -k, axis=0)
        u = np.unwrap(np.roll(uv, -k), period=1.)
        u -= np.round(u[0])
        u[0] = 0
        return place(np.vstack((r, r[:1])), np.clip(np.r_[u, 1.], 0., 1.))
    # Project each column onto the actual triangle intersected by the ray.
    # One vertex per longitude, with more rows around load-bearing bends.
    rings = []
    angles = theta + np.arange(columns)*tau/columns
    rays = np.column_stack((np.cos(angles), np.sin(angles)))
    for row, h in enumerate(heights):
        m = (src[:, :, 1].min(1) <= h) & (src[:, :, 1].max(1) > h)
        face = src[m]
        edges = np.stack((face, np.roll(face, 1, axis=1)), axis=2)
        cuts = edges[(edges[:, :, 0, 1] <= h) != (edges[:, :, 1, 1] <= h)]
        p, q = cuts[:, 0], cuts[:, 1]
        segments = (p+(q-p)*((h-p[:, 1])/(q[:, 1]-p[:, 1]))[:, None]).reshape(-1, 2, 8)
        p, q = segments[:, 0], segments[:, 1]
        center = centers[row+1, [0, 2]]
        perp = rays[:, ::-1]*[-1, 1]
        offset = p[:, [0, 2]]-center
        step = q[:, [0, 2]]-p[:, [0, 2]]
        with np.errstate(divide='ignore', invalid='ignore'):
            mix = -(offset@perp.T)/(step@perp.T)
            depth = offset@rays.T + mix*(step@rays.T)
        depth = np.where((mix >= -1e-8) & (mix <= 1.00000001), depth, -1.)
        best = depth.argmax(0)
        assert np.all(depth.max(0) > 0), (name, h)
        ring = p[best]+(q-p)[best]*mix[best, np.arange(columns), None]
        ring[:, 1] = h
        rings.append(place(np.vstack((ring, ring[:1])), np.linspace(0, 1, columns+1)))
    bridge(boundary(lo, -1), rings[0])
    begin = len(quads)
    for lower, upper in zip(rings, rings[1:]):
        for k in range(columns):
            quads.append([lower[k], upper[k], upper[k+1], lower[k+1]])
    bridge(rings[-1], boundary(hi, 1))
    panels.append(dict(name=name, columns=columns, rows=len(rings), start=begin))
    print(name, len(comp), 'triangles replaced with', len(quads)-begin, 'quads', flush=True)


def rows(*spans):
    return np.concatenate([np.linspace(a, b, n, endpoint=False) for a,b,n in spans])


for lo, hi, part in [(.115, .899, 'Leg'), (1.069, 1.395, 'Sleeve')]:
    for comp in patches(lo, hi):
        x = weld[tri[comp], 0].mean()
        if part == 'Leg':
            levels = rows((.127,.214,9), (.214,.444,12), (.444,.657,18), (.657,.9,13))
            garment(comp, part, lo, hi, levels, 40, (2064, 16+1024*int(x>0), 832, 992))
        elif abs(x) > .3:
            levels = rows((1.08,1.111,3), (1.111,1.206,6), (1.206,1.396,16))
            garment(comp, part, lo, hi, levels, 32, (2928, 16+1024*int(x>0), 640, 670))



for comp in patches(.984,1.395):
    if abs(weld[tri[comp],0].mean()) < .1:
        levels = rows((.995,1.084,6),(1.084,1.194,10),(1.194,1.395,14))
        garment(comp,'Waist',.984,1.395,levels,80,(3600,16,480,1728))


def encode(image):
    buf = io.BytesIO()
    Image.fromarray(image).save(buf, 'JPEG', quality=92, subsampling=0, optimize=True)
    return buf.getvalue()


def clean_caps(t, q):
    # Work with shared geometric indices. A UV split is not a physical split.
    # Do not contract the authored grid or merge across thin opposing layers.
    points, ids = np.unique(t[:, :, :3].reshape(-1, 3), axis=0,return_inverse=True)
    f = ids.reshape(-1, 3)
    fixed = {tuple(p) for p in q[:, :, :3].reshape(-1, 3)}
    keep = np.array([tuple(p) in fixed for p in points])
    incident = [set() for p in points]
    for i, tri in enumerate(f):
        for j in tri:
            incident[j].add(i)
    edges = np.unique(np.sort(np.concatenate([f[:, [j-1,j]] for j in range(3)]),axis=1),axis=0)
    length = np.linalg.norm(points[edges[:, 0]]-points[edges[:, 1]],axis=1)
    active = np.ones(len(t),dtype=bool)
    for i in length.argsort():
        if length[i] >= .00115:
            break
        a,b = edges[i]
        if keep[a] or keep[b]:
            continue
        pair = incident[a] & incident[b]
        if len(pair)!=2:
            continue
        # Link condition: retain a manifold vertex fan and its orientation.
        neighbours = set(f[list(incident[a])].flat) & set(f[list(incident[b])].flat)
        if len(neighbours) != 4:
            continue
        update = list(incident[a] ^ incident[b])
        before = points[f[update]]
        mid = (points[a]+points[b])*.5
        after = before.copy()
        after[(f[update]==a)|(f[update]==b)]=mid
        def normals(p):
            return np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        if (np.sum(normals(before)*normals(after),axis=1)<=0).any():
            continue
        # Interpolate attributes on each UV island separately.
        pairs = {}
        for k in pair:
            va,vb=t[k,f[k]==a][0],t[k,f[k]==b][0]
            pairs[tuple(va[6:])] = pairs[tuple(vb[6:])] = (va+vb)*.5
        for k in update:
            j = np.flatnonzero((f[k]==a)|(f[k]==b))[0]
            p=t[k,j]
            p[:]=pairs.get(tuple(p[6:]),p)
            p[:3]=mid
            f[k,j]=a
        for k in pair:
            active[k]=False
            for j in f[k]:
                incident[j].discard(k)
        incident[a]=set(update)
        incident[b].clear()
        points[a]=mid
    print('Contracted', int((~active).sum()//2), 'short edges')
    return t[active]


def refine(t):
    # Long triangles in the groin and shoulder gussets used to span most of
    # a bend. Bisect them conformingly on both faces, including UV seams.
    # The ring boundary is fixed. Only the transition cloth is refined.
    fixed = {tuple(v) for v in np.asarray(quads)[:, :, :3].reshape(-1, 3)}
    for iteration in range(2):
        p=t[:,:,:3]
        mid=(p+np.roll(p,-1,axis=1))*.5
        d=np.linalg.norm(p-np.roll(p,-1,axis=1),axis=2)
        x,y=np.abs(mid[:,:,0]),mid[:,:,1]
        stretch=(((y>.90)&(y<.983))|((y>1.396)&(y<1.609)&(x>.14)))
        split=(d>.025)&stretch
        for i,j in zip(*np.where(split)):
            if tuple(p[i,j]) in fixed or tuple(p[i,(j+1)%3]) in fixed:
                split[i,j]=False
        result=[t[~split.any(1)]]
        count=split.sum(1)
        pieces=[]
        for i in np.flatnonzero(count):
            k = np.argmax(split[i] if count[i]==1 else ~split[i])
            a,b,c = t[i,[k,(k+1)%3,(k+2)%3]]
            ab,bc,ca=(a+b)*.5,(b+c)*.5,(c+a)*.5
            if count[i]==1:
                pieces.extend([[a,ab,c],[ab,b,c]])
            elif count[i]==2:
                pieces.append([ca,bc,c])
                if np.linalg.norm(a[:3]-bc[:3])<np.linalg.norm(b[:3]-ca[:3]):
                    pieces.extend([[a,b,bc],[a,bc,ca]])
                else:
                    pieces.extend([[a,b,ca],[ca,b,bc]])
            else:
                pieces.extend([[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]])
        if not pieces:
            break
        result.append(np.array(pieces))
        t=np.concatenate(result)
    return t



def make_file():
    q = np.array(quads)
    other = np.concatenate([old[keep], np.asarray(cut_faces), np.asarray(strips)])
    other=refine(clean_caps(other,q))
    # Some folded seams have old shading normals facing away from the
    # new surface. Repair just those corners, preserving fine hard edges.
    for patch in (other, q):
        pos=patch[:,:,:3]
        face=unit(np.cross(pos[:,1]-pos[:,0],pos[:,2]-pos[:,0]))
        if patch is q:
            back=unit(np.cross(pos[:,2]-pos[:,0],pos[:,3]-pos[:,0]))
            face=unit(face+back)
        n=patch[:,:,3:6]
        bad=np.sum(face*n.mean(1),axis=1)<.09
        n[bad]=unit(n[bad]+1.4*face[bad,None,:])
    all_corners = np.concatenate([other.reshape(-1, 8), q.reshape(-1, 8)])
    all_corners[:, 3:6] = unit(all_corners[:, 3:6])
    all_corners[:, 6:] /= atlas
    v, inverse = np.unique(all_corners.astype('<f4'), axis=0, return_inverse=True)
    original = inverse[:other.size//8].reshape(-1, 3)
    grid = inverse[other.size//8:].reshape(-1, 4)
    indices = np.concatenate([original, grid[:, [0, 1, 2]], grid[:, [0, 2, 3]]]).astype('<u4')
    points, welded = np.unique(v[:, :3], axis=0, return_inverse=True)
    t = welded[indices]
    edges = np.concatenate([t[:, [i-1, i]] for i in range(3)])
    assert (edges[:, 0] != edges[:, 1]).all(), 'collapsed edge'
    assert np.array_equal(np.unique(edges, axis=0), np.unique(edges[:, ::-1], axis=0))
    assert len(np.unique(edges, axis=0)) == len(edges), 'nonmanifold edge'
    print('Welded:', len(points), 'UV vertices:', len(v), 'triangles:', len(indices),
          'quads:', len(grid), 'original cap triangles before cleanup:', keep.sum())
    # OBJ shares geometric vertices through UV seams. Save a source model
    # with editable loops before the engine export splits and triangulates it.
    out = root / 'dist'
    out.mkdir(exist_ok=True)
    # Original UV islands replaced by the fabric panels no longer need
    # texture data. Keep the surrounding mip gutters on the cut edges.
    used=np.zeros((256,256),dtype=bool)
    for f in other[other[:,0,6]<2048]:
        xy=(f[:,6:]/8).astype(int)
        x0,y0=np.maximum(xy.min(0)-1,0)
        x1,y1=xy.max(0)+2
        used[y0:y1,x0:x1]=True
    unused=~used.repeat(8,0).repeat(8,1)
    maps[:,:,:2048][:,unused]=np.array([[48,37,32],[0,192,0],[128,128,255]])[:,None,:]
    jpg = [encode(m) for m in maps]
    obj = ['mtllib worker.mtl', 'o Worker']
    obj.extend('v %.9g %.9g %.9g' % tuple(p) for p in points)
    obj.extend('vt %.9g %.9g' % (p[6], 1-p[7]) for p in v)
    obj.extend('vn %.9g %.9g %.9g' % tuple(p) for p in v[:, 3:6])
    obj.extend(['usemtl Suit', 's 1'])
    for face in [*original, *grid]:
        obj.append('f '+' '.join(f'{welded[i]+1}/{i+1}/{i+1}' for i in face))
    with zipfile.ZipFile(out/'Worker-retopo-OBJ.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('worker.obj', '\n'.join(obj)+'\n')
        z.writestr('worker.mtl', 'newmtl Suit\nKd 1 1 1\nmap_Kd color.jpg\nnorm normal.jpg\n')
        for name, data in zip(['color', 'metal-rough', 'normal'], jpg):
            z.writestr(name+'.jpg', data)
        z.writestr('mesh.json', json.dumps({'panels':panels, 'firstQuad':len(original),
            'textures': {'baseColor':'color.jpg', 'normal':'normal.jpg',
            'metallic':'metal-rough.jpg B', 'roughness':'metal-rough.jpg G'}},indent=2))
    # rig-worker.mjs scales the source file to suit metres before skinning.
    coords = (v[:, :3]/1.78).astype('<f4')
    parts = [indices, coords, v[:, 6:], v[:, 3:6]]
    for i, part in enumerate(parts):
        accessor = g['accessors'][i]
        accessor['count'] = part.size if not i else len(part)
        values = part.reshape(accessor['count'], -1)
        accessor['min'], accessor['max'] = values.min(0).tolist(), values.max(0).tolist()
    binary = bytearray()
    for entry, data in zip(g['bufferViews'], [part.tobytes() for part in parts]+jpg, strict=True):
        entry['byteLength'] = len(data)
        entry['byteOffset'] = len(binary)
        binary.extend(data)
        binary.extend(b'\x00' * (-len(data) % 4))
    g['buffers'][0]['byteLength'] = len(binary)
    g['asset']['generator'] = 'Abyss Echo / tailored suit'
    mesh['extras'] = {'panels':panels, 'triangleBase':len(original), 'quadCount':len(grid)}
    meta = json.dumps(g, separators=(',', ':')).encode()
    meta += b' '*(-len(meta) % 4)
    head = struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(binary), len(meta), b'JSON')
    (art/'worker-retopo.glb').write_bytes(head+meta+struct.pack('<I4s',len(binary),b'BIN\0')+binary)


make_file()

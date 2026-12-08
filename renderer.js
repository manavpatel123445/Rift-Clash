import * as T from "./vendor/three.module.min.js";
// Use the scene's low-poly geometry, transforms, and cameras on machines without WebGL.
function software(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false }),
    templates = new WeakMap(),
    immutable = new WeakMap();
  const rgb = new T.Color(),
    normal = new T.Vector3(),
    sun = new T.Vector3(-0.55, 0.8, -0.34).normalize();
  const matrix = new T.Matrix4(),
    point = new T.Vector3(),
    cross = new T.Vector3(),
    work = new T.Vector3(),
    instance = new T.Matrix4();
  let viewport = [0, 0, 1, 1],
    ratio = 1;
  function template(geo) {
    if (templates.has(geo)) return templates.get(geo);
    let geo2 = geo;
    if (geo.type === "SphereGeometry") geo2 = new T.SphereGeometry(0.5, 8, 5);
    if (geo.type === "TorusGeometry") {
      let ps = [];
      for (let i = 0; i <= 48; i++) {
        let a = (i * Math.PI) / 24;
        ps.push(new T.Vector3(0.49 * Math.cos(a), 0.49 * Math.sin(a), 0));
      }
      let obj = { ps, lines: true };
      templates.set(geo, obj);
      return obj;
    }
    let pos = geo2.attributes.position,
      ps = [],
      tris = [];
    for (let i = 0; i < pos.count; i++)
      ps.push(new T.Vector3().fromBufferAttribute(pos, i));
    let indices = geo2.index?.array || ps.map((_, i) => i);
    for (let i = 0; i < indices.length; i += 3)
      tris.push([indices[i], indices[i + 1], indices[i + 2]]);
    let result = { ps, tris };
    templates.set(geo, result);
    return result;
  }
  function worldFaces(mesh, m) {
    const { ps, tris, lines } = template(mesh.geometry),
      world = ps.map((p,i) => {
        const v=p.clone();
        if(mesh.isSkinnedMesh)mesh.applyBoneTransform(i,v);
        return v.applyMatrix4(m);
      }),
      base = mesh.material.color,
      faces = [];
    if (lines)
      return [
        {
          world,
          lines: true,
          c: base.getStyle(),
          layer: world[0].y < 0.06 ? -1 : 0,
        },
      ];
    const ys = world.map((p) => p.y),
      floor = Math.max(...ys) < 0.04,
      distant = Math.hypot(m.elements[12], m.elements[14]) > 25,
      layer = distant ? -5 : floor ? -2 : 0;
    for (const ids of tris) {
      let [a, b, c] = ids.map((i) => world[i]);
      normal.copy(b).sub(a).cross(cross.copy(c).sub(a)).normalize();
      let dot = normal.dot(sun),
        factor = mesh.material.isMeshBasicMaterial
          ? 1
          : dot > 0.46
            ? 1.13
            : dot > -0.18
              ? 0.87
              : 0.61;
      const fill = rgb.copy(base).multiplyScalar(factor).getStyle();
      faces.push({ world: [a, b, c], c: fill, layer, normal: normal.clone() });
    }
    return faces;
  }
  function clipNear(ps) {
    const out = [];
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i],
        b = ps[(i + 1) % ps.length],
        ain = a.z < -0.22,
        bin = b.z < -0.22;
      if (ain) out.push(a);
      if (ain !== bin) out.push(a.clone().lerp(b, (-0.22 - a.z) / (b.z - a.z)));
    }
    return out;
  }
  return {
    setPixelRatio(v) {
      ratio = Math.min(1, v);
    },
    setScissorTest() {},
    setScissor() {},
    setSize(w, h) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    },
    setViewport(...v) {
      viewport = v;
    },
    renderLists: { dispose() {} },
    render(scene, cam) {
      const [left, bottom, w, h] = viewport,
        top = canvas.height / ratio - bottom - h,
        half = w / 2,
        mid = h / 2,
        focal = mid / Math.tan((cam.fov * Math.PI) / 360),
        polys = [];
      scene.updateMatrixWorld();
      cam.updateMatrixWorld();
      ctx.save();
      ctx.scale(ratio, ratio);
      ctx.translate(left, top);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#746895");
      sky.addColorStop(0.52, "#d6abc7");
      sky.addColorStop(1, "#b4a5bd");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const project = (p) => [
        half - (p.x * focal) / p.z,
        mid + (p.y * focal) / p.z,
      ];
      function addFace(face) {
        const ps = face.world;
        if (
          face.normal &&
          face.normal.dot(work.copy(cam.position).sub(ps[0])) <= 0
        )
          return;
        if (face.lines) {
          let points = ps.map((p) =>
            p.clone().applyMatrix4(cam.matrixWorldInverse),
          );
          for (let i = 1; i < points.length; i++) {
            let a = points[i - 1],
              b = points[i];
            if (a.z >= -0.22 || b.z >= -0.22) continue;
            polys.push({
              screen: [project(a), project(b)],
              z: (a.z + b.z) / 2,
              c: face.c,
              layer: face.layer,
              lines: true,
            });
          }
          return;
        }
        let cv = ps.map((p) => p.clone().applyMatrix4(cam.matrixWorldInverse));
        if (cv.some((p) => p.z >= -0.22)) cv = clipNear(cv);
        if (cv.length < 3) return;
        const screen = cv.map(project);
        if (
          screen.every(([x]) => x < 0) ||
          screen.every(([x]) => x > w) ||
          screen.every(([, y]) => y < 0) ||
          screen.every(([, y]) => y > h)
        )
          return;
        polys.push({
          screen,
          z: cv.reduce((a, p) => a + p.z, 0) / cv.length,
          c: face.c,
          layer: face.layer,
        });
      }
      scene.traverseVisible((mesh) => {
        if (mesh.isPoints) {
          const pos = mesh.geometry.attributes.position;
          for (let n = 0; n < pos.count; n += 2) {
            point
              .fromBufferAttribute(pos, n)
              .applyMatrix4(mesh.matrixWorld)
              .applyMatrix4(cam.matrixWorldInverse);
            if (point.z < -0.3) {
              let r = Math.max(1, (0.03 * focal) / -point.z);
              polys.push({
                screen: [project(point)],
                z: point.z,
                c: mesh.material.color.getStyle(),
                layer: 0,
                r,
              });
            }
          }
          return;
        }
        if (!mesh.isMesh) return;
        if (mesh.isInstancedMesh) {
          let faces = immutable.get(mesh);
          if (!faces) {
            faces = [];
            for (let i = 0; i < mesh.count; i++) {
              mesh.getMatrixAt(i, instance);
              faces.push(
                ...worldFaces(
                  mesh,
                  matrix.multiplyMatrices(mesh.matrixWorld, instance),
                ),
              );
            }
            immutable.set(mesh, faces);
          }
          faces.forEach(addFace);
        } else worldFaces(mesh, mesh.matrixWorld).forEach(addFace);
      });
      polys.sort((a, b) => a.layer - b.layer || a.z - b.z);
      for (const p of polys) {
        let s = p.screen;
        ctx.fillStyle = p.c;
        ctx.strokeStyle = p.c;
        if (p.r) {
          ctx.fillRect(s[0][0], s[0][1], p.r * 2, p.r * 2);
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(...s[0]);
        for (let i = 1; i < s.length; i++) ctx.lineTo(...s[i]);
        if (p.lines) {
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.closePath();
          ctx.lineWidth = 0.48;
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  };
}
export function createRenderer(canvas) {
  const options = {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  };
  const context =
    canvas.getContext("webgl2", options) || canvas.getContext("webgl", options);
  return context
    ? new T.WebGLRenderer({ canvas, context, ...options })
    : software(canvas);
}

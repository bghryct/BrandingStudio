/**
 * A flat printed board standing upright: the stand-in for formats without a dedicated model yet
 * (social posts, posters, roll-ups, flyers). Each surface becomes a thin board, side by side.
 */
import { BoxGeometry, Color, Group, MeshStandardMaterial } from 'three';
import { mm } from '../../products/geom';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';

export function buildFlat(input: ModelInput): ProductModel {
  const bag = new Bag();
  const group = new Group();
  const surfaces = input.dieline.surfaces;
  const mats = new Map<string, ReturnType<typeof printMaterial>>();
  const T = mm(2);
  let x = 0;
  const widths = surfaces.map((s) => s.w);
  const total = widths.reduce((a, b) => a + b, 0) + mm(40) * (surfaces.length - 1);
  surfaces.forEach((s) => {
    const box = bleedBox(s);
    const W = s.w, H = s.h;
    const geo = grid(W, H, 2, 2, (u, v) => ({ x: (u - 0.5) * W, y: (0.5 - v) * H, z: T / 2 + mm(0.05), uv: surfaceUV(box, u * W, v * H) }));
    const mat = printMaterial({ bumpScale: 0.3 });
    mats.set(s.id, mat);
    const board = new Group();
    bag.mesh(geo, mat, board);
    const edge = new MeshStandardMaterial({ color: new Color('#f2f1ee'), roughness: 0.8 });
    bag.add(edge);
    bag.mesh(new BoxGeometry(W, H, T), edge, board);
    board.position.set(-total / 2 + x + W / 2, H / 2, 0);
    x += W + mm(40);
    group.add(board);
  });
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      for (const s of surfaces) {
        const m = mats.get(s.id)!;
        const c = compose({ art: tex[s.id]?.art ?? null, masks: tex[s.id]?.masks ?? {}, base: '#ffffff', roughness: 0.7, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(s).w, anisotropy: input.anisotropy });
        bag.setComposite(s.id, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

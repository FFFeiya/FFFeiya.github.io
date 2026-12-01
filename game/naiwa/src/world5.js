// 剧情第 5 段「开道」的景物：起点的服务区、进城牌、终点的儿童医院急诊、路口拦住横向车的锥桶。
// world.js 在搭静态场景时调 build()，每帧调 update()。只读模拟。
import * as THREE from 'three';
import { COL } from './viewconfig.js';
import { hookRear } from './cockpit5.js';
import { buildEscort, rail5, feiCarGeom } from './scenery5.js';

export class World5 {
  constructor(world, level, view) { this.view = view; this.w = world; this.level = level;
    this.mark = new THREE.Mesh(feiCarGeom(CONFIG.carLen, CONFIG.carW),   // 老费的标记和警车上多出来的部件
       world.ink.material({ obj: 901, clip: true })); this.mark.frustumCulled = false; this.mark.visible = false; world.scene.add(this.mark);
  }

  build(kit) {
    buildEscort(this.w, this.level, kit.G, kit, this);
    const D = this.w; for (const g of this.cross || []) D.scene.remove(g.g);
    this.cross = [];   // 路口两边被拦下来的横向车（开道以后规则里路口没有横向车，这几辆停着等）
    for (const [i, it] of kit.G.W.inters.entries()) for (const s of [-1, 1]) { const g = D.factory.make('car'); g.position.set(s * (D.RH + 7.4), 0, -(it.z + (s > 0 ? 4.2 : 9.8))); g.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.userData.body.material.uniforms.uPaint.value = COL['car' + ((i * 2 + (s > 0)) % 6)]; D.scene.add(g); this.cross.push({ g, z: it.z }); }
  }
  setLate(b) {
    if (this.late) { this.w.scene.remove(this.late); this.late.geometry.dispose(); }
    this.late = new THREE.Mesh(b.build(), this.w.ink.material({ obj: 1, clip: true })); this.late.frustumCulled = false; this.w.scene.add(this.late);
  }

  // 开道的警车是老费
  update(G, camZ, pv) {
    const on = !!G.escort && G.escort.st === 'lead'; this.late.visible = on;
    for (const c of this.cross) c.g.visible = on && c.z > camZ - 30 && c.z < camZ + 260;
    const u = G.escort && G.escort.u, fin = G.cars[0].finished && u;
    if (!this.park) { this.park = this.w.factory.make('police'); this.park.userData.body.material.uniforms.uPaint.value = COL.police; this.w.scene.add(this.park); }
    this.park.visible = !!fin;
    if (fin) {   // 到了以后：警车开进医院门口的空地停下（只是画面，规则这时已经停了）
      const k = Math.min(1, this.view.arriveClock / 2.4), s = k * k * (3 - 2 * k), x = this.w.X(u.x), z = u.z, X = 14.8, Zp = Math.min(CONFIG.trackLen + 40, pv.z + 3);   // 停在玩家右前方：卡片挡不住的地方
      this.park.position.set(x + (X - x) * s, 0, -(z + (Zp - z) * Math.sqrt(s))); this.park.rotation.set(0, -0.75 * s, 0);
      for (const [i, l] of this.park.userData.lamps.entries()) l.material.uniforms.uPaint.value = i ? COL.barBlue : COL.barRed;
      this.mark.visible = true; this.mark.position.set(this.park.position.x, 2.05, this.park.position.z); this.mark.rotation.y = this.park.rotation.y; return;
    }
    this.mark.rotation.y = 0;
    this.mark.visible = !!u && u.z > camZ - 30 && u.z < camZ + 300;
    if (this.mark.visible) this.mark.position.set(this.w.X(u.x), 2.05, -u.z);
  }
}

// 高速边的高杆牌：第几块 → [大字, 小字]，一块一句、公里数照实际路程（市区从 2400 米起，医院在 4600 米）。底色按块轮换：黄白是广告，蓝绿是指路
const ADS5 = [
  ['出服务区', '系好安全带'],       // 117 米
  ['退热贴', '市区药店有售'], ['进城', '前方 2 公里'],          // 351
  ['儿童医院', '前方 4 公里'], ['蛙蛙汽修', '撞了也能修'],      // 585
  ['奶粉', '罐子可以退'], ['市区', '1.6 公里'],                 // 819
  ['儿童医院', '3.5 公里'], ['速通驾校', '一次过'],             // 1053
  ['长途大巴', '比你快'], ['市区', '1.1 公里'],                 // 1287
  ['儿童医院', '3 公里'], ['母婴用品', '进城第一家'],           // 1521
  ['儿童座椅', '抱着不算'], ['市区', '650 米'],                 // 1755
  ['儿童医院', '2.6 公里'], ['面馆', '急诊对面'],               // 1989
  ['停车场', '急诊旁 5 元'], ['急诊', '2.4 公里'],              // 2223
];

export const WORLD = {
  rail: rail5(),
  adText: (n) => ADS5[n],
  cockpit: hookRear,   // 后座的家长和孩子
  noBldg: (s, a, b) => s > 0 && b > CONFIG.trackLen + 5,   // 医院院子里不放楼
  init(world, view) { world.deco = new World5(world, world.level, view); },
  build(world, G, kit) { world.deco.build(kit); },
  // 到终点以后：开道的警车换成上面那辆画；右边几条道里的车流不画（玩家的车还要往前滑一段，会和它们叠在一起；前面那辆白色大货车在卡片后面就是一块白方块）
  skipTraf(world, o) { return o.z > CONFIG.trackLen + 106 || !!world.escHide && (!!o.esc || (o.kind !== 'onc' && o.z > CONFIG.trackLen - 25 && o.z < CONFIG.trackLen + 90)); },
  update(world, G, camZ, pv) { world.escHide = !!G.cars[0].finished; world.deco.update(G, camZ, pv); },
};

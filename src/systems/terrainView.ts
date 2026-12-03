import Phaser from 'phaser';
import { GY, H, W } from '../config';
import type { Terrain, Vertex } from './terrain';

/** Multiply two 0xRRGGBB colours (what a tint does to a texture colour). */
function mul(a: number, b: number): number {
  const ch = (s: number): number => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const LIP = 0xa06078; // the same colours as the lip of ground.png
const LIP_DARK = 0x683a5a;
const MARGIN = 8; // the ground is drawn this far past each screen edge so camera shake never shows its end

/**
 * Draws the terrain (Phase 7.6): a tiled dirt texture clipped by a polygon that follows the ground line, a two-pixel lip along
 * the surface, and a darker band under it. The ground rides the camera shake with the hexapod, like the flat ground did. The
 * polygon is rebuilt every frame from the terrain's vertices, snapped to whole pixels in pixel-perfect mode, so slopes stay
 * crisp and angular.
 */
export class TerrainView {
  private readonly body: Phaser.GameObjects.TileSprite;
  private readonly maskShape: Phaser.GameObjects.Graphics;
  private readonly lip: Phaser.GameObjects.Graphics;
  private readonly lipCol: number;
  private readonly lipDark: number;
  /** The surface in screen coordinates, left to right, as drawn this frame. */
  surface: Vertex[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly terrain: Terrain,
    tint: number,
  ) {
    const top = GY - this.terrain.profile.rise - 10;
    this.body = scene.add.tileSprite(-MARGIN, top, W + MARGIN * 2, H - top + MARGIN, 'terrain').setOrigin(0).setDepth(3).setTint(tint);
    this.maskShape = scene.make.graphics({}, false);
    this.body.setMask(this.maskShape.createGeometryMask());
    this.lip = scene.add.graphics().setDepth(3.1);
    this.lipCol = mul(LIP, tint);
    this.lipDark = mul(LIP_DARK, tint);
  }

  /** The texture layer, so the ScrollSystem can scroll it with the rest of the ground. */
  get tile(): Phaser.GameObjects.TileSprite {
    return this.body;
  }

  /** Rebuild the ground line for the current scroll distance. */
  update(distance: number, snap: boolean): void {
    const raw = this.terrain.vertices(distance - MARGIN, distance + W + MARGIN);
    const pts = raw.map((v) => ({ x: snap ? Math.round(v.x - distance) : v.x - distance, y: GY + (snap ? Math.round(v.y) : v.y) }));
    this.surface = pts;

    const m = this.maskShape;
    m.clear().fillStyle(0xffffff, 1);
    m.beginPath();
    m.moveTo(pts[0].x, H + MARGIN * 2);
    for (const p of pts) m.lineTo(p.x, p.y);
    m.lineTo(pts[pts.length - 1].x, H + MARGIN * 2);
    m.closePath();
    m.fillPath();

    const l = this.lip;
    l.clear();
    l.lineStyle(2, this.lipCol, 1).beginPath().moveTo(pts[0].x, pts[0].y + 1);
    for (const p of pts) l.lineTo(p.x, p.y + 1);
    l.strokePath();
    l.lineStyle(2, this.lipDark, 1).beginPath().moveTo(pts[0].x, pts[0].y + 3);
    for (const p of pts) l.lineTo(p.x, p.y + 3);
    l.strokePath();
  }

  destroy(): void {
    this.body.clearMask(true);
    this.body.destroy();
    this.lip.destroy();
  }
}

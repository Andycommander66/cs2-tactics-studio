export class CameraController {
  /** Pan center in stage-world pixels */
  public cx = 512;
  public cy = 512;
  /** Zoom multiplier where 1 = fit stage inside viewport */
  public zoom = 1;
  /** Target values for smooth damping (POV follow / reset) */
  private targetCx = 512;
  private targetCy = 512;
  private targetZoom = 1;
  private dampingActive = false;

  public minZoom = 0.55;
  public maxZoom = 6.5;

  public reset(stageWidth: number, stageHeight: number, instant = false): void {
    this.targetCx = stageWidth / 2;
    this.targetCy = stageHeight / 2;
    this.targetZoom = 1;
    if (instant) {
      this.cx = this.targetCx;
      this.cy = this.targetCy;
      this.zoom = this.targetZoom;
      this.dampingActive = false;
    } else {
      this.dampingActive = true;
    }
  }

  public followPoint(sx: number, sy: number, zoomBoost = 2.1): void {
    this.targetCx = sx;
    this.targetCy = sy;
    this.targetZoom = Math.max(this.zoom, zoomBoost);
    this.dampingActive = true;
  }

  public step(dtSec: number): boolean {
    if (!this.dampingActive) return false;
    const t = 1 - Math.exp(-12 * Math.min(dtSec, 0.1));
    this.cx += (this.targetCx - this.cx) * t;
    this.cy += (this.targetCy - this.cy) * t;
    this.zoom += (this.targetZoom - this.zoom) * t;
    if (
      Math.abs(this.cx - this.targetCx) < 0.15 &&
      Math.abs(this.cy - this.targetCy) < 0.15 &&
      Math.abs(this.zoom - this.targetZoom) < 0.002
    ) {
      this.cx = this.targetCx;
      this.cy = this.targetCy;
      this.zoom = this.targetZoom;
      this.dampingActive = false;
    }
    return true;
  }

  /**
   * Computes pixel scale (screen CSS px per stage-world px) and canvas transform matrix params.
   */
  public getTransform(
    viewportW: number,
    viewportH: number,
    stageW: number,
    stageH: number,
    padding = 24
  ): { scale: number; tx: number; ty: number } {
    const baseScale = Math.min(
      Math.max(0.05, (viewportW - padding * 2) / stageW),
      Math.max(0.05, (viewportH - padding * 2) / stageH)
    );
    const scale = baseScale * this.zoom;
    const tx = viewportW / 2 - this.cx * scale;
    const ty = viewportH / 2 - this.cy * scale;
    return { scale, tx, ty };
  }

  public screenToStage(
    screenX: number,
    screenY: number,
    viewportW: number,
    viewportH: number,
    stageW: number,
    stageH: number
  ): [number, number] {
    const { scale, tx, ty } = this.getTransform(viewportW, viewportH, stageW, stageH);
    return [(screenX - tx) / scale, (screenY - ty) / scale];
  }

  public zoomAtScreenPoint(
    factor: number,
    screenX: number,
    screenY: number,
    viewportW: number,
    viewportH: number,
    stageW: number,
    stageH: number
  ): void {
    this.dampingActive = false;
    const [beforeX, beforeY] = this.screenToStage(
      screenX,
      screenY,
      viewportW,
      viewportH,
      stageW,
      stageH
    );
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    const { scale } = this.getTransform(viewportW, viewportH, stageW, stageH);
    this.cx = beforeX - (screenX - viewportW / 2) / scale;
    this.cy = beforeY - (screenY - viewportH / 2) / scale;
    this.targetCx = this.cx;
    this.targetCy = this.cy;
    this.targetZoom = this.zoom;
  }

  public panByScreenDelta(
    dx: number,
    dy: number,
    viewportW: number,
    viewportH: number,
    stageW: number,
    stageH: number
  ): void {
    this.dampingActive = false;
    const { scale } = this.getTransform(viewportW, viewportH, stageW, stageH);
    this.cx -= dx / scale;
    this.cy -= dy / scale;
    this.targetCx = this.cx;
    this.targetCy = this.cy;
  }
}

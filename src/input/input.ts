import type { Game } from '../game/game';

export interface InputHost {
  game(): Game | null;
  togglePause(): void;
  toggleSpeed(): void;
  /** Escape / B: close whatever is open. Returns true if something was closed. */
  back(): boolean;
  /** True when a menu screen is up and the playfield should ignore input. */
  blocked(): boolean;
  /** Move between the buttons of whatever menu is up, or press the one in focus. */
  menu(dir: 'l' | 'r' | 'u' | 'd' | 'ok'): void;
}

interface Ptr {
  x: number;
  y: number;
  sx: number;
  sy: number;
  moved: boolean;
  type: string;
}

/** Mouse, touch, keyboard and gamepad, all turned into the same handful of game actions. */
export class Input {
  private readonly ptrs = new Map<number, Ptr>();
  private pinch = 0;
  private padPrev: boolean[] = [];
  private axisHeld = 0;
  private axisDir = '';
  lastPointer = 'mouse';

  constructor(private readonly el: HTMLElement, private readonly host: InputHost) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.ptrs.delete(e.pointerId));
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') {
        const g = this.host.game();
        if (g) g.sel.hoverPad = -1;
      }
    });
    el.addEventListener('wheel', (e) => {
      const g = this.host.game();
      if (!g || this.host.blocked()) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      g.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0016));
    }, { passive: false });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.host.game()?.deselect();
    });
    window.addEventListener('keydown', (e) => this.key(e));
  }

  private pos(e: PointerEvent): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent): void {
    if (this.host.blocked()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.lastPointer = e.pointerType;
    const p = this.pos(e);
    this.ptrs.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, type: e.pointerType });
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      a.moved = b.moved = true;
    }
    this.host.game()?.hover(p.x, p.y);
  }

  private move(e: PointerEvent): void {
    const g = this.host.game();
    if (!g || this.host.blocked()) return;
    const p = this.pos(e);
    const q = this.ptrs.get(e.pointerId);
    if (!q) {
      if (e.pointerType === 'mouse') g.hover(p.x, p.y);
      return;
    }
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    q.x = p.x;
    q.y = p.y;
    if (this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch > 0 && d > 0) g.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.pinch);
      this.pinch = d;
      g.panBy(dx / 2, dy / 2);
      return;
    }
    if (!q.moved && Math.hypot(p.x - q.sx, p.y - q.sy) > (q.type === 'mouse' ? 6 : 12)) q.moved = true;
    if (q.moved && g.zoomed) g.panBy(dx, dy);
    g.hover(p.x, p.y);
  }

  private up(e: PointerEvent): void {
    const q = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    if (this.ptrs.size < 2) this.pinch = 0;
    const g = this.host.game();
    if (!q || !g || this.host.blocked()) return;
    if (!q.moved || !g.zoomed) {
      if (Math.hypot(q.x - q.sx, q.y - q.sy) < 24) g.tap(q.x, q.y);
    }
    if (q.type !== 'mouse') g.sel.hoverPad = -1;
  }

  private key(e: KeyboardEvent): void {
    if (e.repeat && !e.key.startsWith('Arrow')) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const g = this.host.game();
    const k = e.key;
    if (k === 'Escape') {
      if (!this.host.back()) this.host.togglePause();
      e.preventDefault();
      return;
    }
    if (this.host.blocked()) {
      const dir = k === 'ArrowLeft' ? 'l' : k === 'ArrowRight' ? 'r' : k === 'ArrowUp' ? 'u' : k === 'ArrowDown' ? 'd' : '';
      if (dir) {
        this.host.menu(dir);
        e.preventDefault();
      } else if (k === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) this.host.menu('ok');
      return;
    }
    if (!g) return;
    if (k >= '1' && k <= '4') g.pickKind(Number(k) - 1);
    else if (k === ' ') {
      g.callWave();
      e.preventDefault();
    } else if (k === 'u' || k === 'U') g.upgrade();
    else if (k === 'x' || k === 'X' || k === 'Delete' || k === 'Backspace') g.sell();
    else if (k === 'r' || k === 'R') g.startRally();
    else if (k === 'q' || k === 'Q') g.armSpell('ember');
    else if (k === 'w' || k === 'W') g.armSpell('watch');
    else if (k === 'e' || k === 'E') g.usePower();
    else if (k === 'p' || k === 'P') this.host.togglePause();
    else if (k === 'f' || k === 'F') this.host.toggleSpeed();
    else if (k === 'ArrowLeft') g.stepPad(-1, 0);
    else if (k === 'ArrowRight') g.stepPad(1, 0);
    else if (k === 'ArrowUp') g.stepPad(0, -1);
    else if (k === 'ArrowDown') g.stepPad(0, 1);
    else if (k === 'Enter') {
      // with a pad open, Enter builds the previewed tower; with a tower open it upgrades
      if (g.sel.pad >= 0 && g.preview) g.build(g.preview);
      else if (g.sel.tower) g.upgrade();
    } else return;
    if (k.startsWith('Arrow')) e.preventDefault();
  }

  /** Gamepad: call once a frame. */
  poll(dt: number): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    for (const p of pads) if (p && p.connected) {
      gp = p;
      break;
    }
    if (!gp) return;
    const pressed = gp.buttons.map((b) => b.pressed);
    const hit = (i: number): boolean => !!pressed[i] && !this.padPrev[i];
    const g = this.host.game();
    if (hit(9)) this.host.togglePause();
    if (hit(1)) {
      if (!this.host.back()) g?.deselect();
    }
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    let dir: '' | 'l' | 'r' | 'u' | 'd' = '';
    if (pressed[14] || ax < -0.55) dir = 'l';
    else if (pressed[15] || ax > 0.55) dir = 'r';
    else if (pressed[12] || ay < -0.55) dir = 'u';
    else if (pressed[13] || ay > 0.55) dir = 'd';
    if (this.host.blocked()) {
      if (dir !== this.axisDir) {
        this.axisDir = dir;
        if (dir) this.host.menu(dir);
      }
      if (hit(0)) this.host.menu('ok');
    } else if (g) {
      if (g.sel.spell) {
        // steer the spell marker with the stick
        const s = g.sel;
        const sp = (900 * dt) / g.r.cam.zoom;
        s.pointerX += ax * sp;
        s.pointerY += ay * sp;
        const sc = g.r.toScreen(s.pointerX, s.pointerY);
        g.hover(sc.x, sc.y);
        if (hit(0)) g.tap(sc.x, sc.y);
      } else {
        if (dir !== this.axisDir) {
          this.axisDir = dir;
          this.axisHeld = 0;
          if (dir) this.nav(g, dir);
        } else if (dir) {
          this.axisHeld += dt;
          if (this.axisHeld > 0.32) {
            this.axisHeld = 0.2;
            this.nav(g, dir);
          }
        }
        if (hit(0)) {
          if (g.sel.pad >= 0) g.build(g.preview ?? 'archer');
          else if (g.sel.tower) g.upgrade();
          else g.stepPad(1, 0);
        }
        if (hit(2)) g.sell();
        if (hit(3)) {
          if (g.sel.tower && g.sel.tower.kind === 'guard') {
            g.startRally();
          } else g.callWave();
        }
      }
      if (hit(4)) g.armSpell('ember');
      if (hit(5)) g.armSpell('watch');
      if (hit(6)) g.usePower();
      if (hit(7)) this.host.toggleSpeed();
      const rx = gp.axes[2] ?? 0;
      const ry = gp.axes[3] ?? 0;
      if (Math.abs(rx) + Math.abs(ry) > 0.25) g.panBy(-rx * 600 * dt, -ry * 600 * dt);
    }
    this.padPrev = pressed;
  }

  private nav(g: Game, dir: string): void {
    if (g.sel.pad >= 0 && (dir === 'l' || dir === 'r')) {
      // cycle the build options
      const order = ['archer', 'guard', 'storm', 'bombard'] as const;
      const i = g.preview ? order.indexOf(g.preview) : -1;
      const n = (i + (dir === 'r' ? 1 : order.length - 1) + (i < 0 && dir === 'l' ? 1 : 0)) % order.length;
      g.preview = order[n];
      g.sel.ghost = g.preview;
      return;
    }
    g.stepPad(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0);
  }
}

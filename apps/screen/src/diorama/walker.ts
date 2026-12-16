/**
 * Moves a Drifter along the routes of a zone.
 *
 * Steering is screen-relative, like a phone joystick: push right and the Drifter walks
 * whichever way along its path goes right on screen. At a place where several routes
 * meet, the route that best matches the push is taken. `goTo` walks there on its own
 * (tours, bots, "walk me there").
 */
import * as THREE from 'three';
import { along, isExit, type Route } from './routes';

const SPEED = 2.3; // metres per second
const MAX_LEG = 4.2; // seconds: long painted routes are walked faster, so no step drags on
/** Walking pace on a route: a stroll on short ones, a brisk glide on long ones. */
const pace = (r: Route) => Math.max(SPEED, r.length / (isExit(r.a) || isExit(r.b) ? MAX_LEG * 0.6 : MAX_LEG));
const TURN_MIN = 0.22; // how well a push must match a route to take it
/** a closed way out is never walked closer than this (metres) */
const SHY = 0.9;
const HEADING = 3;
const METRE = 1e-4; // in route planning a metre is worth almost nothing next to a step // metres ahead used to judge which way a route is going

export class Walker {
  /** the node the Drifter stands on, or null between nodes */
  node: string | null;
  route: Route | null = null;
  s = 0;
  readonly position = new THREE.Vector3();
  /** +1 facing right on screen, −1 left */
  facing = 1;
  moving = false;
  /** +1 walking from route.a to route.b, −1 back, 0 undecided */
  private heading = 0;
  private plan: { route: Route; forward: boolean }[] = [];
  /** ways out of the painting that steering may not take (auto-walks still may) */
  blocked: (node: string) => boolean = () => false;
  /** places where steering stops by itself: the glowing ones you can play at */
  sticky: (node: string) => boolean = () => false;
  /** standing on a sticky place: stay until the push is let go */
  private hold = false;
  /** a push was given since the last stop (letting go then settles on the nearest place) */
  private steered = false;
  /** just placed (a new turn, or arriving through a way out): not yet updated */
  private fresh = true;
  private tmp = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(
    private routes: Route[],
    start: string,
    private nodeAt: (id: string) => THREE.Vector3,
  ) {
    this.node = start;
    this.position.copy(nodeAt(start));
  }

  /** Routes leaving a node, each with the direction it leaves in. */
  private exits(node: string) {
    return this.routes
      .filter((r) => r.a === node || r.b === node)
      .map((r) => {
        const forward = r.a === node;
        // judge a route by where it leads (its far end), not by its first wiggle:
        // pushing towards the bridge takes the route to the bridge
        const p0 = along(r, forward ? 0 : r.length);
        const p1 = along(r, forward ? r.length : 0);
        return { route: r, forward, p0, p1 };
      });
  }

  /** Screen direction of a world segment (corrected for the screen's aspect). */
  private screenDir(a: THREE.Vector3, b: THREE.Vector3, cam: THREE.Camera) {
    const pa = a.clone().project(cam);
    const pb = b.clone().project(cam);
    const aspect = (cam as THREE.PerspectiveCamera).aspect ?? 1;
    return new THREE.Vector2((pb.x - pa.x) * aspect, pb.y - pa.y).normalize();
  }

  /**
   * Walk to a node by the fewest steps, as the rules count range (ties: fewest metres).
   * Returns false if there is no way.
   */
  goTo(target: string | string[]): boolean {
    const targets = new Set(Array.isArray(target) ? target : [target]);
    const startNodes: { node: string; cost: number; path: { route: Route; forward: boolean }[] }[] = [];
    if (this.node) startNodes.push({ node: this.node, cost: 0, path: [] });
    else if (this.route) {
      const r = this.route;
      startNodes.push({ node: r.a, cost: this.s * METRE, path: [{ route: r, forward: false }] });
      startNodes.push({ node: r.b, cost: (r.length - this.s) * METRE, path: [{ route: r, forward: true }] });
    }
    const best = new Map<string, number>();
    const queue = [...startNodes];
    let found: (typeof queue)[number] | null = null;
    while (queue.length) {
      queue.sort((x, y) => x.cost - y.cost);
      const cur = queue.shift()!;
      if ((best.get(cur.node) ?? Infinity) <= cur.cost) continue;
      best.set(cur.node, cur.cost);
      if (targets.has(cur.node)) {
        found = cur;
        break;
      }
      for (const r of this.routes) {
        if (r.a !== cur.node && r.b !== cur.node) continue;
        const forward = r.a === cur.node;
        queue.push({ node: forward ? r.b : r.a, cost: cur.cost + 1 + r.length * METRE, path: [...cur.path, { route: r, forward }] });
      }
    }
    if (!found) return false;
    this.plan = found.path;
    if (this.route && this.plan.length) {
      // already on the first route: just head the right way
      this.plan[0] = { route: this.route, forward: this.plan[0].forward };
      this.node = null;
    }
    return true;
  }

  /** The place (not an exit) the Drifter is at or nearest to along its route. */
  place(): string | null {
    if (this.node && !this.node.startsWith('exit:')) return this.node;
    const r = this.route;
    if (!r) return null;
    const ends = [r.a, r.b].filter((n) => !n.startsWith('exit:'));
    if (ends.length < 2) return ends[0] ?? null;
    return this.s < r.length / 2 ? r.a : r.b;
  }

  get autoWalking() {
    return this.plan.length > 0;
  }

  stop() {
    this.plan = [];
  }

  /** Advance by dt seconds. `push` is the joystick (screen x right, y up), length 0..1 (up to 2 when running). */
  update(dt: number, push: THREE.Vector2, cam: THREE.Camera): string | null {
    let arrived: string | null = null;
    // arriving in a new painting while still pushing: pause there, so one long push never
    // carries you through realm after realm (let go and push again to walk on)
    if (this.fresh) {
      this.fresh = false;
      if (this.node && push.lengthSq() > 0.04) this.hold = true;
    }
    let speed = 0; // signed metres per second along the current route
    if (this.plan.length) {
      const step = this.plan[0];
      if (this.node) {
        this.route = step.route;
        this.s = step.forward ? 0 : step.route.length;
        this.node = null;
      }
      speed = (step.forward ? 1 : -1) * pace(step.route);
    } else if (push.lengthSq() > 0.04 && !this.hold) {
      this.steered = true;
      if (this.node) {
        const choice = this.exits(this.node)
          .filter((e) => !this.blocked(e.forward ? e.route.b : e.route.a))
          .map((e) => ({ ...e, score: this.screenDir(e.p0, e.p1, cam).dot(push.clone().normalize()) }))
          .sort((x, y) => y.score - x.score)[0];
        if (choice && choice.score > TURN_MIN) {
          this.route = choice.route;
          this.s = choice.forward ? 0 : choice.route.length;
          this.heading = choice.forward ? 1 : -1;
          this.node = null;
        }
      }
      if (this.route) {
        // keep going the way you are going unless the push clearly points back
        const r = this.route;
        const p = along(r, this.s, this.tmp);
        const fwd = this.screenDir(p, along(r, this.s + HEADING), cam);
        const back = this.screenDir(p, along(r, this.s - HEADING), cam);
        const n = push.clone().normalize();
        if (this.heading === 0) this.heading = n.dot(fwd) >= n.dot(back) ? 1 : -1;
        const keep = this.heading > 0 ? fwd : back;
        const turn = this.heading > 0 ? back : fwd;
        if (n.dot(turn) > 0.55 && n.dot(turn) > n.dot(keep) + 0.3) this.heading = -this.heading;
        speed = this.heading * pace(r) * Math.min(2, push.length()); // above 1: running
        // a closed way out: walk up to it, never through it
        const end = this.heading > 0 ? r.b : r.a;
        if (this.blocked(end)) {
          const stopAt = this.heading > 0 ? r.length - SHY : SHY;
          if (this.heading > 0 ? this.s >= stopAt : this.s <= stopAt) speed = 0;
        }
      }
    } else if (push.lengthSq() <= 0.04) {
      this.hold = false;
      // let go between two places: settle on the nearer place, so you are always standing somewhere
      if (this.steered && this.route && !this.node) {
        const r = this.route;
        const toB = this.s >= r.length / 2;
        const forward = isExit(toB ? r.b : r.a) ? !toB : toB;
        if (!isExit(forward ? r.b : r.a)) this.plan = [{ route: r, forward }];
      }
      this.steered = false;
    }
    this.moving = speed !== 0 && !!this.route;
    if (this.route && speed !== 0) {
      const r = this.route;
      const before = this.position.clone();
      this.s += speed * dt;
      if (this.s <= 0 || this.s >= r.length) {
        arrived = this.s <= 0 ? r.a : r.b;
        this.node = arrived;
        this.position.copy(this.s <= 0 ? r.points[0] : r.points[r.points.length - 1]);
        this.route = null;
        this.s = 0;
        this.heading = 0;
        if (this.plan.length) this.plan.shift();
        // steering onto a glowing place stops there: let go and push again to walk on
        else if (this.sticky(arrived)) this.hold = true;
      } else {
        along(r, this.s, this.position);
      }
      const dx = this.screenDir(before, this.position, cam).x;
      if (Math.abs(dx) > 0.2) this.facing = dx > 0 ? 1 : -1;
    }
    return arrived;
  }
}

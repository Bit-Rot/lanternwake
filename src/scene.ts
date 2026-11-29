
import {
  BufferGeometry, Color, Float32BufferAttribute, OrthographicCamera, Points, PointsMaterial, Scene,
  Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three';
import { people } from './content.ts';
import { art, el, picture } from './elements.ts';
import { approach, distance, landmarks, pathBetween, roomAt, rooms, spawn, type LandmarkId, type Point, type RoomId } from './world.ts';

const width = 1536;
const height = 1024;
const sprites = new TextureLoader();
type Actor = { fallback: HTMLImageElement; sprite: Sprite | null; width: number; height: number };
type Walk = { points: Point[]; arrival?: () => void };
const signs: { x: number; y: number; to: RoomId }[] = [
  { x: 50, y: 36.2, to: 'sanctum' }, { x: 37.8, y: 45.2, to: 'market' },
  { x: 62.4, y: 45.2, to: 'grove' }, { x: 50, y: 57.2, to: 'workshop' },
  { x: 50, y: 25.6, to: 'plaza' }, { x: 27.5, y: 45.2, to: 'plaza' },
  { x: 72.6, y: 45.2, to: 'plaza' }, { x: 50, y: 69.5, to: 'plaza' },
];

export class HubScene {
  private readonly world = el('div', 'world');
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(0, width, height, 0, 1, 3000);
  private readonly markers = new Map<LandmarkId, HTMLButtonElement>();
  private readonly waypoint = el('span', 'waypoint');
  private readonly player: Actor;
  private readonly nudge = el('span', 'player-shadow');
  private readonly brazier: Actor;
  private readonly flowers: Actor[];
  private motes: Points | null = null;
  private renderer: WebGLRenderer | null = null;
  private position = { ...spawn };
  private active: Walk | null = null;
  private elapsed = 0;
  private last = 0;
  private scale = 1;
  private left = Number.NaN;
  private top = Number.NaN;
  private currentRoom: RoomId | undefined;
  private walkingTo: LandmarkId | null = null;
  private facing = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private populated = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly onInteract: (id: LandmarkId) => void,
    private readonly onRoomChange: (name: string) => void,
  ) {
    this.world.append(picture('outpost', 'sanctuary'), this.waypoint, this.nudge);
    this.host.append(this.world);
    this.waypoint.hidden = true;
    this.initRenderer();

    for (const landmark of landmarks) {
      if (landmark.id !== 'gate') {
        const actor = this.actor(landmark.id, landmark.width, landmark.height);
        this.placeActor(actor, landmark);
      }
      const icon = el('span', 'landmark-icon', landmark.glyph);
      icon.setAttribute('aria-hidden', 'true');
      const marker = el('button', 'landmark ' + (people.some(person => person.id === landmark.id) ? 'landmark-person' : '') +
        (landmark.id === 'gate' ? ' landmark-gate' : ''), el('span', 'landmark-name', icon, landmark.name));
      marker.type = 'button';
      marker.setAttribute('aria-label', landmark.name);
      marker.dataset.landmark = landmark.id;
      marker.style.setProperty('--landmark-height', landmark.height / height * 100 + '%');
      marker.style.left = landmark.x + '%';
      marker.style.top = landmark.y + '%';
      marker.addEventListener('click', () => this.visit(landmark.id));
      this.markers.set(landmark.id, marker);
      this.world.append(marker);
    }
    for (const sign of signs) {
      const room = rooms.find(entry => entry.id === sign.to)!;
      const marker = el('button', 'room-sign', room.glyph + '  ' + room.name);
      marker.type = 'button';
      marker.setAttribute('aria-label', 'Walk to ' + room.name);
      marker.style.left = sign.x + '%';
      marker.style.top = sign.y + '%';
      marker.addEventListener('click', () => this.visitRoom(sign.to));
      this.world.append(marker);
    }
    this.brazier = this.actor('decorator', 37, 56);
    this.placeActor(this.brazier, { x: 54.5, y: 45.7 });
    this.flowers = [{ x: 42, y: 47.7 }, { x: 46, y: 54.5 }, { x: 57.5, y: 53.8 }].map(point => {
      const flowers = this.actor('garden', 38, 26);
      this.placeActor(flowers, point);
      return flowers;
    });
    this.player = this.actor('player', 31, 80);
    this.placeActor(this.player, this.position);
    this.update([]);
    this.world.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('button')) return;
      const rect = this.world.getBoundingClientRect();
      const click: Point = {
        x: (event.clientX - rect.left) / rect.width * 100,
        y: (event.clientY - rect.top) / rect.height * 100,
      };
      this.walk(click);
    });
    new ResizeObserver(() => this.resize()).observe(this.host);
    this.resize();
    requestAnimationFrame(now => this.frame(now));
  }

  private initRenderer() {
    try {
      const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.domElement.className = 'world-canvas';
      this.world.append(renderer.domElement);
      this.camera.position.z = 1500;
      this.renderer = renderer;

      const positions = [];
      for (let i = 0; i < 40; i++) {
        positions.push((i * 379.87) % (width * .86) + width * .07, (i * 62.2) % (height * .62) + height * .17, 125);
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
      this.motes = new Points(geometry, new PointsMaterial({
        color: new Color('#d8ffbc'), size: 2.8, opacity: .63, transparent: true, sizeAttenuation: false,
      }));
      this.scene.add(this.motes);
      renderer.domElement.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        this.world.classList.add('canvas-unavailable');
      });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        this.world.classList.remove('canvas-unavailable');
      });
    } catch {
      this.renderer = null;
    }
  }

  private actor(asset: string, actorWidth: number, actorHeight: number): Actor {
    const fallback = picture(asset, 'actor-fallback');
    fallback.style.width = actorWidth / width * 100 + '%';
    fallback.style.height = actorHeight / height * 100 + '%';
    this.world.append(fallback);
    const actor: Actor = { fallback, width: actorWidth, height: actorHeight, sprite: null };
    if (this.renderer) {
      const material = new SpriteMaterial({ transparent: true, alphaTest: .02, depthWrite: false });
      const sprite = new Sprite(material);
      sprite.center.set(.5, .04);
      sprite.scale.set(actorWidth, actorHeight, 1);
      sprite.visible = false;
      this.scene.add(sprite);
      actor.sprite = sprite;
      sprites.load(art(asset), texture => {
        texture.colorSpace = SRGBColorSpace;
        material.map = texture;
        material.needsUpdate = true;
        sprite.visible = !fallback.hidden;
        fallback.classList.add('texture-ready');
        this.populated = true;
      });
    }
    return actor;
  }

  private placeActor(actor: Actor, point: Point, lift = 0, facing = 1, lean = 0) {
    actor.fallback.style.left = point.x + '%';
    actor.fallback.style.top = point.y + '%';
    actor.fallback.style.zIndex = String(Math.floor(point.y));
    actor.fallback.style.transform = 'translate(-50%, -96%) translateY(' + -lift * this.scale + 'px) scaleX(' + facing + ')';
    if (actor.sprite) {
      actor.sprite.position.set(point.x * width / 100, height - point.y * height / 100 + lift, point.y);
      const texture = actor.sprite.material.map;
      if (texture && texture.repeat.x !== facing) {
        texture.repeat.x = facing;
        texture.offset.x = facing === -1 ? 1 : 0;
      }
      actor.sprite.material.rotation = lean;
    }
  }

  update(flags: readonly string[]) {
    const show = (actor: Actor, visible: boolean) => {
      actor.fallback.hidden = !visible;
      if (actor.sprite) actor.sprite.visible = visible && !!actor.sprite.material.map;
    };
    show(this.brazier, flags.includes('brazier'));
    for (const flowers of this.flowers) show(flowers, flags.includes('bloom'));
  }

  visit(id: LandmarkId) {
    const landmark = landmarks.find(entry => entry.id === id)!;
    const target = approach(landmark, this.position);
    if (!target) return;
    const go = () => this.onInteract(id);
    if (distance(this.position, landmark) < 3.4) {
      this.stop();
      go();
    } else {
      this.walk(target, go, id);
    }
  }

  visitRoom(id: RoomId) {
    const room = rooms.find(entry => entry.id === id)!;
    this.walk({ x: room.x, y: room.y });
  }

  stop() {
    this.active = null;
    this.waypoint.hidden = true;
    if (this.walkingTo) this.markers.get(this.walkingTo)?.classList.remove('is-target');
    this.walkingTo = null;
  }

  returnToCamp() {
    this.stop();
    this.position = { ...spawn };
    this.pan(1);
  }

  private walk(target: Point, arrival?: () => void, id?: LandmarkId) {
    this.stop();
    const points = pathBetween(this.position, target);
    if (!points) return;
    if (id) this.markers.get(id)?.classList.add('is-target');
    this.walkingTo = id ?? null;
    this.active = { points, arrival };
    this.waypoint.hidden = false;
    this.waypoint.style.left = target.x + '%';
    this.waypoint.style.top = target.y + '%';
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const board = Math.max(w * 1.65, h * 2.15, 1350);
    this.scale = board / width;
    this.world.style.width = board + 'px';
    this.world.style.height = height * this.scale + 'px';
    this.renderer?.setSize(w, h);
    this.pan(1);
  }

  private pan(amount: number) {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const mapWidth = width * this.scale, mapHeight = height * this.scale;
    const follow = (current: number, viewport: number, map: number, percent: number) => {
      const target = Math.min(0, Math.max(viewport - map, viewport / 2 - map * percent / 100));
      return Number.isFinite(current) ? current + (target - current) * amount : target;
    };
    const left = follow(this.left, w, mapWidth, this.position.x);
    const top = follow(this.top, h, mapHeight, this.position.y);
    if (amount < 1 && Math.abs(left - this.left) < .1 && Math.abs(top - this.top) < .1) return;
    this.left = left;
    this.top = top;
    this.world.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    if (this.renderer) {
      this.renderer.domElement.style.transform = 'translate3d(' + -left + 'px,' + -top + 'px,0)';
      this.camera.left = -left / this.scale;
      this.camera.right = (w - left) / this.scale;
      this.camera.top = height + top / this.scale;
      this.camera.bottom = height - (h - top) / this.scale;
      this.camera.updateProjectionMatrix();
    }
  }

  private frame(now: number) {
    const dt = Math.min(0.045, (now - (this.last || now)) / 1000);
    this.last = now;
    this.elapsed += dt;
    const target = this.active?.points[0];
    if (this.active && target) {
      const span = distance(this.position, target);
      const stride = 27 * dt;
      if (target.x !== this.position.x) this.facing = target.x > this.position.x ? 1 : -1;
      if (span <= stride) {
        this.position = target;
        this.active.points.shift();
        if (this.active.points.length === 0) {
          const { arrival } = this.active;
          this.stop();
          arrival?.();
        }
      } else if (span > 0) {
        this.position = {
          x: this.position.x + (target.x - this.position.x) * stride / span,
          y: this.position.y + (target.y - this.position.y) * stride / span,
        };
      }
    }
    const walking = this.active && !this.reduced.matches;
    const lift = walking ? Math.abs(Math.sin(this.elapsed * 14)) * 9 : 0;
    this.placeActor(this.player, this.position, lift, this.facing, walking ? Math.sin(this.elapsed * 14) * .045 : 0);
    this.nudge.style.left = this.position.x + '%';
    this.nudge.style.top = this.position.y + '%';
    if (this.motes && !this.reduced.matches) this.motes.position.set(Math.sin(this.elapsed / 3) * 28, Math.sin(this.elapsed / 2) * 19, 0);
    this.pan(Math.min(1, dt * 7));
    const room = roomAt(this.position);
    if (room?.id !== this.currentRoom) {
      this.currentRoom = room?.id;
      this.onRoomChange(room?.name ?? 'River Crossing');
    }
    if (this.populated && !this.world.classList.contains('canvas-unavailable')) this.renderer?.render(this.scene, this.camera);
    requestAnimationFrame(time => this.frame(time));
  }
}

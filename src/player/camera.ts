import * as THREE from 'three';

export interface CameraInput {
  yaw: number;
  pitch: number;
  distance: number;
  shake: number;
}

export class ThirdPersonCamera {
  public yaw = 0;
  public pitch = 0.28;
  public distance = 8.4;
  public shake = 0;
  private currentPos = new THREE.Vector3(0, 6, 36);
  private currentLook = new THREE.Vector3(0, 1.8, 26);

  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private sensitivity = 1.0;
  private invertY = false;

  attach(canvas: HTMLCanvasElement): () => void {
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0 || e.button === 2) {
        this.dragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    };
    const onMouseUp = () => {
      this.dragging = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      const locked = document.pointerLockElement === canvas;
      let dx = 0;
      let dy = 0;
      if (locked) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (this.dragging) {
        dx = e.clientX - this.lastX;
        dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      } else {
        return;
      }
      this.applyDelta(dx, dy);
    };
    const onWheel = (e: WheelEvent) => {
      this.distance = Math.max(4.8, Math.min(13.5, this.distance + e.deltaY * 0.005));
    };
    const onContext = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('wheel', onWheel, { passive: true });
    canvas.addEventListener('contextmenu', onContext);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContext);
    };
  }

  configure(sensitivity: number, invertY: boolean): void {
    this.sensitivity = sensitivity;
    this.invertY = invertY;
  }

  applyDelta(dx: number, dy: number): void {
    const s = 0.0046 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch += (this.invertY ? -dy : dy) * s;
    this.pitch = Math.max(0.08, Math.min(0.92, this.pitch));
  }

  addShake(amount: number): void {
    this.shake = Math.min(0.8, this.shake + amount);
  }

  snapBehind(target: THREE.Vector3, yaw = 0): void {
    this.yaw = yaw;
    this.pitch = 0.28;
    const offset = this.computeOffset();
    this.currentPos.copy(target).add(offset);
    this.currentLook.set(target.x, target.y + 1.85, target.z);
  }

  private computeOffset(): THREE.Vector3 {
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance + 1.4;
    return new THREE.Vector3(Math.sin(this.yaw) * horiz, vert, Math.cos(this.yaw) * horiz);
  }

  update(camera: THREE.PerspectiveCamera, target: THREE.Vector3, dt: number, reducedMotion: boolean): void {
    const desiredPos = target.clone().add(this.computeOffset());
    const desiredLook = new THREE.Vector3(target.x, target.y + 1.75, target.z);
    const lerpFactor = reducedMotion ? 1 : Math.min(1, dt * 8.5);
    this.currentPos.lerp(desiredPos, lerpFactor);
    this.currentLook.lerp(desiredLook, lerpFactor);

    camera.position.copy(this.currentPos);
    if (this.shake > 0.001 && !reducedMotion) {
      camera.position.x += (Math.random() - 0.5) * this.shake;
      camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
      this.shake = Math.max(0, this.shake - dt * 2.4);
    } else {
      this.shake = 0;
    }
    camera.lookAt(this.currentLook);
  }
}

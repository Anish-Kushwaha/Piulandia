import type { TouchMode } from '../core/types';

export interface MobileControlHandlers {
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onAttack: () => void;
  onDashStrike: () => void;
  onDodge: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onInteract: () => void;
  onPulse: () => void;
  onHeal: () => void;
  onLock: () => void;
}

export function shouldShowTouchControls(mode: TouchMode): boolean {
  if (mode === 'always') return true;
  if (mode === 'off') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export function createMobileControls(handlers: MobileControlHandlers): HTMLElement {
  const root = document.createElement('div');
  root.className = 'mobile-controls';

  const joyZone = document.createElement('div');
  joyZone.className = 'joystick-zone';
  const knob = document.createElement('div');
  knob.className = 'joystick-knob';
  joyZone.appendChild(knob);

  let joyActive = false;
  let joyCenterX = 0;
  let joyCenterY = 0;
  let joyTouchId: number | null = null;
  const maxR = 44;

  joyZone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    const rect = joyZone.getBoundingClientRect();
    joyCenterX = rect.left + rect.width / 2;
    joyCenterY = rect.top + rect.height / 2;
    joyActive = true;
    joyTouchId = t.identifier;
  }, { passive: false });

  joyZone.addEventListener('touchmove', (e) => {
    if (!joyActive) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== joyTouchId) continue;
      e.preventDefault();
      let dx = t.clientX - joyCenterX;
      let dy = t.clientY - joyCenterY;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      handlers.onMove(dx / maxR, -dy / maxR);
    }
  }, { passive: false });

  const endJoy = () => {
    joyActive = false;
    joyTouchId = null;
    knob.style.transform = 'translate(-50%, -50%)';
    handlers.onMove(0, 0);
  };
  joyZone.addEventListener('touchend', endJoy);
  joyZone.addEventListener('touchcancel', endJoy);

  const lookZone = document.createElement('div');
  lookZone.className = 'look-zone';
  let lastLX = 0;
  let lastLY = 0;
  let lookId: number | null = null;

  lookZone.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    lookId = t.identifier;
    lastLX = t.clientX;
    lastLY = t.clientY;
  }, { passive: true });
  lookZone.addEventListener('touchmove', (e) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== lookId) continue;
      handlers.onLook((t.clientX - lastLX) * 1.4, (t.clientY - lastLY) * 1.4);
      lastLX = t.clientX;
      lastLY = t.clientY;
    }
  }, { passive: true });
  lookZone.addEventListener('touchend', () => { lookId = null; });

  const btns = document.createElement('div');
  btns.className = 'touch-buttons';
  btns.style.gridTemplateColumns = 'repeat(3, 52px)';
  const makeBtn = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.className = 'touch-btn';
    b.style.width = '52px';
    b.style.height = '52px';
    b.style.fontSize = '0.6rem';
    b.textContent = label;
    b.addEventListener('touchstart', (e) => {
      e.preventDefault();
      fn();
    }, { passive: false });
    b.addEventListener('click', fn);
    return b;
  };
  btns.append(
    makeBtn('LOCK', handlers.onLock),
    makeBtn('HEAL', handlers.onHeal),
    makeBtn('PULSE', handlers.onPulse),
    makeBtn('SNEAK', handlers.onCrouch),
    makeBtn('DASH', handlers.onDashStrike),
    makeBtn('JUMP', handlers.onJump),
    makeBtn('USE', handlers.onInteract),
    makeBtn('DODGE', handlers.onDodge),
    makeBtn('STRIKE', handlers.onAttack)
  );

  root.append(joyZone, lookZone, btns);
  return root;
}

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createIslandRenderer, INITIAL_VIEW, turnIsland } from './campusIslandScene';

const IDLE_SWAY = Math.PI / 24;
const IDLE_PERIOD_MS = 11_000;
const MAX_CANVAS_PIXELS = 260_000;
const FRAME_INTERVAL_MS = 1000 / 60;

export function CampusIsland() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef(INITIAL_VIEW);
  const visibleYaw = useRef(INITIAL_VIEW.yaw);
  const idleStartedAt = useRef<number | null>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const redraw = useRef<() => void>(() => {});
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createIslandRenderer(canvas);
    if (!renderer) return;

    let frame = 0;
    let nextPaintAt = 0;
    let width = 0;
    let height = 0;
    let ratio = 1;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scheduleDraw = () => {
      if (frame) return;
      frame = requestAnimationFrame((now) => {
        frame = 0;
        if (width <= 28 || height <= 37) return;
        if (now + 0.75 < nextPaintAt) {
          scheduleDraw();
          return;
        }
        nextPaintAt += FRAME_INTERVAL_MS;
        if (nextPaintAt < now) nextPaintAt = now + FRAME_INTERVAL_MS;
        const isIdle = !drag.current && !reducedMotion.matches;
        const { elevation } = view.current;
        let yaw = view.current.yaw;
        if (isIdle) {
          idleStartedAt.current ??= now;
          const phase = (now - idleStartedAt.current) * 2 * Math.PI / IDLE_PERIOD_MS;
          yaw += IDLE_SWAY * Math.sin(phase);
        }
        visibleYaw.current = yaw;
        renderer.draw(width, height, ratio, { yaw, elevation });
        if (isIdle) scheduleDraw();
      });
    };

    const resizeCanvas = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      // 고해상도 화면에서도 캔버스 전체를 매 프레임 너무 크게 다시 그리지 않습니다.
      const densityLimit = Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height));
      ratio = Math.min(window.devicePixelRatio || 1, 1.35, densityLimit);
      const pixelsWide = Math.round(width * ratio);
      const pixelsHigh = Math.round(height * ratio);
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      scheduleDraw();
    };

    redraw.current = scheduleDraw;
    const resize = new ResizeObserver(resizeCanvas);
    resize.observe(canvas);
    const handleMotionPreference = () => {
      view.current = { ...view.current, yaw: visibleYaw.current };
      idleStartedAt.current = null;
      scheduleDraw();
    };
    reducedMotion.addEventListener('change', handleMotionPreference);
    resizeCanvas();
    return () => {
      redraw.current = () => {};
      resize.disconnect();
      reducedMotion.removeEventListener('change', handleMotionPreference);
      cancelAnimationFrame(frame);
      renderer.dispose();
    };
  }, []);

  function rotate(dx: number, dy: number) {
    view.current = turnIsland({ ...view.current, yaw: visibleYaw.current }, dx, dy);
    visibleYaw.current = view.current.yaw;
    idleStartedAt.current = null;
    redraw.current();
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current || (event.button !== 0 && event.button !== 2 && event.pointerType !== 'touch')) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    view.current = { ...view.current, yaw: visibleYaw.current };
    idleStartedAt.current = null;
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setDragging(true);
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    const previous = drag.current;
    if (previous?.pointerId !== event.pointerId) return;
    rotate(event.clientX - previous.x, event.clientY - previous.y);
    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    redraw.current();
  }

  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    switch (event.key) {
      case 'ArrowLeft': rotate(-24, 0); break;
      case 'ArrowRight': rotate(24, 0); break;
      case 'ArrowUp': rotate(0, -24); break;
      case 'ArrowDown': rotate(0, 24); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <figure className="campus-island" data-dragging={dragging}>
      <div className="campus-island-stage">
        <canvas
          ref={canvasRef}
          className="campus-island-canvas"
          tabIndex={0}
          aria-label="전북대학교 캠퍼스 섬. 드래그 또는 화살표 키로 돌릴 수 있습니다."
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={onKeyDown}
        />
      </div>
      <figcaption className="campus-island-hint">
        <span className="island-hint-mouse">좌클릭 또는 우클릭 드래그로 돌려보기</span>
        <span className="island-hint-touch">손가락으로 드래그해 돌려보기</span>
      </figcaption>
    </figure>
  );
}

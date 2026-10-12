import React, { useEffect, useRef, useCallback, useImperativeHandle, forwardRef } from 'react';
import Matter from 'matter-js';
import decomp from 'poly-decomp';
import { ToolType, RenderMode, GameSettings } from '../types';

try {
  (window as unknown as { decomp: unknown }).decomp = decomp;
  if ((Matter as unknown as { Common?: { setDecomp?: (d: unknown) => void } }).Common?.setDecomp) {
    (Matter as unknown as { Common: { setDecomp: (d: unknown) => void } }).Common.setDecomp(decomp);
  }
} catch {
  // Ignore decomp initialization error if already set
}

const { Engine, World, Bodies, Body, Composite, Query, Constraint } = Matter;

const COLORS = [
  '#f43f5e',
  '#ec4899',
  '#a855f7',
  '#6366f1',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#84cc16',
  '#eab308',
  '#f97316',
];

interface BodyCustomData {
  color: string;
  color2?: string;
  gradientType?: 'linear' | 'radial';
  size: number;
  shape: 'rectangle' | 'circle' | 'polygon';
  toolType: ToolType;
  image?: HTMLImageElement;
}

export interface PhysicsGameHandle {
  loadContraption: (data: string) => void;
  getContraptionData: () => string;
}

interface PhysicsGameProps {
  currentTool: ToolType;
  renderMode: RenderMode;
  clearTrigger: number;
  onObjectCountChange: (count: number) => void;
  settings: GameSettings;
  customImage: string | null;
}

const PhysicsGame = forwardRef<PhysicsGameHandle, PhysicsGameProps>(({
  currentTool,
  renderMode,
  clearTrigger,
  onObjectCountChange,
  settings,
  customImage,
}, ref) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Matter.Engine | null>(null);
  const wallsRef = useRef<Matter.Body[]>([]);
  const bodiesData = useRef<Map<number, BodyCustomData>>(new Map());
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const isPointerDownRef = useRef<boolean>(false);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sliceStartRef = useRef<{ x: number; y: number } | null>(null);
  const mouseConstraintRef = useRef<Matter.Constraint | null>(null);
  const draggedBodyRef = useRef<Matter.Body | null>(null);

  useEffect(() => {
    if (customImage) {
      const img = new Image();
      img.src = customImage;
      img.onload = () => {
        loadedImageRef.current = img;
      };
    } else {
      loadedImageRef.current = null;
    }
  }, [customImage]);

  const addBody = useCallback((body: Matter.Body, data: BodyCustomData) => {
    if (engineRef.current) {
      bodiesData.current.set(body.id, data);
      World.add(engineRef.current.world, body);
    }
  }, []);

  const removeBody = useCallback((body: Matter.Body) => {
    if (engineRef.current) {
      bodiesData.current.delete(body.id);
      World.remove(engineRef.current.world, body);
    }
  }, []);

  const spawnObject = useCallback(
    (x: number, y: number, tool: ToolType) => {
      if (!engineRef.current) return;
      const size = Math.max(12, settings.spawnSize);
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const restitution = settings.restitution;

      if (tool === 'square') {
        const body = Bodies.rectangle(x, y, size, size, { restitution, friction: 0.1 });
        addBody(body, { color, size, shape: 'rectangle', toolType: 'square' });
      } else if (tool === 'circle') {
        const radius = size / 2;
        const body = Bodies.circle(x, y, radius, { restitution, friction: 0.05 });
        addBody(body, { color, size: radius, shape: 'circle', toolType: 'circle' });
      } else if (tool === 'triangle') {
        const radius = size / 1.7;
        const body = Bodies.polygon(x, y, 3, radius, { restitution, friction: 0.1 });
        addBody(body, { color, size: radius, shape: 'polygon', toolType: 'triangle' });
      } else if (tool === 'pentagon') {
        const radius = size / 1.8;
        const body = Bodies.polygon(x, y, 5, radius, { restitution, friction: 0.1 });
        addBody(body, { color, size: radius, shape: 'polygon', toolType: 'pentagon' });
      } else if (tool === 'image') {
        const body = Bodies.rectangle(x, y, size, size, { restitution, friction: 0.1 });
        addBody(body, {
          color: '#6366f1',
          size,
          shape: 'rectangle',
          toolType: 'image',
          image: loadedImageRef.current || undefined,
        });
      } else if (tool === 'gradient') {
        const isCircle = Math.random() > 0.5;
        const radius = size / 2;
        const body = isCircle
          ? Bodies.circle(x, y, radius, { restitution, friction: 0.05 })
          : Bodies.rectangle(x, y, size, size, { restitution, friction: 0.1 });
        addBody(body, {
          color: settings.color1,
          color2: settings.color2,
          gradientType: settings.gradientType,
          size: isCircle ? radius : size,
          shape: isCircle ? 'circle' : 'rectangle',
          toolType: 'gradient',
        });
      } else if (tool === 'staticsquare') {
        const body = Bodies.rectangle(x, y, size, size, { isStatic: true, restitution: 0.1 });
        addBody(body, { color: '#64748b', size, shape: 'rectangle', toolType: 'staticsquare' });
      } else if (tool === 'water') {
        const radius = Math.max(6, (settings.waterSize || 10) / 2);
        const body = Bodies.circle(x, y, radius, { restitution: 0.1, friction: 0.01, density: 0.002 });
        addBody(body, { color: '#38bdf8', size: radius, shape: 'circle', toolType: 'water' });
      }
    },
    [
      addBody,
      settings.spawnSize,
      settings.restitution,
      settings.color1,
      settings.color2,
      settings.gradientType,
    ]
  );

  const divideBody = useCallback(
    (body: Matter.Body) => {
      if (!engineRef.current || body.isStatic) return;
      const data = bodiesData.current.get(body.id);
      const minSize = Math.max(6, settings.minSplitSize);
      const currentSize = data?.size || 40;
      if (currentSize <= minSize) {
        removeBody(body);
        return;
      }
      const newSize = currentSize * 0.7;
      const offset = newSize * 0.45;
      const pos = body.position;
      const color = data?.color || COLORS[Math.floor(Math.random() * COLORS.length)];
      const restitution = settings.restitution;

      removeBody(body);

      if (data?.shape === 'circle') {
        const b1 = Bodies.circle(pos.x - offset, pos.y, newSize, { restitution });
        const b2 = Bodies.circle(pos.x + offset, pos.y, newSize, { restitution });
        Body.setVelocity(b1, { x: body.velocity.x - 1.5, y: body.velocity.y - 1 });
        Body.setVelocity(b2, { x: body.velocity.x + 1.5, y: body.velocity.y + 1 });
        addBody(b1, { ...data, size: newSize, color });
        addBody(b2, { ...data, size: newSize, color });
      } else {
        const b1 = Bodies.rectangle(pos.x - offset, pos.y, newSize, newSize, { restitution });
        const b2 = Bodies.rectangle(pos.x + offset, pos.y, newSize, newSize, { restitution });
        Body.setVelocity(b1, { x: body.velocity.x - 1.5, y: body.velocity.y - 1 });
        Body.setVelocity(b2, { x: body.velocity.x + 1.5, y: body.velocity.y + 1 });
        addBody(b1, { ...data, size: newSize, color });
        addBody(b2, { ...data, size: newSize, color });
      }
    },
    [removeBody, addBody, settings.minSplitSize, settings.restitution]
  );

  const sliceObjects = useCallback(
    (start: { x: number; y: number }, end: { x: number; y: number }) => {
      if (!engineRef.current) return;
      const bodies = Composite.allBodies(engineRef.current.world).filter(b => !b.isStatic);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return;

      const hitBodies: Matter.Body[] = [];
      for (const b of bodies) {
        const t = Math.max(
          0,
          Math.min(1, ((b.position.x - start.x) * dx + (b.position.y - start.y) * dy) / lenSq)
        );
        const projX = start.x + t * dx;
        const projY = start.y + t * dy;
        const distSq = (b.position.x - projX) ** 2 + (b.position.y - projY) ** 2;
        const radius = bodiesData.current.get(b.id)?.size || 30;
        if (distSq < (radius * 1.1) ** 2) {
          hitBodies.push(b);
        }
      }
      hitBodies.forEach(b => divideBody(b));
    },
    [divideBody]
  );

  useEffect(() => {
    const engine = Engine.create({ enableSleeping: false });
    engineRef.current = engine;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const wallThickness = 100;

    const ground = Bodies.rectangle(w / 2, h + wallThickness / 2 - 2, w * 2, wallThickness, {
      isStatic: true,
      friction: 0.3,
    });
    const ceiling = Bodies.rectangle(w / 2, -wallThickness / 2 + 2, w * 2, wallThickness, {
      isStatic: true,
    });
    const leftWall = Bodies.rectangle(-wallThickness / 2 + 2, h / 2, wallThickness, h * 2, {
      isStatic: true,
    });
    const rightWall = Bodies.rectangle(w + wallThickness / 2 - 2, h / 2, wallThickness, h * 2, {
      isStatic: true,
    });

    wallsRef.current = [ground, ceiling, leftWall, rightWall];
    World.add(engine.world, wallsRef.current);

    for (let i = 0; i < 6; i++) {
      const x = w * 0.35 + ((i * 60) % (w * 0.3));
      const y = 120 + i * 45;
      const isRect = i % 2 === 0;
      const body = isRect
        ? Bodies.rectangle(x, y, 50, 50, { restitution: 0.6 })
        : Bodies.circle(x, y, 25, { restitution: 0.6 });

      bodiesData.current.set(body.id, {
        color: COLORS[i % COLORS.length],
        size: 50,
        shape: isRect ? 'rectangle' : 'circle',
        toolType: isRect ? 'square' : 'circle',
      });
      World.add(engine.world, body);
    }

    return () => {
      World.clear(engine.world, false);
      Engine.clear(engine);
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (!engineRef.current || wallsRef.current.length < 4) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const wallThickness = 100;
      const [ground, ceiling, leftWall, rightWall] = wallsRef.current;
      Body.setPosition(ground, { x: w / 2, y: h + wallThickness / 2 - 2 });
      Body.setPosition(ceiling, { x: w / 2, y: -wallThickness / 2 + 2 });
      Body.setPosition(leftWall, { x: -wallThickness / 2 + 2, y: h / 2 });
      Body.setPosition(rightWall, { x: w + wallThickness / 2 - 2, y: h / 2 });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (clearTrigger > 0 && engineRef.current) {
      Composite.allBodies(engineRef.current.world)
        .filter(b => !b.isStatic)
        .forEach(b => {
          World.remove(engineRef.current!.world, b);
          bodiesData.current.delete(b.id);
        });
      onObjectCountChange(0);
    }
  }, [clearTrigger, onObjectCountChange]);

  useEffect(() => {
    if (!settings.deviceGravity) return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (!engineRef.current) return;
      const gx = ((e.gamma || 0) / 45) * settings.gravity;
      const gy = ((e.beta || 0) / 45) * settings.gravity;
      engineRef.current.gravity.x = Math.max(-2, Math.min(2, gx));
      engineRef.current.gravity.y = Math.max(-2, Math.min(2, gy));
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      if (engineRef.current) engineRef.current.gravity.x = 0;
    };
  }, [settings.deviceGravity, settings.gravity]);

  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();

    const loop = (currentTime: number) => {
      animId = requestAnimationFrame(loop);
      const delta = Math.min(currentTime - lastTime, 50);
      lastTime = currentTime;

      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!canvas || !engine) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = window.innerWidth;
      const h = window.innerHeight;

      if (settings.iGiveUp) {
        engine.gravity.y = -Math.abs(settings.gravity) * 0.6;
      } else if (!settings.deviceGravity) {
        engine.gravity.y = settings.gravity;
        engine.gravity.x = 0;
      }

      engine.timing.timeScale = settings.timeScale;
      if (!settings.isPaused) {
        Engine.update(engine, delta * settings.timeScale);
      }

      if (isPointerDownRef.current && (currentTool === 'eraser' || currentTool === 'smoother')) {
        const bodies = Composite.allBodies(engine.world).filter(b => !b.isStatic);
        Query.point(bodies, pointerPosRef.current).forEach(b => {
          if (currentTool === 'eraser') {
            removeBody(b);
          } else if (currentTool === 'smoother') {
            Body.setAngularVelocity(b, b.angularVelocity * 0.7);
            Body.setVelocity(b, { x: b.velocity.x * 0.85, y: b.velocity.y * 0.85 });
            b.restitution = 0.9;
          }
        });
      }

      const isPixel = renderMode === 'pixel';
      const scale = isPixel ? Math.max(2, Math.floor(settings.pixelResolution)) : 1;
      const targetW = Math.max(1, Math.floor(w / scale));
      const targetH = Math.max(1, Math.floor(h / scale));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.imageSmoothingEnabled = !isPixel;
      ctx.save();
      ctx.scale(1 / scale, 1 / scale);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.2)';
      ctx.beginPath();
      for (let x = 0; x < w; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y < h; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      const dynamicBodies = Composite.allBodies(engine.world).filter(b => !b.isStatic);
      onObjectCountChange(dynamicBodies.length);

      for (const b of dynamicBodies) {
        const data = bodiesData.current.get(b.id);
        const color = data?.color || '#a855f7';
        const vertices = b.vertices;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(vertices[0].x, vertices[0].y);
        for (let i = 1; i < vertices.length; i++) {
          ctx.lineTo(vertices[i].x, vertices[i].y);
        }
        ctx.closePath();

        if (data?.toolType === 'gradient' && data.color2) {
          if (data.gradientType === 'radial') {
            const grad = ctx.createRadialGradient(
              b.position.x,
              b.position.y,
              2,
              b.position.x,
              b.position.y,
              data.size || 30
            );
            grad.addColorStop(0, data.color);
            grad.addColorStop(1, data.color2);
            ctx.fillStyle = grad;
          } else {
            const grad = ctx.createLinearGradient(
              b.bounds.min.x,
              b.bounds.min.y,
              b.bounds.max.x,
              b.bounds.max.y
            );
            grad.addColorStop(0, data.color);
            grad.addColorStop(1, data.color2);
            ctx.fillStyle = grad;
          }
        } else {
          ctx.fillStyle = color;
        }
        ctx.fill();

        if (data?.toolType === 'image' && data.image && data.image.complete) {
          ctx.save();
          ctx.clip();
          ctx.translate(b.position.x, b.position.y);
          ctx.rotate(b.angle);
          const sz = data.size || 50;
          ctx.drawImage(data.image, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }

        if (isPixel) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.restore();
      }

      if (draggedBodyRef.current && mouseConstraintRef.current) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(draggedBodyRef.current.position.x, draggedBodyRef.current.position.y);
        ctx.lineTo(pointerPosRef.current.x, pointerPosRef.current.y);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      }

      if (isPointerDownRef.current && sliceStartRef.current) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sliceStartRef.current.x, sliceStartRef.current.y);
        ctx.lineTo(pointerPosRef.current.x, pointerPosRef.current.y);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [
    renderMode,
    settings.pixelResolution,
    settings.gravity,
    settings.iGiveUp,
    settings.deviceGravity,
    settings.timeScale,
    settings.isPaused,
    currentTool,
    onObjectCountChange,
    removeBody,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    isPointerDownRef.current = true;
    pointerPosRef.current = { x, y };

    const engine = engineRef.current;
    if (!engine) return;

    const bodies = Composite.allBodies(engine.world).filter(b => !b.isStatic);
    const clickedBodies = Query.point(bodies, { x, y });

    if (clickedBodies.length > 0) {
      const targetBody = clickedBodies[0];
      if (currentTool === 'eraser') {
        removeBody(targetBody);
      } else if (currentTool === 'divide') {
        divideBody(targetBody);
      } else if (currentTool === 'smoother') {
        Body.setAngularVelocity(targetBody, 0);
        Body.setVelocity(targetBody, { x: 0, y: 0 });
      } else {
        draggedBodyRef.current = targetBody;
        const constraint = Constraint.create({
          pointA: { x, y },
          bodyB: targetBody,
          pointB: { x: x - targetBody.position.x, y: y - targetBody.position.y },
          stiffness: 0.2,
          render: { visible: false },
        });
        mouseConstraintRef.current = constraint;
        World.add(engine.world, constraint);
      }
    } else {
      if (currentTool === 'slice') {
        sliceStartRef.current = { x, y };
      } else if (
        ['square', 'circle', 'triangle', 'pentagon', 'gradient', 'image', 'staticsquare', 'water'].includes(currentTool)
      ) {
        spawnObject(x, y, currentTool);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    pointerPosRef.current = { x, y };
    if (mouseConstraintRef.current) {
      mouseConstraintRef.current.pointA = { x, y };
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isPointerDownRef.current = false;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (mouseConstraintRef.current && engineRef.current) {
      World.remove(engineRef.current.world, mouseConstraintRef.current);
      mouseConstraintRef.current = null;
      draggedBodyRef.current = null;
    }

    if (sliceStartRef.current) {
      const start = sliceStartRef.current;
      const end = { x, y };
      if (Math.hypot(end.x - start.x, end.y - start.y) > 10) {
        sliceObjects(start, end);
      }
      sliceStartRef.current = null;
    }
  };

  const getContraptionData = useCallback(() => {
    if (!engineRef.current) return '[]';
    const allBodies = Composite.allBodies(engineRef.current.world).filter(
      b => !wallsRef.current.includes(b)
    );
    const list = allBodies.map(b => {
      const data = bodiesData.current.get(b.id);
      return {
        x: Math.round(b.position.x),
        y: Math.round(b.position.y),
        vx: +(b.velocity.x.toFixed(2)),
        vy: +(b.velocity.y.toFixed(2)),
        angle: +(b.angle.toFixed(2)),
        isStatic: b.isStatic,
        shape: data?.shape || 'rectangle',
        size: data?.size || 50,
        color: data?.color || '#a855f7',
        color2: data?.color2,
        gradientType: data?.gradientType,
        toolType: data?.toolType || 'square',
        vertices: b.vertices.map(v => ({
          x: Math.round(v.x - b.position.x),
          y: Math.round(v.y - b.position.y),
        })),
      };
    });
    return JSON.stringify(list);
  }, []);

  const loadContraption = useCallback((data: string) => {
    if (!engineRef.current) return;
    const allBodies = Composite.allBodies(engineRef.current.world).filter(
      b => !wallsRef.current.includes(b)
    );
    allBodies.forEach(b => removeBody(b));

    if (data === 'iwantbrok') {
      const w = window.innerWidth;
      for (let i = 0; i < 150; i++) {
        const rx = Math.random() * (w - 100) + 50;
        const ry = Math.random() * 300 + 50;
        const size = Math.random() * 40 + 20;
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        const body = Bodies.rectangle(rx, ry, size, size, { restitution: 0.9, friction: 0.01 });
        Body.setVelocity(body, { x: (Math.random() - 0.5) * 30, y: (Math.random() - 0.5) * 30 });
        addBody(body, { color, size, shape: 'rectangle', toolType: 'square' });
      }
      return;
    }

    try {
      const items = JSON.parse(data);
      if (Array.isArray(items)) {
        items.forEach((item: any) => {
          let body: Matter.Body | null = null;
          if (item.shape === 'circle') {
            body = Bodies.circle(item.x, item.y, item.size || 25, {
              isStatic: !!item.isStatic,
              restitution: settings.restitution,
            });
          } else if (item.vertices && item.vertices.length > 2) {
            body = Bodies.fromVertices(item.x, item.y, [item.vertices], {
              isStatic: !!item.isStatic,
              restitution: settings.restitution,
            });
          }
          if (!body) {
            const sz = item.size || 50;
            body = Bodies.rectangle(item.x, item.y, sz, sz, {
              isStatic: !!item.isStatic,
              restitution: settings.restitution,
            });
          }
          if (item.angle) Body.setAngle(body, item.angle);
          if (item.vx || item.vy) Body.setVelocity(body, { x: item.vx || 0, y: item.vy || 0 });

          addBody(body, {
            color: item.color || '#a855f7',
            color2: item.color2,
            gradientType: item.gradientType,
            size: item.size || 50,
            shape: item.shape || 'rectangle',
            toolType: item.toolType || 'square',
          });
        });
      }
    } catch (err) {
      console.error('Failed to parse contraption data:', err);
    }
  }, [addBody, removeBody, settings.restitution]);

  useImperativeHandle(ref, () => ({
    loadContraption,
    getContraptionData,
  }), [loadContraption, getContraptionData]);

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-900 select-none overflow-hidden cursor-crosshair">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`w-full h-full block ${renderMode === 'pixel' ? 'pixelated' : ''}`}
      />
    </div>
  );
});

export default PhysicsGame;

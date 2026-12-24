"use client";

import React, { useEffect, useRef } from "react";

const SCENE_W = 864;
const FULL_H = 1152;
// Viewport crop window (y = 215..1025 -> 810px tall) so boat, bus, cliffs & all 3 mascots + camera fit compact cards without stretching
const VIEW_Y_OFFSET = 215;
const VIEW_H = 810;

const MESH_Y0 = 340;
const COLS = 18;
const ROWS = 16;

interface BoneInfluence {
  cx: number;
  cy: number;
  radius: number;
  dx: number;
  dy: number;
  rot: number;
}

function drawAffineTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
) {
  const denom = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 1e-5) return;

  const mx = (dx0 + dx1 + dx2) / 3;
  const my = (dy0 + dy1 + dy2) / 3;
  const expand = (x: number, y: number): [number, number] => {
    const vx = x - mx;
    const vy = y - my;
    const len = Math.hypot(vx, vy) || 1;
    return [x + (vx / len) * 0.55, y + (vy / len) * 0.55];
  };
  const [ex0, ey0] = expand(dx0, dy0);
  const [ex1, ey1] = expand(dx1, dy1);
  const [ex2, ey2] = expand(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  const a = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / denom;
  const b = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / denom;
  const c = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / denom;
  const d = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / denom;
  const e =
    (dx0 * (sx1 * sy2 - sx2 * sy1) +
      dx1 * (sx2 * sy0 - sx0 * sy2) +
      dx2 * (sx0 * sy1 - sx1 * sy0)) /
    denom;
  const f =
    (dy0 * (sx1 * sy2 - sx2 * sy1) +
      dy1 * (sx2 * sy0 - sx0 * sy2) +
      dy2 * (sx0 * sy1 - sx1 * sy0)) /
    denom;

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

export function AnimatedMascotCanvas({
  cheerSignal = 0,
}: {
  cheerSignal?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const cheerTimeRef = useRef<number>(-10);

  useEffect(() => {
    if (cheerSignal > 0) {
      cheerTimeRef.current = performance.now() / 1000;
    }
  }, [cheerSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let mounted = true;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });

    Promise.all([
      loadImg("/stage-empty.jpg"),
      loadImg("/mascots-fullframe.png"),
      loadImg("/sprite-bus.png"),
      loadImg("/sprite-boat.png"),
    ])
      .then(([stageImg, mascotsImg, busImg, boatImg]) => {
        if (!mounted) return;

        const srcX: number[][] = [];
        const srcY: number[][] = [];
        const dstX: number[][] = [];
        const dstY: number[][] = [];

        for (let r = 0; r <= ROWS; r++) {
          srcX[r] = [];
          srcY[r] = [];
          dstX[r] = [];
          dstY[r] = [];
          const v = r / ROWS;
          for (let c = 0; c <= COLS; c++) {
            const u = c / COLS;
            srcX[r][c] = u * SCENE_W;
            srcY[r][c] = MESH_Y0 + v * (FULL_H - MESH_Y0);
            dstX[r][c] = srcX[r][c];
            dstY[r][c] = srcY[r][c];
          }
        }

        const render = (nowMs: number) => {
          if (!mounted) return;
          const t = nowMs / 1000;

          const m = mouseRef.current;
          m.x += (m.targetX - m.x) * 0.08;
          m.y += (m.targetY - m.y) * 0.08;

          const dtCheer = t - cheerTimeRef.current;
          const cheerWave =
            dtCheer >= 0 && dtCheer < 0.9
              ? Math.sin(dtCheer * Math.PI * 3.2) *
                Math.exp(-dtCheer * 3.6) *
                -18
              : 0;

          ctx.clearRect(0, 0, SCENE_W, VIEW_H);
          ctx.save();
          ctx.translate(0, -VIEW_Y_OFFSET);

          // 1. BACKGROUND COASTAL STAGE
          ctx.save();
          ctx.translate(m.x * -8, m.y * -5);
          ctx.drawImage(stageImg, -12, -12, SCENE_W + 24, FULL_H + 24);
          ctx.restore();

          // Animated gliding seabirds
          ctx.save();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.lineWidth = 2.4;
          ctx.lineCap = "round";
          for (let b = 0; b < 2; b++) {
            const bx = ((t * 34 + b * 210) % (SCENE_W + 120)) - 60;
            const by = 248 + b * 24 + Math.sin(t * 2.2 + b) * 8;
            const flap = Math.sin(t * 6.5 + b * 1.7) * 5;
            ctx.beginPath();
            ctx.moveTo(bx - 12, by + flap);
            ctx.quadraticCurveTo(bx - 5, by - 6, bx, by);
            ctx.quadraticCurveTo(bx + 5, by - 6, bx + 12, by + flap);
            ctx.stroke();
          }
          ctx.restore();

          // 2. ANIMATED SAILING PHINISI BOAT
          const boatX = 668 + Math.sin(t * 0.65) * 26 - 12 + m.x * -10;
          const boatY = 265 + Math.cos(t * 1.4) * 5 + m.y * -4;
          const boatRot = Math.sin(t * 1.4) * 0.042;
          const boatW = 176;
          const boatH = 145;

          ctx.save();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(
            boatX + boatW * 0.48,
            boatY + boatH - 10,
            72 + Math.sin(t * 3) * 8,
            5,
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.translate(boatX + boatW * 0.5, boatY + boatH * 0.8);
          ctx.rotate(boatRot);
          ctx.drawImage(boatImg, -boatW * 0.5, -boatH * 0.8, boatW, boatH);
          ctx.restore();

          // 3. ANIMATED OPEN-TRIP CAMPER TOUR BUS
          const busCycle = Math.sin(t * 0.95);
          const busX = 16 + (busCycle + 1) * 9 + m.x * -7;
          const busY =
            472 + (busCycle + 1) * 4 + Math.abs(Math.sin(t * 5.5)) * -3.5;
          const busScale = 1 + (busCycle + 1) * 0.018;
          const busRot = Math.sin(t * 5.5) * 0.018;
          const busW = 144;
          const busH = 120;

          for (let p = 0; p < 2; p++) {
            const age = (t * 1.6 + p * 0.5) % 1;
            ctx.save();
            ctx.fillStyle = `rgba(255, 255, 255, ${(1 - age) * 0.55})`;
            ctx.beginPath();
            ctx.arc(
              busX + busW * 0.92 + age * 18,
              busY + busH * 0.65 - age * 14,
              4 + age * 7,
              0,
              Math.PI * 2
            );
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(busX + busW * 0.5, busY + busH * 0.82);
          ctx.scale(busScale, busScale);
          ctx.rotate(busRot);
          ctx.drawImage(busImg, -busW * 0.5, -busH * 0.82, busW, busH);
          ctx.restore();

          // 4. LIVE2D DEFORMABLE MESH RIGGING ON 100% UTUH THREE MASCOTS
          const bones: BoneInfluence[] = [
            {
              cx: 235,
              cy: 485,
              radius: 155,
              dx: Math.sin(t * 1.9) * 7.5 + m.x * 16,
              dy: Math.sin(t * 3.8) * -6.0 + cheerWave * 0.95 + m.y * 9,
              rot: Math.sin(t * 1.9) * 0.068 + m.x * 0.035,
            },
            {
              cx: 185,
              cy: 800,
              radius: 235,
              dx: Math.sin(t * 1.9 - 0.5) * 6.5 + m.x * 10,
              dy: Math.cos(t * 1.9) * -6.5 + cheerWave * 0.7,
              rot: Math.sin(t * 1.9 - 0.4) * 0.022,
            },
            {
              cx: 445,
              cy: 472,
              radius: 165,
              dx: Math.sin(t * 1.65 + 1.3) * 7.0 + m.x * 20,
              dy: Math.sin(t * 3.3 + 0.7) * -7.5 + cheerWave * 1.15 + m.y * 11,
              rot: Math.sin(t * 1.65 + 1.3) * 0.058 + m.x * 0.04,
            },
            {
              cx: 455,
              cy: 810,
              radius: 245,
              dx: Math.cos(t * 1.65 + 0.8) * 5.5 + m.x * 13,
              dy: Math.sin(t * 2.2 + 0.4) * -7.0 + cheerWave * 0.85,
              rot: Math.sin(t * 1.65 + 0.8) * 0.018,
            },
            {
              cx: 658,
              cy: 492,
              radius: 155,
              dx: Math.sin(t * 2.25 + 2.6) * -8.0 + m.x * 16,
              dy: Math.abs(Math.sin(t * 2.25 + 1.1)) * -10.5 + cheerWave + m.y * 9,
              rot: Math.sin(t * 2.25 + 2.6) * 0.078 + m.x * 0.035,
            },
            {
              cx: 705,
              cy: 805,
              radius: 230,
              dx: Math.sin(t * 2.25 + 2.0) * -6.5 + m.x * 10,
              dy: Math.sin(t * 2.25 + 1.5) * -6.5 + cheerWave * 0.7,
              rot: Math.sin(t * 2.25 + 2.0) * -0.024,
            },
          ];

          for (let r = 0; r <= ROWS; r++) {
            const v = r / ROWS;
            const pinFactor = v > 0.84 ? Math.max(0, 1 - (v - 0.84) / 0.16) : 1;

            for (let c = 0; c <= COLS; c++) {
              const sx = srcX[r][c];
              const sy = srcY[r][c];
              let offX = 0;
              let offY = 0;

              for (let b = 0; b < bones.length; b++) {
                const bone = bones[b];
                const rx = sx - bone.cx;
                const ry = sy - bone.cy;
                const d2 = rx * rx + ry * ry;
                const r2 = bone.radius * bone.radius;
                if (d2 < r2 * 2.6) {
                  const w = Math.exp(-d2 / r2);
                  const cosR = Math.cos(bone.rot * w);
                  const sinR = Math.sin(bone.rot * w);
                  const rotDx = rx * cosR - ry * sinR - rx;
                  const rotDy = rx * sinR + ry * cosR - ry;
                  offX += bone.dx * w + rotDx;
                  offY += bone.dy * w + rotDy;
                }
              }

              dstX[r][c] = sx + offX * pinFactor;
              dstY[r][c] = sy + offY * pinFactor;
            }
          }

          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              drawAffineTriangle(
                ctx,
                mascotsImg,
                srcX[r][c],
                srcY[r][c],
                srcX[r][c + 1],
                srcY[r][c + 1],
                srcX[r + 1][c],
                srcY[r + 1][c],
                dstX[r][c],
                dstY[r][c],
                dstX[r][c + 1],
                dstY[r][c + 1],
                dstX[r + 1][c],
                dstY[r + 1][c]
              );
              drawAffineTriangle(
                ctx,
                mascotsImg,
                srcX[r][c + 1],
                srcY[r][c + 1],
                srcX[r + 1][c + 1],
                srcY[r + 1][c + 1],
                srcX[r + 1][c],
                srcY[r + 1][c],
                dstX[r][c + 1],
                dstY[r][c + 1],
                dstX[r + 1][c + 1],
                dstY[r + 1][c + 1],
                dstX[r + 1][c],
                dstY[r + 1][c]
              );
            }
          }

          // Camera flash starburst
          const flashPhase = (t * 0.24) % 1;
          if (flashPhase > 0.88 && flashPhase < 0.96) {
            const norm = 1 - Math.abs(flashPhase - 0.92) / 0.04;
            const camX = 452 + bones[3].dx * 0.8;
            const camY = 964 + bones[3].dy * 0.8;
            ctx.save();
            const fGrad = ctx.createRadialGradient(
              camX,
              camY,
              2,
              camX,
              camY,
              52 * norm
            );
            fGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * norm})`);
            fGrad.addColorStop(0.4, `rgba(254, 243, 199, ${0.55 * norm})`);
            fGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = fGrad;
            ctx.beginPath();
            ctx.arc(camX, camY, 54, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.restore();
          rafId = requestAnimationFrame(render);
        };

        rafId = requestAnimationFrame(render);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseRef.current.targetX = (e.clientX - rect.left) / rect.width - 0.5;
    mouseRef.current.targetY = (e.clientY - rect.top) / rect.height - 0.5;
  };

  const handleLeave = () => {
    mouseRef.current.targetX = 0;
    mouseRef.current.targetY = 0;
  };

  return (
    <canvas
      ref={canvasRef}
      width={SCENE_W}
      height={VIEW_H}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className="w-full h-full object-cover object-top block"
    />
  );
}

"use client";

import React, { useEffect, useRef } from "react";

export interface NusantaraSlide {
  id: string;
  num: string;
  title: string;
  region: string;
  src: string;
  /** 0 = ocean waves, 1 = volcano morning mist, 2 = calm lake reflection, 3 = sunlit rice terrace breeze */
  effectMode: 0 | 1 | 2 | 3;
}

export const NUSANTARA_SLIDES: NusantaraSlide[] = [
  {
    id: "raja-ampat",
    num: "01",
    title: "Kepulauan Raja Ampat",
    region: "Papua Barat Daya",
    src: "/indonesia/01-raja-ampat.jpg",
    effectMode: 0,
  },
  {
    id: "bromo",
    num: "02",
    title: "Gunung Bromo & Semeru",
    region: "Jawa Timur",
    src: "/indonesia/02-bromo.jpg",
    effectMode: 1,
  },
  {
    id: "pura-ulun-danu",
    num: "03",
    title: "Pura Ulun Danu Beratan",
    region: "Bedugul, Bali",
    src: "/indonesia/05-nusa-penida.jpg",
    effectMode: 2,
  },
  {
    id: "tebing-penida",
    num: "04",
    title: "Tebing Pantai Kepulauan",
    region: "Nusa Penida & NTT",
    src: "/indonesia/04-labuan-bajo.jpg",
    effectMode: 0,
  },
  {
    id: "subak-bali",
    num: "05",
    title: "Terasering Subak Nusantara",
    region: "Ubud, Bali",
    src: "/indonesia/03-pura-bali.jpg",
    effectMode: 3,
  },
];

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform vec2 uSizeA;
uniform vec2 uSizeB;
uniform float uModeA;
uniform float uModeB;
uniform float uMix;
uniform float uTime;
uniform vec2 uRes;

vec2 getCoverUv(vec2 uv, vec2 screenRes, vec2 imgRes, float zoom) {
  float screenAspect = screenRes.x / max(screenRes.y, 1.0);
  float imgAspect = imgRes.x / max(imgRes.y, 1.0);
  vec2 scale = vec2(1.0);
  if (screenAspect > imgAspect) {
    scale.y = imgAspect / screenAspect;
  } else {
    scale.x = screenAspect / imgAspect;
  }
  return (uv - 0.5) * (scale / zoom) + 0.5;
}

vec3 sampleLivingSlide(sampler2D tex, vec2 imgSize, float mode, float t) {
  float zoom = 1.03 + 0.025 * sin(t * 0.18);
  vec2 baseUv = getCoverUv(vUv, uRes, imgSize, zoom);
  vec4 orig = texture2D(tex, baseUv);

  // MODE 0: Ocean & Turquoise Island Waves
  if (mode < 0.5) {
    float horizonMask = smoothstep(0.28, 0.42, baseUv.y);
    float blueness = orig.b - max(orig.r * 1.03, orig.g * 0.72);
    float waterMask = horizonMask * smoothstep(0.018, 0.12, blueness);
    float depth = clamp((baseUv.y - 0.30) / 0.70, 0.0, 1.0);
    float freq = mix(48.0, 15.0, pow(depth, 0.65));
    float amp = mix(0.0014, 0.0065, depth) * waterMask;

    float w1 = sin(baseUv.y * freq * 2.1 + baseUv.x * 7.0 - t * 1.85);
    float w2 = cos(baseUv.x * freq * 1.35 - baseUv.y * 11.0 + t * 1.35);
    float w3 = sin((baseUv.x * 1.4 + baseUv.y * 2.2) * freq * 1.6 - t * 2.4);

    vec2 disp = vec2((w1 * 0.55 + w2 * 0.45) * amp, (w2 * 0.4 + w3 * 0.6) * amp * 0.75);
    vec4 ref = texture2D(tex, clamp(baseUv + disp, vec2(0.001), vec2(0.999)));
    float refBlue = ref.b - max(ref.r * 1.03, ref.g * 0.72);
    vec3 col = mix(orig.rgb, ref.rgb, waterMask * smoothstep(0.0, 0.06, refBlue));

    float glint = pow(max(0.0, w1 * 0.5 + w3 * 0.5), 3.2) * waterMask * mix(0.04, 0.15, depth);
    return col + vec3(0.9, 0.98, 1.0) * glint;
  }

  // MODE 1: Bromo Volcano Sea-of-Mist Drifting Clouds
  if (mode < 1.5) {
    float mistZone = smoothstep(0.50, 0.74, baseUv.y);
    float grayness = 1.0 - (max(orig.r, max(orig.g, orig.b)) - min(orig.r, min(orig.g, orig.b)));
    float mistMask = mistZone * smoothstep(0.55, 0.85, grayness);
    vec2 drift = vec2(sin(baseUv.y * 12.0 + t * 0.55) * 0.006 + t * 0.003, cos(baseUv.x * 9.0 - t * 0.4) * 0.002) * mistMask;
    vec2 mUv = clamp(baseUv + vec2(mod(drift.x, 0.03) - 0.015, drift.y), vec2(0.002), vec2(0.998));
    vec3 col = mix(orig.rgb, texture2D(tex, mUv).rgb, mistMask * 0.65);
    float veil = (0.5 + 0.5 * sin(baseUv.x * 8.0 - t * 0.7 + baseUv.y * 6.0)) * mistMask * 0.055;
    return col + vec3(0.95, 0.96, 1.0) * veil;
  }

  // MODE 2: Pura Ulun Danu Calm Lake Mirror Ripples
  if (mode < 2.5) {
    float lakeZone = smoothstep(0.53, 0.62, baseUv.y);
    float depth = clamp((baseUv.y - 0.53) / 0.47, 0.0, 1.0);
    float r1 = sin(baseUv.y * mix(75.0, 24.0, depth) - t * 2.1 + baseUv.x * 5.0);
    float r2 = cos(baseUv.y * mix(55.0, 18.0, depth) + t * 1.5 - baseUv.x * 8.0);
    vec2 disp = vec2((r1 * 0.6 + r2 * 0.4) * 0.0055 * depth * lakeZone, r1 * 0.0018 * depth * lakeZone);
    vec3 col = texture2D(tex, clamp(baseUv + disp, vec2(0.002), vec2(0.998))).rgb;
    float shimmer = pow(max(0.0, r1), 4.0) * lakeZone * 0.06;
    return col + vec3(1.0, 0.95, 0.86) * shimmer;
  }

  // MODE 3: Lush Subak Rice Terrace Gentle Breeze & Morning Sunbeam
  float leafSway = sin(baseUv.y * 16.0 + baseUv.x * 12.0 + t * 1.5) * 0.0016;
  vec3 col = texture2D(tex, clamp(baseUv + vec2(leafSway, leafSway * 0.4), vec2(0.002), vec2(0.998))).rgb;
  float sunbeam = (0.5 + 0.5 * sin((baseUv.x + baseUv.y) * 4.0 - t * 0.6)) * 0.04;
  return col + vec3(0.98, 1.0, 0.85) * sunbeam;
}

void main() {
  vec3 colA = sampleLivingSlide(uTexA, uSizeA, uModeA, uTime);
  vec3 colB = sampleLivingSlide(uTexB, uSizeB, uModeB, uTime);
  float m = smoothstep(0.0, 1.0, clamp(uMix, 0.0, 1.0));
  gl_FragColor = vec4(mix(colA, colB, m), 1.0);
}
`;

export function RealOceanBackdrop({
  activeIndex = 0,
}: {
  activeIndex?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    fromIdx: 0,
    toIdx: 0,
    mix: 1,
    transitionStart: 0,
  });

  useEffect(() => {
    const st = stateRef.current;
    if (activeIndex !== st.toIdx) {
      st.fromIdx = st.mix >= 0.99 ? st.toIdx : st.toIdx;
      st.toIdx = activeIndex;
      st.mix = 0;
      st.transitionStart = performance.now();
    }
  }, [activeIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext("webgl", { alpha: false, antialias: false }) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTexA = gl.getUniformLocation(prog, "uTexA");
    const uTexB = gl.getUniformLocation(prog, "uTexB");
    const uSizeA = gl.getUniformLocation(prog, "uSizeA");
    const uSizeB = gl.getUniformLocation(prog, "uSizeB");
    const uModeA = gl.getUniformLocation(prog, "uModeA");
    const uModeB = gl.getUniformLocation(prog, "uModeB");
    const uMix = gl.getUniformLocation(prog, "uMix");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uRes = gl.getUniformLocation(prog, "uRes");

    interface LoadedSlideTex {
      tex: WebGLTexture | null;
      w: number;
      h: number;
      ready: boolean;
    }

    const textures: LoadedSlideTex[] = NUSANTARA_SLIDES.map(() => ({
      tex: gl.createTexture(),
      w: 2200,
      h: 1467,
      ready: false,
    }));

    let mounted = true;
    let rafId = 0;

    NUSANTARA_SLIDES.forEach((slide, idx) => {
      const im = new Image();
      im.onload = () => {
        if (!mounted) return;
        const entry = textures[idx];
        entry.w = im.naturalWidth || 2200;
        entry.h = im.naturalHeight || 1467;
        gl.bindTexture(gl.TEXTURE_2D, entry.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        entry.ready = true;
      };
      im.src = slide.src;
    });

    const resize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    window.addEventListener("resize", resize);

    const loop = (now: number) => {
      if (!mounted) return;
      const st = stateRef.current;
      if (st.mix < 1) {
        st.mix = Math.min(1, (now - st.transitionStart) / 950);
      }

      const entryA = textures[st.fromIdx] || textures[0];
      const entryB = textures[st.toIdx] || textures[0];

      if (entryA.ready || entryB.ready) {
        const safeA = entryA.ready ? entryA : entryB;
        const safeB = entryB.ready ? entryB : entryA;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, safeA.tex);
        gl.uniform1i(uTexA, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, safeB.tex);
        gl.uniform1i(uTexB, 1);

        gl.uniform2f(uSizeA, safeA.w, safeA.h);
        gl.uniform2f(uSizeB, safeB.w, safeB.h);
        gl.uniform1f(
          uModeA,
          NUSANTARA_SLIDES[st.fromIdx]?.effectMode ?? 0
        );
        gl.uniform1f(
          uModeB,
          NUSANTARA_SLIDES[st.toIdx]?.effectMode ?? 0
        );
        gl.uniform1f(uMix, st.mix);
        gl.uniform1f(uTime, now * 0.001);
        gl.uniform2f(uRes, canvas.width, canvas.height);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const currentSlide = NUSANTARA_SLIDES[activeIndex] || NUSANTARA_SLIDES[0];

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#0e2a2f]">
      <img
        src={currentSlide.src}
        alt={currentSlide.title}
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />
      {/* Editorial Wonderful-Indonesia style dark-teal atmospheric vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(10, 30, 34, 0.28) 0%, rgba(10, 30, 34, 0.14) 48%, rgba(8, 22, 24, 0.62) 100%)",
        }}
      />
    </div>
  );
}

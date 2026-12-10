import React, { useEffect, useRef } from 'react';

export type RideFocus = 'all' | 'car' | 'bike' | 'lorry';
export type RideSpeedPreset = 'cruise' | 'highway' | 'express';

interface LiveHighwayRideProps {
  focus: RideFocus;
  isPlaying: boolean;
  speedPreset: RideSpeedPreset;
  onSelectVehicle?: (vehicle: 'car' | 'bike' | 'lorry') => void;
}

const SPEED_MULTIPLIERS: Record<RideSpeedPreset, number> = {
  cruise: 0.72,
  highway: 1.05,
  express: 1.48,
};

interface SkylineBuilding {
  x: number;
  w: number;
  h: number;
  windows: { rx: number; ry: number; lit: boolean }[];
}

function drawSpinningWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  spokes: number,
  caliperColor: string,
  isHeavyTruck = false
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Tire outer rubber
  const tireGrad = ctx.createRadialGradient(0, 0, radius * 0.52, 0, 0, radius);
  tireGrad.addColorStop(0, '#1e293b');
  tireGrad.addColorStop(0.7, '#0f172a');
  tireGrad.addColorStop(1, '#020617');
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = tireGrad;
  ctx.fill();

  // Subtle sidewall specular ring
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = Math.max(1, radius * 0.06);
  ctx.stroke();

  const rimRadius = radius * (isHeavyTruck ? 0.58 : 0.65);

  // Dark inner brake well
  ctx.beginPath();
  ctx.arc(0, 0, rimRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#090f1d';
  ctx.fill();

  // Brake disc + caliper (stationary, behind spokes)
  if (!isHeavyTruck) {
    ctx.beginPath();
    ctx.arc(0, 0, rimRadius * 0.74, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
    ctx.lineWidth = Math.max(1.5, radius * 0.12);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, rimRadius * 0.75, -0.55, 0.35);
    ctx.strokeStyle = caliperColor;
    ctx.lineWidth = Math.max(2, radius * 0.16);
    ctx.stroke();
  }

  // Rotating alloy spokes / lug hub
  ctx.save();
  ctx.rotate(angle);

  ctx.strokeStyle = isHeavyTruck ? '#cbd5e1' : '#e2e8f0';
  ctx.lineWidth = Math.max(1.5, radius * (isHeavyTruck ? 0.08 : 0.1));
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes;
    if (isHeavyTruck) {
      // Heavy steel lug bolts around outer dish
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * rimRadius * 0.62,
        Math.sin(a) * rimRadius * 0.62,
        Math.max(1.4, radius * 0.065),
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rimRadius * 0.92, Math.sin(a) * rimRadius * 0.92);
      ctx.stroke();
    }
  }

  // Center hubcap
  ctx.beginPath();
  ctx.arc(0, 0, rimRadius * (isHeavyTruck ? 0.36 : 0.26), 0, Math.PI * 2);
  ctx.fillStyle = isHeavyTruck ? '#94a3b8' : '#3b82f6';
  ctx.fill();
  ctx.restore();

  // Outer rim ring highlight
  ctx.beginPath();
  ctx.arc(0, 0, rimRadius, 0, Math.PI * 2);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(1.4, radius * 0.075);
  ctx.stroke();

  ctx.restore();
}

function drawHeadlightCone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  spread: number,
  tint: string
) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const grad = ctx.createLinearGradient(x, y, x + length, y);
  grad.addColorStop(0, tint);
  grad.addColorStop(0.45, 'rgba(191, 219, 254, 0.16)');
  grad.addColorStop(1, 'rgba(191, 219, 254, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + length, y - spread * 0.45);
  ctx.lineTo(x + length, y + spread);
  ctx.lineTo(x, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLorry(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wheelAngle: number,
  time: number
) {
  ctx.save();
  const bounce = Math.sin(time * 4.8) * 1.1;
  ctx.translate(x, y + bounce * scale);
  ctx.scale(scale, scale);

  // Ground contact shadow
  const shadowGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, 220);
  shadowGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  shadowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, 215, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headlight volumetric beam
  drawHeadlightCone(ctx, 196, -34, 240, 74, 'rgba(254, 249, 195, 0.46)');

  // Heavy Chassis Frame Rails
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-195, -42, 385, 22);

  // Under-chassis aluminum diesel fuel tank & battery box
  const tankGrad = ctx.createLinearGradient(0, -40, 0, -18);
  tankGrad.addColorStop(0, '#e2e8f0');
  tankGrad.addColorStop(0.5, '#94a3b8');
  tankGrad.addColorStop(1, '#475569');
  ctx.fillStyle = tankGrad;
  ctx.beginPath();
  ctx.roundRect(14, -38, 52, 20, 5);
  ctx.fill();

  // Cargo Container Box (Navy + Silver + ARUL JOTHI Livery)
  const boxGrad = ctx.createLinearGradient(0, -162, 0, -40);
  boxGrad.addColorStop(0, '#f8fafc');
  boxGrad.addColorStop(0.58, '#e2e8f0');
  boxGrad.addColorStop(0.59, '#0b162c');
  boxGrad.addColorStop(1, '#081123');
  ctx.fillStyle = boxGrad;
  ctx.beginPath();
  ctx.roundRect(-200, -162, 276, 122, [6, 6, 2, 2]);
  ctx.fill();

  // Electric blue horizontal accent stripe on container
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(-200, -94, 276, 8);

  // Subtle vertical corrugation ribs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  for (let rx = -188; rx < 64; rx += 18) {
    ctx.fillRect(rx, -158, 3, 62);
  }

  // Crisp Livery Typography
  ctx.fillStyle = '#0b162c';
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ARUL JOTHI', -180, -126);
  ctx.fillStyle = '#1d4ed8';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('AUTO CONSULTING · RTO FLEET', -180, -108);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText('NATIONAL PERMIT  ·  7373531010', -180, -60);

  // Heavy-Duty Cab-Over-Engine Truck Cab
  const cabGrad = ctx.createLinearGradient(82, -168, 198, -28);
  cabGrad.addColorStop(0, '#2563eb');
  cabGrad.addColorStop(0.55, '#1d4ed8');
  cabGrad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = cabGrad;
  ctx.beginPath();
  ctx.moveTo(82, -40);
  ctx.lineTo(82, -166);
  ctx.lineTo(138, -166);
  ctx.quadraticCurveTo(176, -164, 186, -126);
  ctx.lineTo(196, -72);
  ctx.quadraticCurveTo(200, -40, 192, -30);
  ctx.lineTo(82, -30);
  ctx.closePath();
  ctx.fill();

  // Aerodynamic cab roof spoiler
  ctx.fillStyle = '#1e40af';
  ctx.beginPath();
  ctx.moveTo(82, -166);
  ctx.lineTo(82, -184);
  ctx.quadraticCurveTo(118, -180, 144, -166);
  ctx.closePath();
  ctx.fill();

  // Windshield & Side Window Glass
  const glassGrad = ctx.createLinearGradient(120, -152, 186, -100);
  glassGrad.addColorStop(0, '#0f172a');
  glassGrad.addColorStop(0.45, '#38bdf8');
  glassGrad.addColorStop(0.55, '#0f172a');
  glassGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = glassGrad;

  // Front windshield
  ctx.beginPath();
  ctx.moveTo(154, -148);
  ctx.lineTo(178, -144);
  ctx.lineTo(188, -102);
  ctx.lineTo(154, -102);
  ctx.closePath();
  ctx.fill();

  // Side cab door window
  ctx.beginPath();
  ctx.moveTo(106, -146);
  ctx.lineTo(146, -146);
  ctx.lineTo(146, -102);
  ctx.lineTo(106, -110);
  ctx.closePath();
  ctx.fill();

  // Front Chrome Grille Slats
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(172, -88, 22, 34, 3);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  for (let gy = -82; gy <= -62; gy += 6) {
    ctx.fillRect(175, gy, 18, 2.5);
  }

  // Front Steel Bumper & Glowing LED Headlight
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(166, -42, 34, 14, 3);
  ctx.fill();

  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.roundRect(188, -40, 11, 8, 2);
  ctx.fill();

  // Glowing Amber Roof Beacon & Side Marker Lights
  const beaconPulse = 0.7 + Math.sin(time * 8) * 0.3;
  ctx.fillStyle = `rgba(245, 158, 11, ${beaconPulse})`;
  ctx.beginPath();
  ctx.arc(154, -168, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  for (const mx of [-170, -100, -30, 40]) {
    ctx.fillRect(mx, -41, 6, 3);
  }

  // Rear Ruby Tail Light
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-201, -50, 5, 11);

  // Wheel arches cut
  const wheelY = -23;
  const wheelR = 23;
  for (const wx of [-146, -92, 134]) {
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelR + 4, Math.PI, 0);
    ctx.fillStyle = '#020617';
    ctx.fill();
    drawSpinningWheel(ctx, wx, wheelY, wheelR, wheelAngle, 8, '#ef4444', true);
  }

  ctx.restore();
}

function drawSedanCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wheelAngle: number,
  time: number,
  isBraking: boolean
) {
  ctx.save();
  const bounce = Math.sin(time * 6.4 + 0.7) * 1.1;
  ctx.translate(x, y + bounce * scale);
  ctx.scale(scale, scale);

  // Contact ambient shadow
  const shadowGrad = ctx.createRadialGradient(0, 0, 15, 0, 0, 148);
  shadowGrad.addColorStop(0, 'rgba(2, 6, 23, 0.75)');
  shadowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, 142, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headlight volumetric beam
  drawHeadlightCone(ctx, 128, -28, 220, 62, 'rgba(224, 242, 254, 0.52)');

  // Sleek Fastback Sedan Body Silhouette
  const paintGrad = ctx.createLinearGradient(-130, -82, 130, -14);
  paintGrad.addColorStop(0, '#1e3a8a');
  paintGrad.addColorStop(0.35, '#2563eb');
  paintGrad.addColorStop(0.6, '#60a5fa');
  paintGrad.addColorStop(0.75, '#1d4ed8');
  paintGrad.addColorStop(1, '#0f172a');

  ctx.fillStyle = paintGrad;
  ctx.beginPath();
  ctx.moveTo(-124, -18);
  ctx.lineTo(-128, -42);
  ctx.quadraticCurveTo(-126, -54, -110, -56);
  ctx.lineTo(-80, -58);
  ctx.quadraticCurveTo(-48, -82, -4, -84);
  ctx.quadraticCurveTo(32, -84, 62, -55);
  ctx.quadraticCurveTo(106, -52, 126, -42);
  ctx.quadraticCurveTo(132, -32, 128, -18);
  ctx.closePath();
  ctx.fill();

  // Sculpted side character highlight line
  ctx.beginPath();
  ctx.moveTo(-114, -44);
  ctx.quadraticCurveTo(0, -48, 114, -38);
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lower dark aerodynamic skirt
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-118, -21, 240, 6);

  // Tinted Greenhouse Glass Windows + Chrome Trim
  const glassGrad = ctx.createLinearGradient(-50, -80, 48, -50);
  glassGrad.addColorStop(0, '#0f172a');
  glassGrad.addColorStop(0.45, '#38bdf8');
  glassGrad.addColorStop(0.55, '#0f172a');
  glassGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(-66, -55);
  ctx.quadraticCurveTo(-42, -77, -4, -79);
  ctx.quadraticCurveTo(26, -79, 52, -54);
  ctx.closePath();
  ctx.fill();

  // B-Pillar & Chrome Window Frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-6, -79, 6, 25);

  // Side mirror
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.roundRect(42, -56, 11, 7, 3);
  ctx.fill();

  // Sharp LED Headlight
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(108, -36);
  ctx.lineTo(127, -34);
  ctx.lineTo(124, -27);
  ctx.lineTo(106, -30);
  ctx.closePath();
  ctx.fill();

  // Ruby LED Taillight (brighter when easing speed)
  ctx.fillStyle = isBraking ? '#ff3b3b' : '#dc2626';
  ctx.beginPath();
  ctx.roundRect(-128, -46, 12, 7, 2);
  ctx.fill();
  if (isBraking) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const brakeGlow = ctx.createRadialGradient(-126, -42, 2, -126, -42, 22);
    brakeGlow.addColorStop(0, 'rgba(239, 68, 68, 0.75)');
    brakeGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = brakeGlow;
    ctx.beginPath();
    ctx.arc(-126, -42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Wheel arches & spinning 5-spoke wheels
  const wheelY = -19;
  const wheelR = 20;
  for (const wx of [-78, 80]) {
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelR + 4, Math.PI, 0);
    ctx.fillStyle = '#020617';
    ctx.fill();
    drawSpinningWheel(ctx, wx, wheelY, wheelR, wheelAngle, 5, '#ef4444', false);
  }

  ctx.restore();
}

function drawMotorcycleAndRider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wheelAngle: number,
  time: number,
  leanTilt: number
) {
  ctx.save();
  const bounce = Math.abs(Math.sin(time * 7.6)) * 1.2;
  ctx.translate(x, y + bounce * scale);
  ctx.scale(scale, scale);

  // Ground shadow
  const shadowGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 86);
  shadowGrad.addColorStop(0, 'rgba(2, 6, 23, 0.78)');
  shadowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, 82, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Motorcycle headlight cone
  drawHeadlightCone(ctx, 56, -48, 175, 48, 'rgba(224, 242, 254, 0.56)');

  // Slight dynamic riding posture shift
  ctx.rotate(leanTilt * 0.03);

  // Rear Swingarm & Engine Block
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-46, -20);
  ctx.lineTo(10, -28);
  ctx.lineTo(18, -46);
  ctx.lineTo(-16, -48);
  ctx.closePath();
  ctx.fill();

  // Chrome Swept Exhaust Pipe
  const exGrad = ctx.createLinearGradient(-56, -24, 6, -16);
  exGrad.addColorStop(0, '#f8fafc');
  exGrad.addColorStop(1, '#64748b');
  ctx.strokeStyle = exGrad;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, -22);
  ctx.lineTo(-24, -20);
  ctx.lineTo(-56, -32);
  ctx.stroke();

  // Telescopic Chrome Front Fork
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(46, -18);
  ctx.lineTo(26, -62);
  ctx.stroke();

  // Sculpted Sport Fuel Tank & Fairing (Amber Gold + Deep Navy)
  const tankGrad = ctx.createLinearGradient(-20, -64, 48, -40);
  tankGrad.addColorStop(0, '#f59e0b');
  tankGrad.addColorStop(0.55, '#fbbf24');
  tankGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = tankGrad;
  ctx.beginPath();
  ctx.moveTo(-48, -44);
  ctx.lineTo(-16, -46);
  ctx.quadraticCurveTo(8, -68, 36, -60);
  ctx.lineTo(52, -46);
  ctx.lineTo(24, -36);
  ctx.lineTo(-34, -38);
  ctx.closePath();
  ctx.fill();

  // Tinted Windshield Visor & Glowing Headlamp
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(34, -62);
  ctx.quadraticCurveTo(46, -74, 54, -60);
  ctx.lineTo(44, -54);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(52, -49, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Tail Lamp
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-52, -46, 7, 4);

  // RIDER (Realistic Sport Riding Silhouette)
  // Rider leg & boot on rearset
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, -48);
  ctx.lineTo(-4, -36);
  ctx.lineTo(-14, -22);
  ctx.stroke();

  // Rider aerodynamic jacket torso
  const jacketGrad = ctx.createLinearGradient(-22, -82, 22, -48);
  jacketGrad.addColorStop(0, '#1e293b');
  jacketGrad.addColorStop(0.6, '#334155');
  jacketGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = jacketGrad;
  ctx.beginPath();
  ctx.moveTo(-22, -48);
  ctx.quadraticCurveTo(-8, -82, 18, -78);
  ctx.quadraticCurveTo(26, -72, 18, -56);
  ctx.lineTo(-10, -46);
  ctx.closePath();
  ctx.fill();

  // Rider arm reaching handlebar
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(12, -72);
  ctx.lineTo(20, -61);
  ctx.lineTo(31, -60);
  ctx.stroke();

  // Rider Full-Face Helmet & Tinted Visor
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(21, -86, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(23, -90);
  ctx.lineTo(32, -88);
  ctx.lineTo(31, -81);
  ctx.lineTo(22, -82);
  ctx.closePath();
  ctx.fill();

  // Spinning Front & Rear Motorcycle Wheels
  drawSpinningWheel(ctx, -46, -18, 18, wheelAngle, 6, '#f59e0b', false);
  drawSpinningWheel(ctx, 46, -18, 18, wheelAngle, 6, '#f59e0b', false);

  ctx.restore();
}

export const LiveHighwayRide: React.FC<LiveHighwayRideProps> = ({
  focus,
  isPlaying,
  speedPreset,
  onSelectVehicle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const focusRef = useRef<RideFocus>(focus);
  const playingRef = useRef<boolean>(isPlaying);
  const speedRef = useRef<RideSpeedPreset>(speedPreset);
  const onSelectRef = useRef(onSelectVehicle);

  // Store screen hitboxes of the 3 vehicles for click-to-follow
  const hitBoxesRef = useRef<
    { id: 'car' | 'bike' | 'lorry'; x: number; y: number; w: number; h: number }[]
  >([]);

  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = speedPreset;
  }, [speedPreset]);

  useEffect(() => {
    onSelectRef.current = onSelectVehicle;
  }, [onSelectVehicle]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Deterministic procedural skyline buildings
    const skyline: SkylineBuilding[] = Array.from({ length: 24 }, (_, idx) => {
      const w = 34 + ((idx * 19) % 44);
      const h = 42 + ((idx * 37) % 105);
      const windows: { rx: number; ry: number; lit: boolean }[] = [];
      for (let wy = 10; wy < h - 10; wy += 12) {
        for (let wx = 6; wx < w - 8; wx += 9) {
          windows.push({
            rx: wx,
            ry: wy,
            lit: ((idx + wx + wy) * 13) % 5 === 0,
          });
        }
      }
      return { x: idx * 72, w, h, windows };
    });

    const speedStreaks = Array.from({ length: 22 }, (_, i) => ({
      x: (i * 97) % 1200,
      y: 0.45 + ((i * 13) % 48) / 100,
      len: 28 + (i % 5) * 18,
      speed: 1.4 + (i % 4) * 0.35,
    }));

    let width = 800;
    let height = 480;
    let dpr = 1;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = Math.max(parent.clientWidth, 320);
      height = Math.max(parent.clientHeight, 320);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    // Smooth camera state (pan + zoom tracking selected vehicle)
    let camZoom = 1;
    let camCenterX = 0.5;
    let camCenterY = 0.58;

    let simTime = 0;
    let worldTravel = 0;
    let wheelAngle = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.06);

      const activeSpeed = prefersReducedMotion
        ? 0.25
        : playingRef.current
        ? SPEED_MULTIPLIERS[speedRef.current]
        : 0;

      simTime += dt * activeSpeed;
      const pxPerSec = 310 * activeSpeed;
      worldTravel += pxPerSec * dt;
      wheelAngle += (pxPerSec / 22) * dt;

      // Vehicle world positions in normalized scene coordinates
      const baseScale = Math.min(width / 820, height / 460);
      const roadTop = height * 0.56;
      const roadBottom = height;

      // Dynamic overtaking & riding positions!
      const lorryX = width * 0.34 + Math.sin(simTime * 0.45) * width * 0.035;
      const lorryY = roadTop + (roadBottom - roadTop) * 0.26;
      const lorryScale = Math.max(0.76, baseScale * 0.98);

      const carSurge = Math.sin(simTime * 0.72 + 0.8);
      const carX = width * 0.64 + carSurge * width * 0.095;
      const carY = roadTop + (roadBottom - roadTop) * 0.56;
      const carScale = Math.max(0.82, baseScale * 1.06);
      const carBraking = Math.cos(simTime * 0.72 + 0.8) < -0.55;

      const bikeWave = Math.cos(simTime * 1.05);
      const bikeX = width * 0.48 + bikeWave * width * 0.11;
      const bikeY = roadTop + (roadBottom - roadTop) * 0.83;
      const bikeScale = Math.max(0.84, baseScale * 1.08);
      const bikeLean = Math.sin(simTime * 1.05);

      // Update camera tracking smoothly toward focused vehicle
      let goalZoom = 1.0;
      let goalCX = width * 0.5;
      let goalCY = height * 0.55;
      const currentFocus = focusRef.current;

      if (currentFocus === 'lorry') {
        goalZoom = 1.38;
        goalCX = lorryX + 10;
        goalCY = lorryY - 56 * lorryScale;
      } else if (currentFocus === 'car') {
        goalZoom = 1.52;
        goalCX = carX + 12;
        goalCY = carY - 34 * carScale;
      } else if (currentFocus === 'bike') {
        goalZoom = 1.62;
        goalCX = bikeX + 10;
        goalCY = bikeY - 38 * bikeScale;
      }

      const damp = 1 - Math.exp(-5.2 * dt);
      camZoom += (goalZoom - camZoom) * damp;
      camCenterX += (goalCX - camCenterX) * damp;
      camCenterY += (goalCY - camCenterY) * damp;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Apply camera zoom & focus transform
      ctx.translate(width * 0.5, height * 0.55);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-camCenterX, -camCenterY);

      // 1. Twilight Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, -140, 0, roadTop);
      skyGrad.addColorStop(0, '#030816');
      skyGrad.addColorStop(0.55, '#0b1b3b');
      skyGrad.addColorStop(0.86, '#172e5c');
      skyGrad.addColorStop(1, '#2a416b');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-width, -height, width * 3, roadTop + height);

      // Subtle horizon sunset ribbon glow
      const horizonGlow = ctx.createLinearGradient(0, roadTop - 48, 0, roadTop + 8);
      horizonGlow.addColorStop(0, 'rgba(59, 130, 246, 0)');
      horizonGlow.addColorStop(0.65, 'rgba(245, 158, 11, 0.14)');
      horizonGlow.addColorStop(1, 'rgba(37, 99, 235, 0.25)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(-width, roadTop - 48, width * 3, 58);

      // 2. Parallax City Skyline
      const skySpan = skyline.length * 72;
      const skyScroll = (worldTravel * 0.08) % skySpan;
      for (let pass = -1; pass <= 1; pass++) {
        for (const b of skyline) {
          const bx = b.x - skyScroll + pass * skySpan;
          if (bx + b.w < -width || bx > width * 2) continue;
          const by = roadTop - b.h;
          ctx.fillStyle = '#071126';
          ctx.fillRect(bx, by, b.w, b.h);
          for (const win of b.windows) {
            ctx.fillStyle = win.lit
              ? 'rgba(253, 224, 71, 0.42)'
              : 'rgba(148, 163, 184, 0.1)';
            ctx.fillRect(bx + win.rx, by + win.ry, 4, 5);
          }
        }
      }

      // 3. Highway Steel Guardrail & Glowing Streetlamps (0.65x Parallax)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-width, roadTop - 16, width * 3, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-width, roadTop - 13, width * 3, 4);

      const lampSpacing = 220;
      const lampScroll = (worldTravel * 0.72) % lampSpacing;
      for (let lx = -lampSpacing - lampScroll; lx < width * 2; lx += lampSpacing) {
        // Guardrail posts
        ctx.fillStyle = '#475569';
        ctx.fillRect(lx, roadTop - 15, 4, 15);

        // Tall Highway Streetlamp Pole
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx + 18, roadTop - 122, 4, 122);
        ctx.fillRect(lx + 18, roadTop - 122, 22, 3);

        // Lamp glow halo
        const lampGlow = ctx.createRadialGradient(
          lx + 38,
          roadTop - 118,
          2,
          lx + 38,
          roadTop - 118,
          44
        );
        lampGlow.addColorStop(0, 'rgba(147, 197, 253, 0.85)');
        lampGlow.addColorStop(0.3, 'rgba(59, 130, 246, 0.25)');
        lampGlow.addColorStop(1, 'rgba(59, 130, 246, 0)');
        ctx.fillStyle = lampGlow;
        ctx.beginPath();
        ctx.arc(lx + 38, roadTop - 118, 44, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Multi-Lane Expressway Asphalt Deck
      const roadGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom + height);
      roadGrad.addColorStop(0, '#0f172a');
      roadGrad.addColorStop(0.35, '#111c33');
      roadGrad.addColorStop(1, '#050b18');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(-width, roadTop, width * 3, roadBottom - roadTop + height);

      // Top & Bottom Shoulder Lines
      ctx.fillStyle = 'rgba(96, 165, 250, 0.45)';
      ctx.fillRect(-width, roadTop + 3, width * 3, 3);

      // Scrolling Dashed Lane Dividers (between Lane 1/2 and Lane 2/3)
      const dashCycle = 110;
      const dashLen = 48;
      const dashScroll = worldTravel % dashCycle;
      const laneLineY1 = roadTop + (roadBottom - roadTop) * 0.38;
      const laneLineY2 = roadTop + (roadBottom - roadTop) * 0.69;

      ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
      for (let dx = -dashCycle - dashScroll; dx < width * 2; dx += dashCycle) {
        ctx.fillRect(dx, laneLineY1, dashLen, 3);
        ctx.fillRect(dx + 22, laneLineY2, dashLen * 1.15, 3.5);
      }

      // 5. Render Vehicles Back-to-Front (Lorry -> Car -> Bike) & Track Hitboxes
      drawLorry(ctx, lorryX, lorryY, lorryScale, wheelAngle * 0.92, simTime);
      drawSedanCar(ctx, carX, carY, carScale, wheelAngle * 1.08, simTime, carBraking);
      drawMotorcycleAndRider(
        ctx,
        bikeX,
        bikeY,
        bikeScale,
        wheelAngle * 1.16,
        simTime,
        bikeLean
      );

      // Compute screen-space hitboxes for pointer clicks
      const toScreenX = (wx: number) =>
        (wx - camCenterX) * camZoom + width * 0.5;
      const toScreenY = (wy: number) =>
        (wy - camCenterY) * camZoom + height * 0.55;

      hitBoxesRef.current = [
        {
          id: 'bike',
          x: toScreenX(bikeX - 70 * bikeScale),
          y: toScreenY(bikeY - 102 * bikeScale),
          w: 145 * bikeScale * camZoom,
          h: 112 * bikeScale * camZoom,
        },
        {
          id: 'car',
          x: toScreenX(carX - 135 * carScale),
          y: toScreenY(carY - 90 * carScale),
          w: 270 * carScale * camZoom,
          h: 96 * carScale * camZoom,
        },
        {
          id: 'lorry',
          x: toScreenX(lorryX - 205 * lorryScale),
          y: toScreenY(lorryY - 184 * lorryScale),
          w: 410 * lorryScale * camZoom,
          h: 190 * lorryScale * camZoom,
        },
      ];

      // 6. Speed Wind Streaks in foreground
      ctx.strokeStyle = `rgba(147, 197, 253, ${Math.min(0.24, activeSpeed * 0.18)})`;
      ctx.lineWidth = 1.5;
      for (const s of speedStreaks) {
        const sx =
          ((s.x - worldTravel * s.speed * 1.45) % (width + 200) +
            (width + 200)) %
            (width + 200) -
          100;
        const sy = height * s.y;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + s.len * Math.max(0.7, activeSpeed), sy);
        ctx.stroke();
      }

      ctx.restore();

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectVehicle || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    for (const box of hitBoxesRef.current) {
      if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
        onSelectVehicle(box.id);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleCanvasClick}
      className="block w-full h-full cursor-pointer"
      aria-label="Live animated highway ride featuring a Car, Motorcycle Bike with Rider, and Commercial Lorry"
    />
  );
};

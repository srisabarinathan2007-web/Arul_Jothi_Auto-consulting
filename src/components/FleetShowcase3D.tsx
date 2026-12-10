import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { Bike, Car, Truck } from 'lucide-react';
import {
  buildBikeModel,
  buildCarModel,
  buildLorryModel,
  createFleetTextures,
  type BuiltVehicle,
  type FleetVehicleId,
} from '../three/fleetVehicles';
import { LiveHighwayRide, type RideSpeedPreset } from './LiveHighwayRide';

export type FleetCameraFocus = 'all' | FleetVehicleId;
export type ShowcaseMode = 'ride' | 'real' | '3d';

export const FLEET_REAL_IMAGES: Record<
  FleetCameraFocus,
  { src: string; alt: string }
> = {
  all: {
    src: '/src/assets/images/real_fleet_convoy_1796875834430.jpg',
    alt: 'Real executive sedan car, sport motorcycle bike, and commercial cargo lorry cruising together on expressway',
  },
  car: {
    src: '/src/assets/images/real_sedan_car_1796875834664.jpg',
    alt: 'Real metallic blue executive sedan car in modern automotive showroom',
  },
  bike: {
    src: '/src/assets/images/real_sport_bike_1796875833861.jpg',
    alt: 'Real blue and silver street motorcycle bike with glowing LED headlamp',
  },
  lorry: {
    src: '/src/assets/images/real_commercial_lorry_1796875832811.jpg',
    alt: 'Real navy blue heavy commercial cargo lorry truck on highway at dusk',
  },
};

interface FleetShowcase3DProps {
  focus: FleetCameraFocus;
  onFocusChange: (next: FleetCameraFocus) => void;
}

const VEHICLE_SPECS: Record<
  FleetCameraFocus,
  { label: string; summary: string; tags: string }
> = {
  all: {
    label: 'Live Highway Convoy · Car, Bike & Lorry',
    summary:
      'Active expressway ride with spinning wheels, headlights & live tracking',
    tags: 'Click any riding vehicle on the road to track · Adjust speed below',
  },
  car: {
    label: 'Passenger & Tourist Cars',
    summary: 'Private RC, Taxi Permits, Comprehensive Insurance & FC',
    tags: '15-Yr Renewal · Hypothecation · Ownership Transfer',
  },
  bike: {
    label: 'Two-Wheelers & Motorcycles',
    summary: 'Instant Insurance, Green Tax, Registration & RC Updates',
    tags: 'Third-Party & Own Damage · Address & Transfer',
  },
  lorry: {
    label: 'Heavy Lorries & Goods Carriers',
    summary: 'Annual FC, National & State Permits, Quarterly Road Tax',
    tags: 'Q1–Q4 Ledger · Fitness Certificate · Weighment & Tax',
  },
};

// Pre-allocated math helpers outside render loop (zero GC)
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _pointerNdc = new THREE.Vector2();

export const FleetShowcase3D: React.FC<FleetShowcase3DProps> = ({
  focus,
  onFocusChange,
}) => {
  const [viewMode] = useState<ShowcaseMode>('ride');
  const [speedPreset] = useState<RideSpeedPreset>('highway');
  const [isPlaying] = useState(true);
  const [imageLoadFailed, setImageLoadFailed] = useState<
    Record<string, boolean>
  >({});

  // Three.js WebGL state (mounted only when viewMode === '3d')
  const mountRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<FleetCameraFocus>(focus);
  const playingRef = useRef<boolean>(isPlaying);
  const transitionActiveRef = useRef<boolean>(true);
  const onFocusChangeRef = useRef(onFocusChange);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Interactive 3D perspective tilt for real-photo mode
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 20 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 20 });
  const tiltRotateY = useTransform(smoothX, [-0.5, 0.5], [-4.5, 4.5]);
  const tiltRotateX = useTransform(smoothY, [-0.5, 0.5], [3.5, -3.5]);

  useEffect(() => {
    onFocusChangeRef.current = onFocusChange;
  }, [onFocusChange]);

  useEffect(() => {
    focusRef.current = focus;
    transitionActiveRef.current = true;
  }, [focus]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (viewMode !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgHex = 0x071022;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    camera.position.set(8.2, 3.8, 8.6);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.5;
    controls.maxDistance = 19;
    controls.minPolarAngle = 0.24;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(-0.2, 1.0, 0.0);
    controls.update();

    controls.addEventListener('start', () => {
      transitionActiveRef.current = false;
    });

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0b162c, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(9, 14, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x3b82f6, 1.35);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xe0f2fe, 3.2, 12, 5);
      softbox.position.set(0, 7.5, 0);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createFleetTextures(maxAniso);

    const groundGeo = new THREE.PlaneGeometry(140, 90);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x050b18,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadGeo = new THREE.PlaneGeometry(80, 9.4);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.roadTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.y = 0;
    road.receiveShadow = true;
    scene.add(road);

    const dashCount = 32;
    const dashGeo = new THREE.BoxGeometry(1.5, 0.02, 0.14);
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x60a5fa,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const dashInstanced = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    dashInstanced.frustumCulled = false;
    scene.add(dashInstanced);

    const bollardCount = 22;
    const bollardGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.72, 10);
    const bollardMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x2563eb,
      emissiveIntensity: 0.75,
      roughness: 0.35,
      metalness: 0.6,
    });
    const bollardInstanced = new THREE.InstancedMesh(
      bollardGeo,
      bollardMat,
      bollardCount
    );
    bollardInstanced.frustumCulled = false;
    scene.add(bollardInstanced);

    const lorry = buildLorryModel(textures, isSoftwareGl);
    lorry.group.position.set(-1.6, 0, lorry.baseZ);
    scene.add(lorry.group);

    const car = buildCarModel(textures, isSoftwareGl);
    car.group.position.set(1.45, 0, car.baseZ);
    scene.add(car.group);

    const bike = buildBikeModel(textures, isSoftwareGl);
    bike.group.position.set(0.35, 0, bike.baseZ);
    scene.add(bike.group);

    const vehicles: BuiltVehicle[] = [lorry, car, bike];
    for (const v of vehicles) {
      v.group.traverse((obj) => {
        obj.userData.vehicleId = v.id;
      });
    }

    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return;

      const rect = canvas.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(
        vehicles.map((v) => v.group),
        true
      );
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.vehicleId as
          | FleetVehicleId
          | undefined;
        if (hitId) {
          onFocusChangeRef.current(hitId);
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let simTime = 0;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const updateScene = (delta: number) => {
      const speedFactor = prefersReducedMotion
        ? 0.2
        : playingRef.current
        ? 1.0
        : 0.0;
      simTime += delta * speedFactor;

      const roadSpeed = 11.5 * speedFactor;
      textures.roadTex.offset.x -= delta * roadSpeed * 0.14;

      const dashSpacing = 4.6;
      const span = 16 * dashSpacing;
      const dashTravel = (simTime * 11.5) % dashSpacing;
      for (let i = 0; i < dashCount; i++) {
        const row = i < 16 ? 0 : 1;
        const idx = i % 16;
        const xPos = idx * dashSpacing - span * 0.5 - dashTravel;
        const zPos = row === 0 ? -1.12 : 1.38;
        _dummy.position.set(xPos, 0.02, zPos);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        dashInstanced.setMatrixAt(i, _dummy.matrix);
      }
      dashInstanced.instanceMatrix.needsUpdate = true;

      const bollardSpacing = 6.2;
      const bollardSpan = 11 * bollardSpacing;
      const bollardTravel = (simTime * 11.5) % bollardSpacing;
      for (let i = 0; i < bollardCount; i++) {
        const side = i < 11 ? -1 : 1;
        const idx = i % 11;
        const xPos = idx * bollardSpacing - bollardSpan * 0.5 - bollardTravel;
        _dummy.position.set(xPos, 0.36, side * 4.85);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        bollardInstanced.setMatrixAt(i, _dummy.matrix);
      }
      bollardInstanced.instanceMatrix.needsUpdate = true;

      lorry.group.position.x = -1.6 + Math.sin(simTime * 0.55) * 0.35;
      lorry.bodyTiltGroup.position.y = Math.sin(simTime * 5.2) * 0.014;
      for (const w of lorry.wheels) {
        w.rotation.z -= delta * roadSpeed * 1.45;
      }

      car.group.position.x = 1.45 + Math.sin(simTime * 0.85 + 1.1) * 0.65;
      car.group.position.z = car.baseZ + Math.sin(simTime * 0.6) * 0.14;
      car.bodyTiltGroup.position.y = Math.sin(simTime * 6.8 + 0.5) * 0.012;
      for (const w of car.wheels) {
        w.rotation.z -= delta * roadSpeed * 1.9;
      }

      const weavePhase = simTime * 1.15;
      bike.group.position.x = 0.35 + Math.cos(simTime * 0.95) * 0.52;
      bike.group.position.z = bike.baseZ + Math.sin(weavePhase) * 0.24;
      bike.bodyTiltGroup.rotation.x = Math.cos(weavePhase) * 0.14;
      for (const w of bike.wheels) {
        w.rotation.z -= delta * roadSpeed * 2.1;
      }

      if (transitionActiveRef.current) {
        const currentFocus = focusRef.current;
        if (currentFocus === 'all') {
          _camGoal.set(8.2, 3.85, 8.6);
          _targetGoal.set(-0.2, 1.0, 0.0);
        } else if (currentFocus === 'car') {
          _camGoal.set(
            car.group.position.x + 3.8,
            1.9,
            car.group.position.z + 3.5
          );
          _targetGoal.set(car.group.position.x, 0.72, car.group.position.z);
        } else if (currentFocus === 'bike') {
          _camGoal.set(
            bike.group.position.x + 2.5,
            1.45,
            bike.group.position.z + 2.45
          );
          _targetGoal.set(bike.group.position.x, 0.65, bike.group.position.z);
        } else {
          _camGoal.set(
            lorry.group.position.x + 6.4,
            3.1,
            lorry.group.position.z + 5.6
          );
          _targetGoal.set(
            lorry.group.position.x + 0.2,
            1.45,
            lorry.group.position.z
          );
        }

        const dampRate = isSoftwareGl ? 7 : 4.2;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _camGoal.x,
          dampRate,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _camGoal.y,
          dampRate,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _camGoal.z,
          dampRate,
          delta
        );

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _targetGoal.x,
          dampRate,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _targetGoal.y,
          dampRate,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _targetGoal.z,
          dampRate,
          delta
        );
      }

      controls.update();
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      updateScene(delta);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      textures.shadowTex.dispose();
      textures.lorrySideTex.dispose();
      textures.roadTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [viewMode]);

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current || !isPlaying || viewMode !== 'real') return;
    const rect = stageRef.current.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleStageMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const spec = VEHICLE_SPECS[focus];
  const currentRealImage = FLEET_REAL_IMAGES[focus];

  return (
    <div
      ref={stageRef}
      onMouseMove={handleStageMouseMove}
      onMouseLeave={handleStageMouseLeave}
      className="relative h-full min-h-[430px] sm:min-h-[490px] w-full rounded-2xl border border-slate-800 bg-[#071022] overflow-hidden shadow-xl"
      style={{ perspective: '1200px' }}
    >
      {viewMode === 'ride' ? (
        /* Live 60fps Animated Highway Ride with Car, Bike + Rider & Heavy Lorry */
        <div className="absolute inset-0 w-full h-full">
          <LiveHighwayRide
            focus={focus}
            isPlaying={isPlaying}
            speedPreset={speedPreset}
            onSelectVehicle={(vehicle) =>
              onFocusChange(focus === vehicle ? 'all' : vehicle)
            }
          />
        </div>
      ) : viewMode === 'real' ? (
        /* Photorealistic Studio & Expressway Showcase */
        <motion.div
          style={{
            rotateX: isPlaying ? tiltRotateX : 0,
            rotateY: isPlaying ? tiltRotateY : 0,
            transformStyle: 'preserve-3d',
          }}
          className="absolute inset-0 w-full h-full"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={focus}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 w-full h-full"
            >
              {!imageLoadFailed[focus] ? (
                <img
                  src={currentRealImage.src}
                  alt={currentRealImage.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImageLoadFailed((prev) => ({ ...prev, [focus]: true }))
                  }
                  className={`h-full w-full object-cover object-center ${
                    isPlaying
                      ? 'animate-fleet-motion'
                      : 'animate-fleet-motion-paused'
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#0B162C] via-[#102040] to-[#071022] flex flex-col items-center justify-center p-6 text-center">
                  <div className="flex items-center gap-4 text-blue-400 mb-3">
                    <Car className="h-8 w-8" />
                    <Bike className="h-8 w-8 text-amber-400" />
                    <Truck className="h-8 w-8 text-blue-300" />
                  </div>
                  <div className="font-display text-lg font-bold text-white">
                    {spec.label}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {isPlaying && (
            <div
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-light-sweep"
              aria-hidden="true"
            />
          )}

          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071022]/90 via-[#071022]/20 to-[#071022]/55"
            aria-hidden="true"
          />
        </motion.div>
      ) : webglFailed || contextLost ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center text-white bg-[#081123]">
          <div className="flex items-center gap-5 text-blue-400 mb-4">
            <Car className="h-9 w-9" />
            <Bike className="h-9 w-9 text-amber-400" />
            <Truck className="h-9 w-9 text-blue-300" />
          </div>
          <h3 className="font-display text-lg font-bold">
            ARUL JOTHI Fleet Showcase
          </h3>
          <p className="text-xs text-slate-300 mt-2 max-w-sm">
            Cars, Two-Wheelers, and Commercial Lorries — complete RTO
            registration, fitness, permit, and quarterly tax management.
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D fleet animation showing Car, Bike, and Lorry"
        />
      )}

      {/* Top-Left Spec Overlay & Discreet Focus Reset */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-start justify-between gap-3 z-10">
        <div className="rounded-xl bg-[#0B162C]/92 border border-white/10 px-3.5 py-2.5 shadow-lg max-w-md">
          <div className="text-xs font-semibold text-blue-300">
            RTO Fleet Formation · Car, Bike &amp; Lorry
          </div>
          <div className="font-display text-sm sm:text-base font-bold text-white mt-0.5">
            {spec.label}
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            {spec.summary}
          </div>
        </div>

        {focus !== 'all' && (
          <button
            type="button"
            onClick={() => onFocusChange('all')}
            className="pointer-events-auto rounded-lg bg-[#0B162C]/92 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:border-blue-400 transition-colors shadow-lg cursor-pointer shrink-0"
          >
            Show All Convoy
          </button>
        )}
      </div>
    </div>
  );
};

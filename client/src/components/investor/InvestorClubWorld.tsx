import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Compass, MessageCircle,
  Move, Sparkles, X,
} from "lucide-react";

type ClubSpot = {
  id: string;
  name: string;
  role: string;
  position: [number, number, number];
  accent: string;
  topic: string;
  dialogue: string;
  action: string;
};

type Props = {
  onStartConversation: (topic: string) => void;
};

const SPOTS: ClubSpot[] = [
  {
    id: "owner",
    name: "Owner's Lounge",
    role: "Meet the Truvi owner",
    position: [0, 0, -5],
    accent: "#d7ad69",
    topic: "Arrange a private meeting",
    dialogue: "Welcome. Tell me what you are looking to build, explore or understand. We can discuss it directly and decide on a sensible next step.",
    action: "Speak with the owner",
  },
  {
    id: "projects",
    name: "Project Gallery",
    role: "Explore selected projects",
    position: [-8, 0, -1],
    accent: "#65a9d9",
    topic: "Explore a Truvi project",
    dialogue: "Take a closer look at project locations, development plans and the information available for review. Choose a project when you are ready to ask a question.",
    action: "Explore projects",
  },
  {
    id: "land",
    name: "Land Partners",
    role: "Landowners and JV opportunities",
    position: [8, 0, -1],
    accent: "#b8c78b",
    topic: "Land acquisition or joint venture",
    dialogue: "Have land to discuss, or looking for a land partnership? Start a conversation about the location, ownership context and possible development route.",
    action: "Discuss a land opportunity",
  },
  {
    id: "developers",
    name: "Development Hub",
    role: "Developer partnerships",
    position: [-8, 0, 6],
    accent: "#c69ad9",
    topic: "Funding or development partnership",
    dialogue: "Meet the development side of the network. Share your experience, delivery capability or the partnership you would like to explore with Truvi.",
    action: "Discuss a partnership",
  },
  {
    id: "network",
    name: "Investor Circle",
    role: "Investor network",
    position: [8, 0, 6],
    accent: "#e0a478",
    topic: "Discuss investment opportunities",
    dialogue: "Connect around real-estate themes, project interests and investment questions. Truvi can help route your enquiry to the right conversation.",
    action: "Join the discussion",
  },
];

const KEY_MAP: Record<string, string> = {
  w: "up", arrowup: "up",
  s: "down", arrowdown: "down",
  a: "left", arrowleft: "left",
  d: "right", arrowright: "right",
  e: "interact", enter: "interact",
};

function Tree({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.22, 1.4, 7]} />
        <meshStandardMaterial color="#806047" roughness={1} />
      </mesh>
      <mesh position={[0, 1.75, 0]} castShadow>
        <icosahedronGeometry args={[0.95, 1]} />
        <meshStandardMaterial color="#4f8067" roughness={0.92} />
      </mesh>
      <mesh position={[0.48, 1.48, 0.12]} castShadow>
        <icosahedronGeometry args={[0.56, 1]} />
        <meshStandardMaterial color="#709579" roughness={0.92} />
      </mesh>
    </group>
  );
}

function Person({ accent, isPlayer = false }: { accent: string; isPlayer?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.88, 0]} castShadow>
        <capsuleGeometry args={[0.3, 0.78, 5, 10]} />
        <meshStandardMaterial color={isPlayer ? "#18385b" : accent} roughness={0.76} />
      </mesh>
      <mesh position={[0, 1.83, 0]} castShadow>
        <sphereGeometry args={[0.27, 18, 14]} />
        <meshStandardMaterial color="#b98062" roughness={0.88} />
      </mesh>
      <mesh position={[0, 2.08, -0.015]}>
        <sphereGeometry args={[0.275, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        <meshStandardMaterial color="#253044" roughness={0.95} />
      </mesh>
      <mesh position={[-0.37, 1.02, 0]} rotation={[0, 0, -0.22]}>
        <capsuleGeometry args={[0.09, 0.52, 4, 8]} />
        <meshStandardMaterial color={isPlayer ? "#b98062" : accent} />
      </mesh>
      <mesh position={[0.37, 1.02, 0]} rotation={[0, 0, 0.22]}>
        <capsuleGeometry args={[0.09, 0.52, 4, 8]} />
        <meshStandardMaterial color={isPlayer ? "#b98062" : accent} />
      </mesh>
    </group>
  );
}

function Pavilion({ spot, onInteract }: { spot: ClubSpot; onInteract: (spot: ClubSpot) => void }) {
  const [x, , z] = spot.position;
  const buildingZ = z - 2.35;
  return (
    <group>
      <group position={[x, 0, buildingZ]}>
        <mesh position={[0, 0.13, 0]} receiveShadow>
          <boxGeometry args={[4.6, 0.26, 3.8]} />
          <meshStandardMaterial color="#d5c7ae" roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.32, 0]}>
          <boxGeometry args={[4.05, 2.25, 3.25]} />
          <meshStandardMaterial color="#e5ddce" roughness={0.58} />
        </mesh>
        <mesh position={[0, 2.55, 0]}>
          <boxGeometry args={[4.42, 0.18, 3.62]} />
          <meshStandardMaterial color={spot.accent} metalness={0.18} roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.28, 1.64]}>
          <boxGeometry args={[1.28, 2.05, 0.06]} />
          <meshStandardMaterial color="#17334a" metalness={0.28} roughness={0.2} />
        </mesh>
        <mesh position={[-1.27, 1.45, 1.67]}>
          <boxGeometry args={[0.72, 1.34, 0.07]} />
          <meshStandardMaterial color="#7da9b7" metalness={0.2} roughness={0.22} />
        </mesh>
        <mesh position={[1.27, 1.45, 1.67]}>
          <boxGeometry args={[0.72, 1.34, 0.07]} />
          <meshStandardMaterial color="#7da9b7" metalness={0.2} roughness={0.22} />
        </mesh>
        <mesh position={[-2.06, 1.2, 0]} castShadow>
          <boxGeometry args={[0.14, 2.4, 3.45]} />
          <meshStandardMaterial color="#b8aa93" roughness={0.8} />
        </mesh>
        <mesh position={[2.06, 1.2, 0]} castShadow>
          <boxGeometry args={[0.14, 2.4, 3.45]} />
          <meshStandardMaterial color="#b8aa93" roughness={0.8} />
        </mesh>
      </group>
      <mesh position={[x, 0.08, z + 0.16]}>
        <cylinderGeometry args={[1.2, 1.35, 0.16, 24]} />
        <meshStandardMaterial color="#b9aa90" roughness={0.92} />
      </mesh>
      <group position={[x, 0, z]} onClick={(event) => { event.stopPropagation(); onInteract(spot); }}>
        <Person accent={spot.accent} />
        <mesh position={[0, 2.5, 0]} visible={false}>
          <sphereGeometry args={[1.1, 10, 8]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      </group>
      <Html position={[x, 3.45, buildingZ]} center distanceFactor={12} zIndexRange={[18, 0]}>
        <button
          type="button"
          onClick={(event) => { event.stopPropagation(); onInteract(spot); }}
          className="pointer-events-auto whitespace-nowrap rounded-full border border-white/50 bg-[#102b40]/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[.13em] text-white shadow-xl backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-[#17486a]"
        >
          <span className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: spot.accent }} />
          {spot.name}
        </button>
      </Html>
    </group>
  );
}

function ClubScene({
  keys,
  onInteract,
  onNearbyChange,
}: {
  keys: MutableRefObject<Record<string, boolean>>;
  onInteract: (spot: ClubSpot) => void;
  onNearbyChange: (spot: ClubSpot | null) => void;
}) {
  const player = useRef<THREE.Group>(null);
  const lastNearby = useRef<string | null>(null);
  const interactionWasDown = useRef(false);
  const cameraGoal = useRef(new THREE.Vector3());
  const { camera } = useThree();

  useFrame((_, delta) => {
    const avatar = player.current;
    if (!avatar) return;

    const dx = Number(Boolean(keys.current.right)) - Number(Boolean(keys.current.left));
    const dz = Number(Boolean(keys.current.down)) - Number(Boolean(keys.current.up));
    const magnitude = Math.hypot(dx, dz);
    if (magnitude > 0) {
      const speed = 4.2;
      avatar.position.x += (dx / magnitude) * speed * delta;
      avatar.position.z += (dz / magnitude) * speed * delta;
      avatar.rotation.y = Math.atan2(dx, dz);
    }
    avatar.position.x = THREE.MathUtils.clamp(avatar.position.x, -12, 12);
    avatar.position.z = THREE.MathUtils.clamp(avatar.position.z, -10, 11);

    let nearest: ClubSpot | null = null;
    let nearestDistance = Infinity;
    for (const spot of SPOTS) {
      const distance = Math.hypot(avatar.position.x - spot.position[0], avatar.position.z - spot.position[2]);
      if (distance < nearestDistance) {
        nearest = spot;
        nearestDistance = distance;
      }
    }
    if (nearestDistance > 3.65) nearest = null;
    if (nearest?.id !== lastNearby.current) {
      lastNearby.current = nearest?.id ?? null;
      onNearbyChange(nearest);
    }

    const interactDown = Boolean(keys.current.interact);
    if (interactDown && !interactionWasDown.current && nearest) onInteract(nearest);
    interactionWasDown.current = interactDown;

    cameraGoal.current.set(avatar.position.x, 8.2, avatar.position.z + 11.5);
    camera.position.lerp(cameraGoal.current, 1 - Math.exp(-delta * 3.7));
    camera.lookAt(avatar.position.x, 0.8, avatar.position.z - 1.1);
  });

  return (
    <>
      <color attach="background" args={["#b9d5d3"]} />
      <fog attach="fog" args={["#b9d5d3", 20, 43]} />
      <ambientLight intensity={1.45} />
      <directionalLight position={[-8, 15, 8]} intensity={2.15} color="#fff0d8" />
      <directionalLight position={[9, 8, -9]} intensity={0.72} color="#a5d8f3" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]} receiveShadow>
        <planeGeometry args={[38, 34]} />
        <meshStandardMaterial color="#73927f" roughness={1} />
      </mesh>
      <gridHelper args={[34, 34, "#a5bba4", "#829f8f"]} position={[0, -0.125, 0]} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[3.4, 27]} />
        <meshStandardMaterial color="#d2c7ad" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.075, 0]}>
        <planeGeometry args={[27, 3.1]} />
        <meshStandardMaterial color="#d2c7ad" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.065, 0]}>
        <circleGeometry args={[1.85, 40]} />
        <meshStandardMaterial color="#b5a88f" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[1.08, 1.22, 0.3, 32]} />
        <meshStandardMaterial color="#4e8c91" metalness={0.35} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.39, 0]}>
        <cylinderGeometry args={[0.28, 0.38, 0.34, 20]} />
        <meshStandardMaterial color="#d4b77e" metalness={0.3} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <sphereGeometry args={[0.25, 16, 12]} />
        <meshStandardMaterial color="#9cd2d0" emissive="#4a9da0" emissiveIntensity={0.25} />
      </mesh>

      {SPOTS.map((spot) => <Pavilion key={spot.id} spot={spot} onInteract={onInteract} />)}

      <Tree position={[-13, 0, -8]} />
      <Tree position={[-13, 0, 1]} />
      <Tree position={[-13, 0, 10]} />
      <Tree position={[13, 0, -8]} />
      <Tree position={[13, 0, 1]} />
      <Tree position={[13, 0, 10]} />
      <Tree position={[-4, 0, -12]} />
      <Tree position={[4, 0, -12]} />

      <group ref={player} position={[0, 0, 10]}>
        <Person accent="#18385b" isPlayer />
        <mesh position={[0, 2.45, 0]}>
          <sphereGeometry args={[0.43, 16, 12]} />
          <meshBasicMaterial color="#f0c979" wireframe transparent opacity={0.38} />
        </mesh>
      </group>
    </>
  );
}

export default function InvestorClubWorld({ onStartConversation }: Props) {
  const keys = useRef<Record<string, boolean>>({});
  const [nearby, setNearby] = useState<ClubSpot | null>(null);
  const [selected, setSelected] = useState<ClubSpot | null>(null);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const key = KEY_MAP[event.key.toLowerCase()];
      if (!key) return;
      event.preventDefault();
      keys.current[key] = true;
    };
    const up = (event: KeyboardEvent) => {
      const key = KEY_MAP[event.key.toLowerCase()];
      if (key) keys.current[key] = false;
    };
    const reset = () => {
      Object.keys(keys.current).forEach((key) => { keys.current[key] = false; });
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, []);

  const openDialogue = (spot: ClubSpot) => {
    setSelected(spot);
    Object.keys(keys.current).forEach((key) => { keys.current[key] = false; });
  };

  const setDirection = (key: string, pressed: boolean) => {
    keys.current[key] = pressed;
  };

  return (
    <div className="relative isolate h-[520px] overflow-hidden border-b border-white/10 bg-[#b9d5d3] sm:h-[610px] lg:h-[660px]">
      <Canvas
        camera={{ position: [0, 9, 22], fov: 43 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        fallback={<div className="grid h-full place-items-center bg-[#d8e4db] text-sm text-slate-700">The 3D club view is not available in this browser.</div>}
      >
        <ClubScene
          keys={keys}
          onInteract={openDialogue}
          onNearbyChange={setNearby}
        />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="rounded-2xl border border-white/40 bg-[#102b40]/85 px-4 py-3 text-white shadow-xl backdrop-blur-lg">
          <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.2em] text-[#d7b878]">
            <Sparkles size={13} /> Truvi Ventures
          </div>
          <p className="mt-1 font-display text-lg font-semibold">Investor Club</p>
          <p className="mt-0.5 text-[10px] text-white/65">A place to meet, explore and connect</p>
        </div>
        <div className="rounded-full border border-white/40 bg-[#102b40]/80 px-3 py-2 text-[9px] font-semibold uppercase tracking-[.14em] text-white/90 shadow-lg backdrop-blur-lg">
          <Compass size={12} className="mr-1.5 inline-block text-[#d7b878]" /> Interactive Investor World
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden items-center gap-2 rounded-xl border border-white/40 bg-[#102b40]/85 px-3 py-2 text-[10px] text-white shadow-lg backdrop-blur-lg sm:flex">
        <Move size={13} className="text-[#d7b878]" />
        <span><b>W A S D</b> / Arrow keys to move</span>
        <span className="mx-1 text-white/30">·</span>
        <b>E</b> to interact
      </div>

      <div className="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-2">
        {nearby && !selected && (
          <button
            type="button"
            onClick={() => openDialogue(nearby)}
            className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-[#102b40]/90 px-4 py-3 text-xs font-semibold text-white shadow-xl backdrop-blur-lg transition hover:-translate-y-0.5 hover:bg-[#17486a]"
          >
            <MessageCircle size={15} className="text-[#e3c17f]" />
            Talk to {nearby.name} <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px]">E</span>
          </button>
        )}
        <div className="rounded-xl border border-white/40 bg-[#102b40]/80 px-3 py-2 text-[9px] text-white/75 shadow-lg backdrop-blur-lg sm:hidden">
          Move with the arrows · Tap a person to meet
        </div>
      </div>

      <div className="absolute bottom-4 left-4 z-10 grid grid-cols-3 gap-1.5 sm:hidden">
        <span />
        <button type="button" aria-label="Move forward" onPointerDown={() => setDirection("up", true)} onPointerUp={() => setDirection("up", false)} onPointerLeave={() => setDirection("up", false)} className="grid size-10 place-items-center rounded-xl border border-white/50 bg-[#102b40]/85 text-white shadow-lg"><ArrowUp size={17} /></button>
        <span />
        <button type="button" aria-label="Move left" onPointerDown={() => setDirection("left", true)} onPointerUp={() => setDirection("left", false)} onPointerLeave={() => setDirection("left", false)} className="grid size-10 place-items-center rounded-xl border border-white/50 bg-[#102b40]/85 text-white shadow-lg"><ArrowLeft size={17} /></button>
        <button type="button" aria-label="Move backward" onPointerDown={() => setDirection("down", true)} onPointerUp={() => setDirection("down", false)} onPointerLeave={() => setDirection("down", false)} className="grid size-10 place-items-center rounded-xl border border-white/50 bg-[#102b40]/85 text-white shadow-lg"><ArrowDown size={17} /></button>
        <button type="button" aria-label="Move right" onPointerDown={() => setDirection("right", true)} onPointerUp={() => setDirection("right", false)} onPointerLeave={() => setDirection("right", false)} className="grid size-10 place-items-center rounded-xl border border-white/50 bg-[#102b40]/85 text-white shadow-lg"><ArrowRight size={17} /></button>
      </div>

      {selected && (
        <div className="absolute inset-x-4 bottom-4 z-20 mx-auto max-w-2xl sm:inset-x-6">
          <div className="overflow-hidden rounded-2xl border border-white/35 bg-[#102b40]/95 text-white shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[.18em]" style={{ color: selected.accent }}>{selected.role}</p>
                <p className="mt-0.5 text-sm font-semibold">{selected.name}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close dialogue" className="grid size-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
            </div>
            <div className="px-4 py-3 sm:px-5 sm:py-4">
              <p className="text-sm leading-6 text-white/85">{selected.dialogue}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => setSelected(null)} className="text-xs text-white/55 transition hover:text-white">Keep exploring</button>
                <button type="button" onClick={() => { const nextTopic = selected.topic; setSelected(null); onStartConversation(nextTopic); }} className="inline-flex items-center gap-2 rounded-full bg-[#d7ad69] px-5 py-2.5 text-xs font-bold text-[#17283a] transition hover:bg-[#e8c98e]">
                  {selected.action} <MessageCircle size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

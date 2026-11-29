// Systèmes : anti-mobs (lanterne de garde, tourelle, piège), collecteur,
// perle de rappel, élixir de braise. (Le ciel de nuit est dans ciel.ts.)
import {
  Block, EntityComponentTypes, EntityDamageCause, EntityInitializationCause, Player, StartupEvent, system, Vector3, world,
} from "@minecraft/server";
import { C, consumeHeld, safe } from "./util.js";
import { discover } from "./codex.js";

// ------------------------------------------------------------------ lanterne de garde (aucune apparition de monstre)
type Ward = [string, number, number, number];
let wards: Ward[] | undefined;
function getWards(): Ward[] {
  if (!wards) {
    const raw = world.getDynamicProperty("pv:gardes");
    wards = typeof raw === "string" ? (safe(() => JSON.parse(raw) as Ward[]) ?? []) : [];
  }
  return wards;
}
function saveWards(): void {
  world.setDynamicProperty("pv:gardes", JSON.stringify(getWards().slice(-300)));
}
const WARD_R = 32;
const BOSSES = new Set(["pv:gorvath", "pv:matriarche", "minecraft:ender_dragon", "minecraft:wither", "minecraft:warden", "minecraft:elder_guardian"]);

function protectedAt(dimId: string, v: Vector3): boolean {
  return getWards().some(([d, x, y, z]) => d === dimId && (x - v.x) ** 2 + (y - v.y) ** 2 * 0.5 + (z - v.z) ** 2 < WARD_R * WARD_R);
}

// ------------------------------------------------------------------ tourelle d'ambre
function turretTick(b: Block, range: number): void {
  const dim = b.dimension;
  const from = { x: b.x + 0.5, y: b.y + 1.3, z: b.z + 0.5 };
  const targets = safe(() => dim.getEntities({ location: from, maxDistance: range, families: ["monster"] })) ?? [];
  const t = targets.find((e) => !BOSSES.has(e.typeId) || e.typeId.startsWith("pv:"));
  if (!t) return;
  const to = { x: t.location.x, y: t.location.y + 0.9, z: t.location.z };
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const l = Math.max(0.1, Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z));
  const sp = 2.6;
  const arrow = safe(() => dim.spawnEntity("minecraft:arrow", { x: from.x + (d.x / l) * 0.8, y: from.y, z: from.z + (d.z / l) * 0.8 }));
  if (!arrow) return;
  const vel = { x: (d.x / l) * sp, y: (d.y / l) * sp + l * 0.012, z: (d.z / l) * sp };
  const proj = safe(() => arrow.getComponent(EntityComponentTypes.Projectile));
  if (proj) safe(() => proj.shoot(vel));
  else safe(() => arrow.applyImpulse(vel));
  dim.playSound("random.bow", from, { pitch: 1.4, volume: 0.6 });
}

// ------------------------------------------------------------------ collecteur
function collectorTick(b: Block, range: number): void {
  const dim = b.dimension;
  const c = { x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5 };
  const chest = safe(() => b.below()?.getComponent("minecraft:inventory")?.container);
  for (const e of safe(() => dim.getEntities({ type: "minecraft:item", location: c, maxDistance: range })) ?? []) {
    const stack = safe(() => e.getComponent(EntityComponentTypes.Item)?.itemStack);
    if (!stack) continue;
    if (chest) {
      const left = safe(() => chest.addItem(stack));
      if (left === undefined) {
        safe(() => e.remove());
        safe(() => dim.spawnParticle("minecraft:villager_happy", c));
      }
    } else safe(() => e.teleport({ x: c.x, y: c.y + 0.6, z: c.z }));
  }
}

// ------------------------------------------------------------------ piège à pics
function trapTick(b: Block, dmg: number): void {
  const c = { x: b.x + 0.5, y: b.y + 0.3, z: b.z + 0.5 };
  for (const e of safe(() => b.dimension.getEntities({ location: c, maxDistance: 0.9 })) ?? []) {
    if (e.typeId === "minecraft:item" || e.typeId === "minecraft:xp_orb" || e.typeId.startsWith("pv:sac") || e.typeId === "pv:reserve") continue;
    if (e instanceof Player) {
      if (e.isSneaking) continue;
      safe(() => e.applyDamage(Math.ceil(dmg / 2), { cause: EntityDamageCause.contact }));
    } else safe(() => e.applyDamage(dmg, { cause: EntityDamageCause.contact }));
  }
}

// ------------------------------------------------------------------ enregistrement
export function registerSystems(ev: StartupEvent): void {
  const r = ev.blockComponentRegistry;
  r.registerCustomComponent("pv:garde", {
    onPlace(e) {
      const list = getWards();
      list.push([e.dimension.id, e.block.x, e.block.y, e.block.z]);
      saveWards();
    },
    onPlayerBreak(e) {
      wards = getWards().filter(([d, x, y, z]) => !(d === e.dimension.id && x === e.block.x && y === e.block.y && z === e.block.z));
      saveWards();
    },
  });
  r.registerCustomComponent("pv:tourelle", {
    onTick(e, params) {
      turretTick(e.block, Number((params.params as { portee?: number })?.portee ?? 16));
    },
  });
  r.registerCustomComponent("pv:collecteur", {
    onTick(e, params) {
      collectorTick(e.block, Number((params.params as { portee?: number })?.portee ?? 8));
    },
  });
  r.registerCustomComponent("pv:piege", {
    onTick(e, params) {
      trapTick(e.block, Number((params.params as { degats?: number })?.degats ?? 4));
    },
  });
  const it = ev.itemComponentRegistry;
  it.registerCustomComponent("pv:rappel", {
    onUse(e) {
      const p = e.source;
      system.run(() => {
        const sp = p.getSpawnPoint();
        const dim = sp ? sp.dimension : world.getDimension("minecraft:overworld");
        let dest: Vector3;
        if (sp) dest = { x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5 };
        else {
          const d = world.getDefaultSpawnLocation();
          dest = { x: d.x + 0.5, y: d.y > 320 ? 100 : d.y, z: d.z + 0.5 };
        }
        safe(() => p.dimension.spawnParticle("minecraft:portal_reverse_particle", p.location));
        p.teleport(dest, { dimension: dim });
        p.addEffect("slow_falling", 100, { showParticles: false });
        p.playSound("mob.endermen.portal");
        p.onScreenDisplay.setActionBar(`${C.aqua}La néantite te ramène chez toi.`);
        consumeHeld(p, 1);
        discover(p, "pv:neantite");
      });
    },
  });
  it.registerCustomComponent("pv:elixir", {
    onConsume(e) {
      const p = e.source;
      p.addEffect("fire_resistance", 9600, { amplifier: 0 });
      p.addEffect("speed", 2400, { amplifier: 0 });
      if (p instanceof Player) p.onScreenDisplay.setActionBar(`${C.gold}Les braises ne te brûlent plus (8 min).`);
    },
  });
}

export function startSystems(): void {
  world.afterEvents.entitySpawn.subscribe((ev) => {
    if (ev.cause !== EntityInitializationCause.Spawned) return;
    const e = ev.entity;
    if (!e.isValid || BOSSES.has(e.typeId)) return;
    if (!safe(() => e.matches({ families: ["monster"] }))) return;
    if (protectedAt(e.dimension.id, e.location)) safe(() => e.remove());
  });

}

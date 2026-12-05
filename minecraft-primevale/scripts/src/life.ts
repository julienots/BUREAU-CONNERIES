// Vie de Primévale : apparition des créatures, boss, bonus de set d'armure,
// effets des liquides, brouillard par biome.
import { Entity, EntityDamageCause, Player, system, Vector3, world } from "@minecraft/server";
import { DIM_ID, primevale } from "./dimension.js";
import { biomeAt, Biome, column, pickSpawn, SEA } from "./terrain.js";
import { armorSet, C, safe } from "./util.js";
import { discover, BIOME_NAMES } from "./codex.js";
import { setRaining } from "./blocks.js";
import { startBucketPickup } from "./items.js";
import { GEANT_ID, GEANT_SPAWNS, G_WATER, geantHeight } from "./geant.js";

const MAX_NEARBY = 14;
const SWIM = new Set(["pv:ammonite", "pv:mosaure", "pv:ichtyo"]);
const FLY = new Set(["pv:pteronce", "pv:libellule"]);

function spawnUnderground(p: Player): boolean {
  const dim = p.dimension;
  const px = Math.floor(p.location.x), py = Math.floor(p.location.y), pz = Math.floor(p.location.z);
  if (py > column(px, pz).top - 8) return false;
  for (let k = 0; k < 6; k++) {
    const x = px + Math.floor(Math.random() * 33) - 16, z = pz + Math.floor(Math.random() * 33) - 16;
    const y = py + Math.floor(Math.random() * 9) - 4;
    if ((x - px) ** 2 + (z - pz) ** 2 < 64) continue;
    const b = safe(() => dim.getBlock({ x, y, z }));
    const below = b?.below();
    if (!b?.isAir || !below || below.isAir || below.isLiquid || !b.above()?.isAir) continue;
    safe(() => dim.spawnEntity(Math.random() < 0.65 ? "pv:rampe_ombre" : "pv:trilobite", { x: x + 0.5, y, z: z + 0.5 }));
    return true;
  }
  return true;
}

function spawnAround(p: Player): void {
  const dim = p.dimension;
  const near = dim.getEntities({ location: p.location, maxDistance: 64, families: ["primevale"] }).length;
  if (near >= MAX_NEARBY) return;
  if (spawnUnderground(p)) return;
  const a = Math.random() * Math.PI * 2;
  const d = 20 + Math.random() * 22;
  const x = Math.floor(p.location.x + Math.cos(a) * d), z = Math.floor(p.location.z + Math.sin(a) * d);
  if (!safe(() => dim.isChunkLoaded({ x, y: 64, z }))) return;
  const col = column(x, z);
  let biome: Biome = col.biome;
  const night = isNight();
  let [id, group] = pickSpawn(biome, Math.random());
  if (night && Math.random() < 0.35 && biome !== "recif") [id, group] = ["pv:griffe_vive", 3];
  let y = col.top + 1;
  if (SWIM.has(id)) {
    if (!col.fluid || col.fluid.block !== "minecraft:water" || col.top > SEA - 3) return;
    y = SEA - 2;
  } else if (FLY.has(id)) {
    y = Math.max(col.top, SEA) + 4 + Math.floor(Math.random() * 5);
  } else if (col.fluid && col.fluid.block !== "pv:goudron") {
    return;
  }
  const b = safe(() => dim.getBlock({ x, y, z }));
  if (!b || (!b.isAir && !SWIM.has(id))) return;
  const n = 1 + Math.floor(Math.random() * group);
  for (let i = 0; i < n; i++) {
    safe(() => dim.spawnEntity(id, { x: x + 0.5 + (i % 2) * 1.5, y, z: z + 0.5 + Math.floor(i / 2) * 1.5 }));
  }
}

function isNight(): boolean {
  const t = world.getTimeOfDay();
  return t > 13000 && t < 23000;
}

// ------------------------------------------------------------------ boss
const BOSS_IDS = ["pv:gorvath", "pv:matriarche"];

export function summonBoss(p: Player, boss: string): boolean {
  const dim = p.dimension;
  const id = `pv:${boss}`;
  if (dim.getEntities({ type: id, location: p.location, maxDistance: 160 }).length > 0) {
    p.onScreenDisplay.setActionBar(`${C.red}Le gardien est déjà réveillé non loin…`);
    return false;
  }
  const name = boss === "gorvath" ? "Gorvath, Tyran de cendre" : "La Matriarche de glace";
  for (const pl of dim.getPlayers({ location: p.location, maxDistance: 80 })) {
    pl.onScreenDisplay.setTitle(`${C.red}${name}`, { subtitle: `${C.gray}…s'éveille`, fadeInDuration: 10, stayDuration: 50, fadeOutDuration: 20 });
    pl.playSound(boss === "gorvath" ? "mob.enderdragon.growl" : "mob.warden.roar", { volume: 1, pitch: 0.6 });
  }
  const view = p.getViewDirection();
  const x = p.location.x + view.x * 14, z = p.location.z + view.z * 14;
  const y = Math.max(column(Math.floor(x), Math.floor(z)).top, SEA) + 2;
  system.runTimeout(() => {
    safe(() => dim.spawnParticle("minecraft:huge_explosion_emitter", { x, y, z }));
    safe(() => dim.spawnEntity(id, { x, y, z }));
  }, 60);
  return true;
}

function bossAbilities(): void {
  const dim = safe(primevale);
  if (!dim) return;
  for (const boss of dim.getEntities({ families: ["pv"] })) {
    if (!BOSS_IDS.includes(boss.typeId)) continue;
    const players = dim.getPlayers({ location: boss.location, maxDistance: 28 });
    if (!players.length) continue;
    const hp = boss.getComponent("minecraft:health");
    const enraged = hp ? hp.currentValue < hp.effectiveMax / 2 : false;
    if (!enraged && Math.random() < 0.4) continue;
    const target = players[Math.floor(Math.random() * players.length)];
    const roll = Math.floor(Math.random() * 3);
    if (boss.typeId === "pv:gorvath") gorvath(boss, target, roll, players);
    else matriarche(boss, target, roll, players);
  }
}

function push(from: Vector3, p: Entity, force: number, up: number): void {
  const dx = p.location.x - from.x, dz = p.location.z - from.z;
  const l = Math.max(0.1, Math.sqrt(dx * dx + dz * dz));
  safe(() => p.applyKnockback({ x: (dx / l) * force, z: (dz / l) * force }, up));
}

function gorvath(boss: Entity, target: Player, roll: number, players: Player[]): void {
  const dim = boss.dimension;
  if (roll === 0) {
    dim.playSound("mob.enderdragon.growl", boss.location, { volume: 1.2, pitch: 0.5 });
    for (const p of players) {
      if ((p.location.x - boss.location.x) ** 2 + (p.location.z - boss.location.z) ** 2 < 100) {
        push(boss.location, p, 2.4, 0.6);
        p.addEffect("slowness", 60, { amplifier: 1 });
      }
    }
  } else if (roll === 1) {
    for (let k = 0; k < 3; k++) {
      const loc = { x: target.location.x + (Math.random() - 0.5) * 8, y: target.location.y, z: target.location.z + (Math.random() - 0.5) * 8 };
      system.runTimeout(() => {
        safe(() => dim.spawnParticle("minecraft:lava_particle", loc));
        safe(() => dim.createExplosion(loc, 1.6, { causesFire: true, breaksBlocks: false, source: boss }));
      }, 10 + k * 8);
    }
    target.onScreenDisplay.setActionBar(`${C.red}Pluie de cendre !`);
  } else {
    const n = dim.getEntities({ type: "pv:griffe_vive", location: boss.location, maxDistance: 24 }).length;
    if (n < 4) {
      for (let k = 0; k < 2; k++) {
        safe(() => dim.spawnEntity("pv:griffe_vive", { x: boss.location.x + (k ? 3 : -3), y: boss.location.y + 1, z: boss.location.z + 2 }));
      }
      dim.playSound("mob.ravager.roar", boss.location);
    }
  }
}

function matriarche(boss: Entity, target: Player, roll: number, players: Player[]): void {
  const dim = boss.dimension;
  if (roll === 0) {
    dim.playSound("mob.ravager.stun", boss.location);
    for (const p of players) {
      if ((p.location.x - boss.location.x) ** 2 + (p.location.z - boss.location.z) ** 2 < 64) {
        push(boss.location, p, 1.2, 0.9);
        p.addEffect("slowness", 80, { amplifier: 2 });
      }
    }
  } else if (roll === 1) {
    // prison de glace autour de la cible, fond au bout de 3 s
    const c = { x: Math.floor(target.location.x), y: Math.floor(target.location.y), z: Math.floor(target.location.z) };
    const placed: Vector3[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) {
      if (dx === 0 && dz === 0) continue;
      const v = { x: c.x + dx, y: c.y + dy, z: c.z + dz };
      const b = safe(() => dim.getBlock(v));
      if (b?.isAir) {
        safe(() => b.setType("minecraft:packed_ice"));
        placed.push(v);
      }
    }
    target.onScreenDisplay.setActionBar(`${C.aqua}Prison de glace !`);
    system.runTimeout(() => {
      for (const v of placed) {
        const b = safe(() => dim.getBlock(v));
        if (b?.typeId === "minecraft:packed_ice") safe(() => b.setType("minecraft:air"));
      }
    }, 60);
  } else {
    for (const p of players) {
      if (armorSet(p) === "fourrure") continue;
      safe(() => p.applyDamage(3, { cause: EntityDamageCause.freezing }));
      p.addEffect("slowness", 60, { amplifier: 0 });
    }
    dim.playSound("random.glass", boss.location, { pitch: 0.5 });
  }
}

// ------------------------------------------------------------------ bonus de set
function keep(p: Player, effect: string, amp = 0, dur = 220): void {
  const cur = p.getEffect(effect);
  if (cur && cur.amplifier === amp && cur.duration > 60) return;
  p.addEffect(effect, dur, { amplifier: amp, showParticles: false });
}

function setBonuses(): void {
  for (const p of world.getAllPlayers()) {
    const s = armorSet(p);
    if (!s) continue;
    const inPv = p.dimension.id === DIM_ID;
    switch (s) {
      case "bois":
        keep(p, "speed");
        break;
      case "sanguinite":
        keep(p, "health_boost", 0, 600);
        if (isNight()) keep(p, "strength");
        break;
      case "orvane":
        keep(p, "water_breathing");
        keep(p, "speed");
        break;
      case "brasite":
        keep(p, "fire_resistance");
        break;
      case "ossidrite":
        keep(p, "resistance");
        keep(p, "haste");
        break;
      case "ecailles":
        if (inPv) {
          keep(p, "jump_boost");
          keep(p, "speed");
        }
        break;
      case "fourrure":
        if (p.getEffect("slowness")) p.removeEffect("slowness");
        break;
      case "eclipsium":
        keep(p, "strength", 1);
        keep(p, "resistance", 1);
        keep(p, "fire_resistance");
        keep(p, "jump_boost", 1);
        keep(p, "night_vision", 0, 420);
        break;
      case "gorvath":
        keep(p, "regeneration");
        keep(p, "strength");
        keep(p, "fire_resistance");
        break;
    }
    discover(p, `set_${s}`);
  }
}

// ------------------------------------------------------------------ liquides et brouillard
const fogOf = new Map<string, string>();
function liquidsAndFog(): void {
  for (const p of world.getAllPlayers()) {
    const dim = p.dimension;
    const feet = safe(() => dim.getBlock({ x: Math.floor(p.location.x), y: Math.floor(p.location.y), z: Math.floor(p.location.z) }));
    const t = feet?.typeId;
    if (t === "pv:goudron" && armorSet(p) !== "fourrure") {
      p.addEffect("slowness", 30, { amplifier: 3, showParticles: false });
      p.addEffect("mining_fatigue", 30, { amplifier: 0, showParticles: false });
    } else if (t === "pv:seve") {
      if (!p.getEffect("regeneration")) p.addEffect("regeneration", 60, { amplifier: 0 });
    }
    // brouillard selon le biome
    const prev = fogOf.get(p.id);
    if (dim.id === DIM_ID) {
      const b = biomeAt(p.location.x, p.location.z);
      if (b !== prev) {
        fogOf.set(p.id, b);
        safe(() => p.runCommand("fog @s remove pv_biome"));
        safe(() => p.runCommand(`fog @s push pv:fog_${b} pv_biome`));
        p.onScreenDisplay.setActionBar(`${C.gold}Primévale ${C.gray}· ${C.white}${BIOME_NAMES[b]}`);
        discover(p, `biome_${b}`);
      }
    } else if (prev) {
      fogOf.delete(p.id);
      safe(() => p.runCommand("fog @s remove pv_biome"));
    }
  }
}

function spawnGeant(p: Player): void {
  const dim = p.dimension;
  if (dim.getEntities({ location: p.location, maxDistance: 72, families: ["geant"] }).length >= 8) return;
  const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 24;
  const x = Math.floor(p.location.x + Math.cos(a) * d), z = Math.floor(p.location.z + Math.sin(a) * d);
  if (!safe(() => dim.isChunkLoaded({ x, y: 64, z }))) return;
  const g = geantHeight(x, z);
  if (g < G_WATER) return;
  const total = GEANT_SPAWNS.reduce((s, e) => s + e[1], 0);
  let r = Math.random() * total;
  let pick = GEANT_SPAWNS[0];
  for (const e of GEANT_SPAWNS) if ((r -= e[1]) <= 0) { pick = e; break; }
  if (isNight() && Math.random() < 0.4) pick = ["pv:araignee_colossale", 1, 1];
  const y = pick[0] === "pv:abeille_titan" ? g + 12 : g + 1;
  const n = 1 + Math.floor(Math.random() * pick[2]);
  for (let i = 0; i < n; i++) safe(() => dim.spawnEntity(pick[0], { x: x + 0.5 + i * 3, y, z: z + 0.5 }));
}

// raies célestes : apparaissent autour des joueurs en altitude (îles volantes)
function spawnSky(p: Player): void {
  if (p.dimension.id !== "minecraft:overworld" || p.location.y < 110) return;
  const dim = p.dimension;
  if (dim.getEntities({ type: "pv:raie_celeste", location: p.location, maxDistance: 80 }).length >= 4) return;
  const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 15;
  const loc = { x: p.location.x + Math.cos(a) * d, y: p.location.y + (Math.random() - 0.3) * 12, z: p.location.z + Math.sin(a) * d };
  if (!safe(() => dim.isChunkLoaded(loc)) || !safe(() => dim.getBlock(loc))?.isAir) return;
  for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) safe(() => dim.spawnEntity("pv:raie_celeste", { x: loc.x + i * 3, y: loc.y, z: loc.z }));
}

export function startLife(): void {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) if (Math.random() < 0.3) spawnSky(p);
  }, 100);
  system.runInterval(() => {
    const dim = safe(primevale);
    if (dim) for (const p of dim.getPlayers()) spawnAround(p);
    const g = safe(() => world.getDimension(GEANT_ID));
    if (g) for (const p of g.getPlayers()) spawnGeant(p);
  }, 80);
  system.runInterval(bossAbilities, 50);
  system.runInterval(setBonuses, 20);
  system.runInterval(liquidsAndFog, 10);
  startBucketPickup();

  world.afterEvents.weatherChange.subscribe((e) => setRaining(e.dimension, e.newWeather !== "Clear"));

  world.afterEvents.entityHurt.subscribe((e) => {
    const victim = e.hurtEntity;
    const attacker = e.damageSource.damagingEntity;
    if (!attacker || !attacker.isValid) return;
    // armure de brasite / du Tyran : brûle les attaquants
    if (victim instanceof Player) {
      const s = armorSet(victim);
      if (s === "brasite" || s === "gorvath") safe(() => attacker.setOnFire(4, true));
    }
    if (attacker instanceof Player && victim.typeId.startsWith("pv:")) discover(attacker, victim.typeId);
  });

  world.afterEvents.entityDie.subscribe((e) => {
    const dead = e.deadEntity;
    if (!BOSS_IDS.includes(dead.typeId)) return;
    const name = dead.typeId === "pv:gorvath" ? "Gorvath, Tyran de cendre" : "La Matriarche de glace";
    for (const p of safe(() => dead.dimension.getPlayers({ location: dead.location, maxDistance: 96 })) ?? []) {
      p.onScreenDisplay.setTitle(`${C.gold}Victoire !`, { subtitle: `${C.white}${name} ${C.gray}est vaincu`, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
      p.playSound("random.totem");
      discover(p, dead.typeId === "pv:gorvath" ? "victoire_gorvath" : "victoire_matriarche");
    }
  });
}

// Porte des Âges : grande porte de pierre à deux battants. La Clé des Âges (ou le briquet d'ambre)
// l'ouvre : la terre tremble, les battants pivotent, et le voile de Primévale apparaît dans l'ouverture.
import { BlockPermutation, Dimension, Entity, Player, StartupEvent, system, Vector3, world } from "@minecraft/server";
import { C, consumeHeld, give, held, safe } from "./util.js";
import { discover } from "./codex.js";

const DOOR = "pv:porte_ages";
const PORTAL = "pv:portail";

/** Cases de l'ouverture (3 de large, 5 de haut) dans le plan de la porte. */
function opening(e: Entity): { cells: Vector3[]; axis: "x" | "z" } {
  const yaw = (((Math.round(e.getRotation().y / 90) * 90) % 360) + 360) % 360;
  const alongX = yaw === 0 || yaw === 180;
  const base = { x: Math.floor(e.location.x), y: Math.floor(e.location.y + 0.3), z: Math.floor(e.location.z) };
  const cells: Vector3[] = [];
  for (let i = -1; i <= 1; i++) for (let y = 0; y < 5; y++) {
    cells.push(alongX ? { x: base.x + i, y: base.y + y, z: base.z } : { x: base.x, y: base.y + y, z: base.z + i });
  }
  return { cells, axis: alongX ? "x" : "z" };
}

function setVeil(e: Entity, on: boolean): void {
  const dim = e.dimension;
  const { cells, axis } = opening(e);
  const veil = BlockPermutation.resolve(PORTAL, { "pv:axe": axis });
  for (const c of cells) {
    const b = safe(() => dim.getBlock(c));
    if (!b) continue;
    if (on && (b.isAir || b.typeId === PORTAL)) safe(() => b.setPermutation(veil));
    if (!on && b.typeId === PORTAL) safe(() => b.setType("minecraft:air"));
  }
}

export function isOpen(e: Entity): boolean {
  return e.getProperty("pv:etat") === "ouverte";
}

function shake(dim: Dimension, at: Vector3, strength: number, secs: number): void {
  for (const p of dim.getPlayers({ location: at, maxDistance: 24 })) {
    safe(() => p.runCommand(`camerashake add @s ${strength} ${secs} positional`));
  }
}

export function openDoor(e: Entity, instant = false): void {
  if (isOpen(e)) return;
  const dim = e.dimension;
  const at = { x: e.location.x, y: e.location.y + 2, z: e.location.z };
  e.setProperty("pv:etat", "ouverte");
  if (instant) {
    setVeil(e, true);
    return;
  }
  shake(dim, at, 0.35, 2.6);
  dim.playSound("ambient.weather.thunder", at, { volume: 1.2, pitch: 0.5 });
  dim.playSound("block.iron_door.open", at, { volume: 2, pitch: 0.3 });
  for (let k = 0; k < 26; k += 2) {
    system.runTimeout(() => {
      if (!e.isValid) return;
      safe(() => dim.spawnParticle("minecraft:large_explosion", { x: e.location.x + (Math.random() - 0.5) * 3, y: e.location.y + 0.2, z: e.location.z + (Math.random() - 0.5) * 3 }));
      if (k % 6 === 0) dim.playSound("dig.stone", at, { volume: 1.5, pitch: 0.4 });
    }, k * 2);
  }
  system.runTimeout(() => {
    if (!e.isValid || !isOpen(e)) return;
    setVeil(e, true);
    dim.playSound("block.end_portal.spawn", at, { volume: 1, pitch: 0.9 });
    for (let k = 0; k < 12; k++) {
      system.runTimeout(() => safe(() => dim.spawnParticle("minecraft:totem_particle", { x: e.location.x, y: e.location.y + 1 + k * 0.3, z: e.location.z })), k);
    }
    for (const p of dim.getPlayers({ location: at, maxDistance: 20 })) {
      p.onScreenDisplay.setTitle(" ", { subtitle: `${C.gold}La Porte des Âges est ouverte`, fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 15 });
    }
  }, 52);
}

export function closeDoor(e: Entity): void {
  if (!isOpen(e)) return;
  setVeil(e, false);
  e.setProperty("pv:etat", "fermee");
  const at = { x: e.location.x, y: e.location.y + 2, z: e.location.z };
  e.dimension.playSound("block.iron_door.close", at, { volume: 2, pitch: 0.3 });
  shake(e.dimension, at, 0.2, 1.6);
}

/** Pose une porte face à une direction (yaw en degrés). */
export function spawnDoor(dim: Dimension, at: Vector3, yaw: number, open: boolean): Entity | undefined {
  const e = safe(() => dim.spawnEntity(DOOR, at));
  if (!e) return undefined;
  safe(() => e.setRotation({ x: 0, y: Math.round(yaw / 90) * 90 }));
  if (open) system.runTimeout(() => e.isValid && openDoor(e, true), 2);
  return e;
}

export function registerDoor(ev: StartupEvent): void {
  ev.itemComponentRegistry.registerCustomComponent("pv:porte", {
    onUseOn(e) {
      const p = e.source;
      if (!(p instanceof Player)) return;
      const b = e.block;
      system.run(() => {
        const at = { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 };
        spawnDoor(p.dimension, at, p.getRotation().y + 180, false);
        consumeHeld(p, 1);
        p.playSound("dig.stone", { pitch: 0.5 });
        p.onScreenDisplay.setActionBar(`${C.gold}Porte des Âges posée. ${C.gray}Touche-la avec la ${C.white}Clé des Âges${C.gray} pour l'ouvrir.`);
      });
    },
  });
}

export function startDoor(): void {
  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const d = ev.target;
    if (d.typeId !== DOOR) return;
    ev.cancel = true;
    const p = ev.player;
    system.run(() => {
      if (!d.isValid) return;
      const it = held(p)?.typeId;
      if (it === "pv:cle_ages" || it === "pv:briquet_ambre") {
        if (isOpen(d)) closeDoor(d);
        else openDoor(d);
        discover(p, "porte");
      } else if (p.isSneaking && !isOpen(d)) {
        d.remove();
        give(p, "pv:porte_ages");
        p.playSound("dig.stone");
      } else {
        p.onScreenDisplay.setActionBar(isOpen(d)
          ? `${C.gray}Traverse le voile pour rejoindre Primévale. ${C.white}Clé${C.gray} : refermer.`
          : `${C.gray}Il faut la ${C.white}Clé des Âges${C.gray}. Accroupi + toucher : reprendre la porte.`);
      }
    });
  });
}

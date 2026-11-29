import {
  Container, Entity, EntityComponentTypes, EquipmentSlot, GameMode, ItemStack, Player, Vector3, world,
} from "@minecraft/server";

export const C = {
  gold: "§6", yellow: "§e", gray: "§7", dark: "§8", red: "§c", green: "§a",
  aqua: "§b", light: "§d", white: "§f", bold: "§l", italic: "§o", reset: "§r",
};

export function isCreative(p: Player): boolean {
  return p.getGameMode() === GameMode.Creative;
}

export function inventory(p: Entity): Container | undefined {
  return p.getComponent(EntityComponentTypes.Inventory)?.container;
}

export function held(p: Player): ItemStack | undefined {
  return inventory(p)?.getItem(p.selectedSlotIndex);
}

/** Retire `n` objets de la main (sauf en créatif). */
export function consumeHeld(p: Player, n = 1): void {
  if (isCreative(p)) return;
  const inv = inventory(p);
  if (!inv) return;
  const it = inv.getItem(p.selectedSlotIndex);
  if (!it) return;
  if (it.amount > n) {
    it.amount -= n;
    inv.setItem(p.selectedSlotIndex, it);
  } else {
    inv.setItem(p.selectedSlotIndex, undefined);
  }
}

/** Remplace l'objet en main par `replacement` (ou l'ajoute à l'inventaire si la pile en contient plusieurs). */
export function swapHeld(p: Player, replacement: string): void {
  if (isCreative(p)) {
    give(p, replacement);
    return;
  }
  const inv = inventory(p);
  if (!inv) return;
  const it = inv.getItem(p.selectedSlotIndex);
  if (it && it.amount > 1) {
    it.amount -= 1;
    inv.setItem(p.selectedSlotIndex, it);
    give(p, replacement);
  } else {
    inv.setItem(p.selectedSlotIndex, new ItemStack(replacement, 1));
  }
}

export function give(p: Player, id: string, n = 1): void {
  const inv = inventory(p);
  const left = inv?.addItem(new ItemStack(id, n));
  if (left) p.dimension.spawnItem(left, p.location);
}

/** Retire un objet n'importe où dans l'inventaire. Renvoie vrai si trouvé. */
export function takeFromInventory(p: Player, id: string): boolean {
  if (isCreative(p)) return true;
  const inv = inventory(p);
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it && it.typeId === id) {
      if (it.amount > 1) {
        it.amount -= 1;
        inv.setItem(i, it);
      } else inv.setItem(i, undefined);
      return true;
    }
  }
  return false;
}

export function hasItem(p: Player, id: string): boolean {
  const inv = inventory(p);
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === id) return true;
  return false;
}

const SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
/** Nom du set d'armure Primévale porté en entier, sinon undefined. */
export function armorSet(e: Entity): string | undefined {
  const eq = e.getComponent(EntityComponentTypes.Equippable);
  if (!eq) return undefined;
  let set: string | undefined;
  for (const s of SLOTS) {
    const id = eq.getEquipment(s)?.typeId;
    if (!id || !id.startsWith("pv:")) return undefined;
    const name = id.substring(id.indexOf("_") + 1);
    if (set === undefined) set = name;
    else if (set !== name) return undefined;
  }
  return set;
}

export function floorV(v: Vector3): Vector3 {
  return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
}

export function dist2(a: Vector3, b: Vector3): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

export function safe<T>(f: () => T): T | undefined {
  try {
    return f();
  } catch {
    return undefined;
  }
}

export function nearbyPlayers(e: Entity, r: number): Player[] {
  return e.dimension.getPlayers({ location: e.location, maxDistance: r });
}

export function allPlayers(): Player[] {
  return world.getAllPlayers();
}

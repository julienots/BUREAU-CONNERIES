// Sacs à dos (posés au sol, contenu gardé dans l'objet) et réserve personnelle de 9 cases payantes.
import {
  Container, Direction, Entity, EntityComponentTypes, ItemComponentTypes, ItemLockMode, ItemStack, Player, StartupEvent, system, Vector3, world,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { C, consumeHeld, give, inventory, isCreative, safe } from "./util.js";
import { discover } from "./codex.js";

export const RESERVE_CASES = 9;
export const PRIX = 10; // lingots de fer par case
const LOCK = "pv:case_verrouillee";

// ------------------------------------------------------------------ sérialisation des objets
interface SItem { t: string; a: number; n?: string; l?: string[]; d?: number; e?: [string, number][]; c?: string }

export function pack(it: ItemStack): SItem {
  const s: SItem = { t: it.typeId, a: it.amount };
  if (it.nameTag) s.n = it.nameTag;
  const lore = it.getLore();
  if (lore.length) s.l = lore;
  const dur = safe(() => it.getComponent(ItemComponentTypes.Durability));
  if (dur && dur.damage) s.d = dur.damage;
  const en = safe(() => it.getComponent(ItemComponentTypes.Enchantable)?.getEnchantments());
  if (en && en.length) s.e = en.map((x) => [x.type.id, x.level]);
  const inner = safe(() => it.getDynamicProperty("pv:contenu"));
  if (typeof inner === "string") s.c = inner;
  return s;
}

export function unpack(s: SItem): ItemStack | undefined {
  const it = safe(() => new ItemStack(s.t, Math.max(1, s.a)));
  if (!it) return undefined;
  if (s.n) it.nameTag = s.n;
  if (s.l) safe(() => it.setLore(s.l));
  if (s.d) {
    const dur = safe(() => it.getComponent(ItemComponentTypes.Durability));
    if (dur) safe(() => (dur.damage = Math.min(s.d!, dur.maxDurability - 1)));
  }
  if (s.e) {
    const ench = safe(() => it.getComponent(ItemComponentTypes.Enchantable));
    for (const [id, level] of s.e) safe(() => ench?.addEnchantment({ type: id as never, level }));
  }
  if (s.c) safe(() => it.setDynamicProperty("pv:contenu", s.c));
  return it;
}

function dump(c: Container, skipLock = true): (SItem | null)[] {
  const out: (SItem | null)[] = [];
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    out.push(it && !(skipLock && it.typeId === LOCK) ? pack(it) : null);
  }
  return out;
}

function fill(c: Container, data: (SItem | null)[], spill: (it: ItemStack) => void): void {
  for (let i = 0; i < data.length; i++) {
    const s = data[i];
    if (!s) continue;
    const it = unpack(s);
    if (!it) continue;
    if (i < c.size) c.setItem(i, it);
    else spill(it);
  }
}

function containerOf(e: Entity): Container | undefined {
  return e.getComponent(EntityComponentTypes.Inventory)?.container;
}

// ------------------------------------------------------------------ sacs à dos
const FACE: Record<string, Vector3> = {
  [Direction.Up]: { x: 0, y: 1, z: 0 }, [Direction.Down]: { x: 0, y: -1, z: 0 },
  [Direction.North]: { x: 0, y: 0, z: -1 }, [Direction.South]: { x: 0, y: 0, z: 1 },
  [Direction.East]: { x: 1, y: 0, z: 0 }, [Direction.West]: { x: -1, y: 0, z: 0 },
};

function placeSac(p: Player, item: ItemStack, at: Vector3): void {
  const dim = p.dimension;
  const ent = safe(() => dim.spawnEntity(item.typeId, at));
  if (!ent) return;
  const yaw = p.getRotation().y + 180;
  safe(() => ent.setRotation({ x: 0, y: yaw }));
  const raw = item.getDynamicProperty("pv:contenu");
  const c = containerOf(ent);
  if (c && typeof raw === "string") {
    const data = safe(() => JSON.parse(raw) as (SItem | null)[]) ?? [];
    fill(c, data, (it) => dim.spawnItem(it, at));
  }
  if (item.nameTag) ent.nameTag = item.nameTag;
  consumeHeld(p, 1);
  p.playSound("armor.equip_leather");
  p.onScreenDisplay.setActionBar(`${C.gold}Sac posé. ${C.gray}Touche-le pour l'ouvrir, ${C.white}accroupi + touche${C.gray} pour le reprendre.`);
  discover(p, "sacs");
}

function pickUpSac(p: Player, ent: Entity): void {
  const c = containerOf(ent);
  const stack = new ItemStack(ent.typeId, 1);
  if (c) {
    const data = dump(c, false);
    const n = data.filter((x) => x).length;
    if (n) {
      stack.setDynamicProperty("pv:contenu", JSON.stringify(data));
      stack.setLore([`§r§7Contient ${n} pile${n > 1 ? "s" : ""} d'objets`]);
    }
    c.clearAll();
  }
  if (ent.nameTag) stack.nameTag = ent.nameTag;
  ent.remove();
  const inv = inventory(p);
  const left = inv?.addItem(stack);
  if (left) p.dimension.spawnItem(left, p.location);
  p.playSound("armor.equip_leather", { pitch: 1.3 });
}

// ------------------------------------------------------------------ réserve personnelle (9 cases)
const open = new Map<string, { ent: Entity; born: number }>();

function cases(p: Player): number {
  return Math.min(RESERVE_CASES, Number(p.getDynamicProperty("pv:cases") ?? 0));
}

function key(ownerId: string): string {
  return `pv:reserve:${ownerId}`;
}

function enforce(ent: Entity, cap: number, owner?: Player): void {
  const c = containerOf(ent);
  if (!c) return;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (i >= cap) {
      if (it?.typeId !== LOCK) {
        if (it) {
          const left = owner ? inventory(owner)?.addItem(it) : it;
          if (left) ent.dimension.spawnItem(left, owner?.location ?? ent.location);
        }
        const lock = new ItemStack(LOCK, 1);
        lock.lockMode = ItemLockMode.slot;
        c.setItem(i, lock);
      }
    } else if (it?.typeId === LOCK) c.setItem(i, undefined);
  }
}

function save(ent: Entity): void {
  const owner = ent.getDynamicProperty("pv:proprio");
  const c = containerOf(ent);
  if (typeof owner !== "string" || !c) return;
  world.setDynamicProperty(key(owner), JSON.stringify(dump(c)));
}

function closeReserve(ent: Entity): void {
  if (!ent.isValid) return;
  save(ent);
  const owner = ent.getDynamicProperty("pv:proprio");
  containerOf(ent)?.clearAll();
  safe(() => ent.dimension.spawnParticle("minecraft:villager_happy", ent.location));
  ent.remove();
  if (typeof owner === "string") open.delete(owner);
}

function openReserve(p: Player): void {
  const cur = open.get(p.id);
  if (cur?.ent.isValid) {
    closeReserve(cur.ent);
    p.onScreenDisplay.setActionBar(`${C.gray}Réserve refermée.`);
    return;
  }
  const v = p.getViewDirection();
  const head = p.getHeadLocation();
  const at = { x: head.x + v.x * 1.6, y: head.y - 0.7 + v.y * 1.2, z: head.z + v.z * 1.6 };
  const ent = safe(() => p.dimension.spawnEntity("pv:reserve", at));
  if (!ent) return;
  ent.setDynamicProperty("pv:proprio", p.id);
  ent.nameTag = `Réserve de ${p.name}`;
  const raw = world.getDynamicProperty(key(p.id));
  const c = containerOf(ent);
  if (c && typeof raw === "string") fill(c, safe(() => JSON.parse(raw) as (SItem | null)[]) ?? [], (it) => give(p, it.typeId, it.amount));
  enforce(ent, cases(p), p);
  open.set(p.id, { ent, born: system.currentTick });
  p.playSound("armor.equip_leather", { pitch: 0.8 });
  const n = cases(p);
  p.onScreenDisplay.setActionBar(n
    ? `${C.gold}Réserve ouverte : ${C.white}${n}/${RESERVE_CASES} cases. ${C.gray}Touche la bourse qui flotte devant toi.`
    : `${C.yellow}Aucune case débloquée. ${C.gray}Accroupi + utilise la bourse pour en acheter (${PRIX} fer la case).`);
  discover(p, "reserve");
}

function countIron(p: Player): number {
  const inv = inventory(p);
  let n = 0;
  if (inv) for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === "minecraft:iron_ingot") n += it.amount;
  }
  return n;
}

function takeIron(p: Player, n: number): void {
  const inv = inventory(p);
  if (!inv) return;
  for (let i = 0; i < inv.size && n > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== "minecraft:iron_ingot") continue;
    const t = Math.min(n, it.amount);
    n -= t;
    if (it.amount > t) {
      it.amount -= t;
      inv.setItem(i, it);
    } else inv.setItem(i, undefined);
  }
}

function unlockMenu(p: Player): void {
  const n = cases(p);
  const iron = countIron(p);
  const f = new ActionFormData().title(`${C.gold}Réserve personnelle`).body(
    `${C.gray}Cases débloquées : ${C.white}${n}/${RESERVE_CASES}\n${C.gray}Prix : ${C.white}${PRIX} lingots de fer${C.gray} par case.\n` +
    `${C.gray}Tu as ${iron >= PRIX ? C.green : C.red}${iron}${C.gray} lingots de fer.\n\n${C.dark}Ta réserve te suit partout : utilise la bourse pour l'ouvrir.`);
  if (n < RESERVE_CASES) f.button(`Débloquer la case ${n + 1}\n${C.dark}${PRIX} lingots de fer`);
  f.button("Fermer");
  f.show(p).then((r) => {
    if (r.canceled || r.selection !== 0 || n >= RESERVE_CASES) return;
    if (!isCreative(p)) {
      if (countIron(p) < PRIX) {
        p.onScreenDisplay.setActionBar(`${C.red}Il te faut ${PRIX} lingots de fer.`);
        return;
      }
      takeIron(p, PRIX);
    }
    p.setDynamicProperty("pv:cases", n + 1);
    p.playSound("random.levelup", { pitch: 1.3 });
    p.onScreenDisplay.setActionBar(`${C.green}Case ${n + 1} débloquée ! ${C.gray}(${n + 1}/${RESERVE_CASES})`);
    const cur = open.get(p.id);
    if (cur?.ent.isValid) enforce(cur.ent, n + 1, p);
    if (n + 1 < RESERVE_CASES) system.runTimeout(() => unlockMenu(p), 10);
  }).catch(() => undefined);
}

// ------------------------------------------------------------------ enregistrement
export function registerSacs(ev: StartupEvent): void {
  ev.itemComponentRegistry.registerCustomComponent("pv:sac", {
    onUseOn(e) {
      const p = e.source;
      if (!(p instanceof Player) || !e.itemStack) return;
      const f = FACE[e.blockFace];
      const at = { x: e.block.x + f.x + 0.5, y: e.block.y + f.y, z: e.block.z + f.z + 0.5 };
      const it = e.itemStack;
      system.run(() => placeSac(p, it, at));
    },
  });
  ev.itemComponentRegistry.registerCustomComponent("pv:bourse", {
    onUse(e) {
      const p = e.source;
      system.run(() => (p.isSneaking ? unlockMenu(p) : openReserve(p)));
    },
  });
}

export function startSacs(): void {
  // accroupi + toucher un sac : le reprendre avec son contenu
  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const t = ev.target;
    if (!t.typeId.startsWith("pv:sac_")) return;
    if (!ev.player.isSneaking) return;
    ev.cancel = true;
    const p = ev.player;
    system.run(() => {
      if (t.isValid) pickUpSac(p, t);
    });
  });
  // la réserve ne s'ouvre que pour son propriétaire
  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    if (ev.target.typeId !== "pv:reserve") return;
    const owner = ev.target.getDynamicProperty("pv:proprio");
    if (owner !== ev.player.id) {
      ev.cancel = true;
      const p = ev.player;
      system.run(() => p.onScreenDisplay.setActionBar(`${C.red}Ce n'est pas ta réserve.`));
    }
  });
  // réserves restées ouvertes (monde rechargé) : on range leur contenu
  for (const d of ["minecraft:overworld", "minecraft:nether", "minecraft:the_end", "pv:primevale"]) {
    const dim = safe(() => world.getDimension(d));
    for (const e of (dim ? safe(() => dim.getEntities({ type: "pv:reserve" })) : undefined) ?? []) closeReserve(e);
  }
  system.runInterval(() => {
    const players = world.getAllPlayers();
    for (const [pid, o] of open) {
      if (!o.ent.isValid) {
        open.delete(pid);
        continue;
      }
      const p = players.find((x) => x.id === pid);
      const far = !p || p.dimension.id !== o.ent.dimension.id ||
        (p.location.x - o.ent.location.x) ** 2 + (p.location.y - o.ent.location.y) ** 2 + (p.location.z - o.ent.location.z) ** 2 > 36;
      if (far || system.currentTick - o.born > 1200) {
        closeReserve(o.ent);
        if (p) p.onScreenDisplay.setActionBar(`${C.gray}Réserve refermée (sauvegardée).`);
        continue;
      }
      enforce(o.ent, cases(p!), p);
      save(o.ent);
    }
    // une case verrouillée ne doit jamais sortir de la réserve
    for (const p of players) {
      const inv = inventory(p);
      if (!inv) continue;
      for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === LOCK) inv.setItem(i, undefined);
    }
  }, 10);
}

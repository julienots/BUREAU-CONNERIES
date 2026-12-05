// /pv:diagnostic <dimension> [x] [z] : génère/charge une zone de 48 x 48 blocs et compte
// les blocs de l'add-on qui s'y trouvent vraiment (minerais, terrain, décor) + les biomes.
import { BlockTypes, BlockVolume, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, StartupEvent, system, world } from "@minecraft/server";
import { DIM_ID, prepareArrival } from "./dimension.js";
import { GEANT_ID } from "./geant.js";
import { safe } from "./util.js";

declare const console: { warn(...a: unknown[]): void };

const DIMS: Record<string, string> = {
  monde: "minecraft:overworld", overworld: "minecraft:overworld", nether: "minecraft:nether", end: "minecraft:the_end",
  primevale: DIM_ID, geant: GEANT_ID,
};
const EXTRA = ["minecraft:chest", "minecraft:raw_iron_block", "minecraft:raw_copper_block", "minecraft:raw_gold_block", "minecraft:red_mushroom_block", "minecraft:mushroom_stem"];

async function run(name: string, x: number, z: number): Promise<void> {
  const id = DIMS[name] ?? name;
  const dim = safe(() => world.getDimension(id));
  if (!dim) {
    console.warn(`[diagnostic] dimension inconnue : ${name}`);
    return;
  }
  const R = 24;
  if (id === DIM_ID || id === GEANT_ID) {
    await prepareArrival(x, z, id);
  }
  const ta = `pv_diag_${Date.now() % 100000}`;
  await safe(() => world.tickingAreaManager.createTickingArea(ta, { dimension: dim, from: { x: x - R, y: 0, z: z - R }, to: { x: x + R, y: 0, z: z + R } }));
  await new Promise<void>((r) => system.runTimeout(() => r(), 40));
  const types = BlockTypes.getAll().map((b) => b.id).filter((b) => b.startsWith("pv:")).concat(EXTRA);
  const { min, max } = dim.heightRange;
  const counts: Record<string, number> = {};
  const vol = safe(() => dim.getBlocks(new BlockVolume({ x: x - R, y: min, z: z - R }, { x: x + R, y: max - 1, z: z + R }), { includeTypes: types }, true));
  if (vol) {
    for (const loc of vol.getBlockLocationIterator()) {
      const t = safe(() => dim.getBlock(loc)?.typeId);
      if (t) counts[t] = (counts[t] ?? 0) + 1;
    }
  }
  // contenu des coffres trouvés (structures avec trésor)
  let chestItems = 0;
  if (vol) {
    for (const loc of vol.getBlockLocationIterator()) {
      const b = safe(() => dim.getBlock(loc));
      if (b?.typeId !== "minecraft:chest") continue;
      const c = safe(() => b.getComponent("minecraft:inventory")?.container);
      if (c) for (let i = 0; i < c.size; i++) if (c.getItem(i)) chestItems++;
    }
  }
  if (counts["minecraft:chest"]) console.warn(`[diagnostic] ${id} : ${counts["minecraft:chest"]} coffre(s), ${chestItems} pile(s) d'objets dedans`);
  const biomes: Record<string, number> = {};
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const top = safe(() => dim.getTopmostBlock({ x: x + i * 10, z: z + j * 10 }));
    const b = safe(() => dim.getBiome({ x: x + i * 10, y: top ? top.y : 64, z: z + j * 10 }).id);
    if (b) biomes[b] = (biomes[b] ?? 0) + 1;
  }
  safe(() => world.tickingAreaManager.removeTickingArea(ta));
  const list = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace("minecraft:", "")}=${v}`).join(", ");
  console.warn(`[diagnostic] ${id} autour de ${x},${z} : ${list || "aucun bloc de l'add-on"}`);
  console.warn(`[diagnostic] ${id} biomes : ${Object.entries(biomes).map(([k, v]) => `${k}=${v}`).join(", ")}`);
}

export function registerDiagnostic(ev: StartupEvent): void {
  ev.customCommandRegistry.registerCommand(
    {
      name: "pv:diagnostic", description: "Compte les blocs de Primévale générés dans une zone",
      permissionLevel: CommandPermissionLevel.GameDirectors, cheatsRequired: false,
      mandatoryParameters: [{ name: "dimension", type: CustomCommandParamType.String }],
      optionalParameters: [{ name: "x", type: CustomCommandParamType.Integer }, { name: "z", type: CustomCommandParamType.Integer }],
    },
    (_origin, name: string, x?: number, z?: number) => {
      system.run(() => void run(name, x ?? 0, z ?? 0));
      return { status: CustomCommandStatus.Success, message: "Diagnostic lancé (résultat dans le journal)." };
    }
  );
}

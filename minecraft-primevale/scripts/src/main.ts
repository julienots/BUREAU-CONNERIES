// Primévale — Le Monde d'avant · Super Essence Studio
// Point d'entrée : enregistrement de la dimension, des composants et des boucles.
import { system, world, StartupEvent, CommandPermissionLevel, CustomCommandStatus, Player, BlockTypes, ItemTypes } from "@minecraft/server";
import { NB_BLOCS, NB_OBJETS, VERSION } from "./version.js";

declare const console: { warn(...a: unknown[]): void };
import { registerBlocks } from "./blocks.js";
import { registerItems, startEmberBoots, startGlider } from "./items.js";
import { DIM_ID, startGeneration } from "./dimension.js";
import { startPortals } from "./portal.js";
import { startLife } from "./life.js";
import { startIntro, openCodex } from "./codex.js";
import { startEnchants, startSpecialEnchants } from "./enchants.js";
import { registerSystems, startSystems } from "./systems.js";
import { registerAltar } from "./autel.js";
import { GEANT_ID } from "./geant.js";
import { registerDoor, startDoor } from "./porte.js";
import { registerDiagnostic } from "./diagnostic.js";
import { startCiel } from "./ciel.js";
import { startRetrofit } from "./retrofit.js";
import { registerSacs, startSacs } from "./sacs.js";
import { startBirds } from "./birds.js";
import { registerFours, startFours } from "./fours.js";
import { registerSurvie, startSurvie } from "./survie.js";
import { registerUtiles, startUtiles } from "./utiles.js";

system.beforeEvents.startup.subscribe((ev: StartupEvent) => {
  for (const id of [DIM_ID, GEANT_ID]) {
    try {
      ev.dimensionRegistry.registerCustomDimension(id);
    } catch {
      // déjà déclarée par un fichier du dossier dimensions/
    }
  }
  registerBlocks(ev);
  registerItems(ev);
  registerSacs(ev);
  registerFours(ev);
  registerSurvie(ev);
  registerUtiles(ev);
  registerSystems(ev);
  registerAltar(ev);
  registerDoor(ev);
  registerDiagnostic(ev);
  ev.customCommandRegistry.registerCommand(
    { name: "pv:codex", description: "Ouvre le Codex de Primévale", permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false },
    (origin) => {
      const p = origin.sourceEntity;
      if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: "Réservé aux joueurs." };
      system.run(() => openCodex(p));
      return { status: CustomCommandStatus.Success };
    }
  );
});

world.afterEvents.worldLoad.subscribe(() => {
  const nb = BlockTypes.getAll().filter((b) => b.id.startsWith("pv:")).length;
  const ni = ItemTypes.getAll().filter((i) => i.id.startsWith("pv:")).length;
  console.warn(`[Primévale ${VERSION}] blocs chargés ${nb}/${NB_BLOCS}, objets ${ni}/${NB_OBJETS}`);
  startGeneration();
  startPortals();
  startLife();
  startIntro();
  startEnchants();
  startSacs();
  startFours();
  startSurvie();
  startUtiles();
  startGlider();
  startEmberBoots();
  startDoor();
  startCiel();
  startRetrofit();
  startSystems();
  startSpecialEnchants();
  startBirds();
});

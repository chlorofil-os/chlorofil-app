/**
 * The first-run workspace (`MountOptions.seed`): built through the same registry tools the shell
 * calls (spec 07-commands), never written as stored JSON. The seed runs once, on an empty
 * workspace; its cards are not in the undo history.
 */
import {
  type CardId,
  type CommandRegistry,
  conforms,
  CREATE_OUTPUT,
  DEFAULT_CARD_TYPE,
  type JsonObject,
  ROOT_ID,
  TRASH_TYPE,
} from "@chlorofil-os/core";
import { NOTE_TYPE } from "@chlorofil-os/react";
import { COUNTER, type CounterData } from "./types/counter";

/** A root, a welcome note, a counter, a container holding a note, and the trash. */
export function seedWorkspace(registry: CommandRegistry): void {
  const call = (name: string, args: JsonObject) => {
    const result = registry.callToolSync(name, args, "ui");
    if (result.isError) throw new Error(`Seed: ${name} failed: ${result.content[0]?.text}`);
    return result.structuredContent;
  };
  const create = (parentId: CardId, type: string, title: string, data?: JsonObject): CardId => {
    const created = call("workspace.card.create", {
      parentId,
      type,
      title,
      ...(data ? { data } : {}),
    });
    if (!conforms(CREATE_OUTPUT, created)) throw new Error("Seed: create returned no id");
    return created.id;
  };

  call("workspace.card.rename", { cardId: ROOT_ID, title: "My workspace" });
  create(ROOT_ID, NOTE_TYPE, "Welcome", {
    text: "Every card here is a card type: notes, containers and the example counter (src/types/).",
  });
  create(ROOT_ID, COUNTER, "Cups of coffee", { count: 2 } satisfies CounterData);
  const ideas = create(ROOT_ID, DEFAULT_CARD_TYPE, "Ideas");
  create(ideas, NOTE_TYPE, "First idea", { text: "Add your own card type next to counter.ts." });
  call("workspace.card.create", { parentId: ROOT_ID, type: TRASH_TYPE });
}

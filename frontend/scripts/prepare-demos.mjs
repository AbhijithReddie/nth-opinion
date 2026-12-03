import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url, {
  alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
});
const { LIVE_ROOMS } = load("../src/config/rooms.ts");
const { ROOM_CHATS } = load("../src/config/roomChats.ts");
const directory = new URL("../public/replays/", import.meta.url);

function buildDemo(room) {
  const { fill, conversation, result } = room.example;
  const events = [];
  let time = 0;
  function add(event, data, after = 300) {
    time += after;
    events.push({ t: time, event, data });
  }
  const base = { room_id: room.id, source: "example", events };

  if (result.type === "verdict") {
    let round = 0;
    for (const { sender, text } of conversation) {
      if (sender === "pro") round++;
      add("turn_start", { speaker: sender, round });
      add("turn_end", { speaker: sender, round, text }, 1200);
    }
    add("judge", result.data, 900);
    add("done", {});
    return { ...base, setup: { topic: fill.message, rounds: round } };
  }

  const config = ROOM_CHATS[room.id];
  const title = fill.title ?? config.title.default;
  const context = { ...fill.context };
  if (config.title.contextKey) context[config.title.contextKey] = title;
  const first = conversation.findIndex((line) => line.sender === "user");
  const id = (index) => `example-${index}`;
  const message = { id: id(first), text: conversation[first].text };
  conversation.forEach((line, index) => {
    if ("mode" in line) {
      add("mode", { mode: line.mode });
      return;
    }
    if (index !== first) {
      if (line.sender !== "user") add("typing", { friend_id: line.sender });
      add("message", {
        id: id(index),
        friend_id: line.sender,
        text: line.text,
        reply_to: line.replyTo === undefined ? null : id(line.replyTo),
      }, 800);
    }
    for (const reaction of line.reactions ?? []) {
      add("reaction", { friend_id: reaction.by, message_id: id(index), emoji: reaction.emoji });
    }
  });
  add("your_turn", {});
  return {
    ...base,
    setup: {
      title,
      language: "english",
      participants: config.personas.filter((person) => config.cast.defaults.includes(person.id))
        .map(({ id, name }) => ({ id, name })),
      context,
    },
    message,
    summary: result.data,
  };
}

await mkdir(directory, { recursive: true });
for (const room of LIVE_ROOMS) {
  const path = new URL(`${room.id}.json`, directory);
  let existing;
  try {
    existing = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (existing && existing.source !== "example") continue;
  await writeFile(path, JSON.stringify(buildDemo(room)));
}

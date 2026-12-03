import { expect, test, type Page } from "@playwright/test";
import { ROOM_CHATS } from "../src/config/roomChats";
import { LIVE_ROOMS } from "../src/config/rooms";

const api = "http://localhost:8000";
const responseHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function sse(events: [string, unknown][]) {
  return events.map(([kind, data]) => `event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

test.beforeEach(async ({ page }) => {
  await page.route(`${api}/**`, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    const path = new URL(route.request().url()).pathname;
    if (path === "/health" || path === "/api/languages") {
      await route.fulfill({ json: path === "/health" ? { status: "ok" } : { languages: [] }, headers: responseHeaders });
      return;
    }
    const match = path.match(/^\/api\/rooms\/([^/]+)\/(message|summary)$/);
    if (match) {
      const room = LIVE_ROOMS.find(({ id }) => id === match[1])!;
      if (match[2] === "summary") {
        await route.fulfill({ json: room.example.result.data, headers: responseHeaders });
      } else {
        const request = route.request().postDataJSON();
        const speaker = room.cast[0].id;
        await route.fulfill({
          headers: responseHeaders,
          contentType: "text/event-stream",
          body: sse([
            ["typing", { friend_id: speaker }],
            ["message", { id: "qa-reply-" + request.message_id, friend_id: speaker, text: "QA reply received.", reply_to: request.message_id }],
            ["your_turn", {}],
          ]),
        });
      }
      return;
    }
    await route.fulfill({ status: 503, json: { detail: "QA mock missing" }, headers: responseHeaders });
  });
});

async function openGroup(page: Page) {
  await page.goto("/rooms/group-chat");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.locator("#chat-input")).toBeVisible();
}

async function openClearDialog(page: Page) {
  await page.getByRole("button", { name: "Chat options" }).click();
  await page.getByRole("menuitem", { name: "Clear chat" }).click();
  return page.getByRole("dialog", { name: "Clear this chat?" });
}

test("menu keyboard controls and Clear chat cancel, confirm, and persistence", async ({ page }) => {
  await openGroup(page);
  const input = page.locator("#chat-input");
  const poll = page.getByRole("button", { name: "Ask the group to vote" });
  await expect(poll).toBeDisabled();
  await input.fill("QA message to clear");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("QA message to clear\n");
  await input.press("Enter");
  await expect(page.locator('li[id^="msg-qa-reply-"]')).toBeVisible();
  await input.fill("QA draft to clear");

  const menuButton = page.getByRole("button", { name: "Chat options" });
  await menuButton.focus();
  await menuButton.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menuButton).toBeFocused();
  let clear = await openClearDialog(page);
  await expect(clear.getByRole("button", { name: "Cancel" })).toBeFocused();
  await clear.getByRole("button", { name: "Cancel" }).click();
  await expect(input).toHaveValue("QA draft to clear");
  await expect(page.getByText("You: QA message to clear", { exact: true })).toBeVisible();

  clear = await openClearDialog(page);
  await clear.getByRole("button", { name: "Clear chat" }).click();
  await expect(clear).toBeHidden();
  await expect(input).toHaveValue("");
  await expect(poll).toBeDisabled();
  await expect(page.getByText("You: QA message to clear", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "The Gang" })).toBeVisible();
  await expect(poll).toBeDisabled();
  await expect(input).toHaveValue("");
  await expect(page.locator('li[id^="msg-qa-reply-"]')).toHaveCount(0);
});

test("dictation displays interim and final text, sends once, and handles permission errors", async ({ page }) => {
  await page.addInitScript(() => {
    class TestRecognition extends EventTarget {
      onstart?: () => void;
      onresult?: (e: { results: unknown[] }) => void;
      onend?: () => void;
      onerror?: (e: { error: string }) => void;
      start() {
        Object.assign(window, { qaRecognition: this });
        this.onstart?.();
      }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: TestRecognition, configurable: true });
  });
  await openGroup(page);
  const input = page.locator("#chat-input");
  await input.fill("Typed");
  const mic = page.getByRole("button", { name: "Speak instead of typing" });
  await mic.click();
  await page.evaluate(() => {
    const recognition = Reflect.get(window, "qaRecognition");
    recognition.onresult({ results: [Object.assign([{ transcript: "first" }], { isFinal: false })] });
  });
  await expect(input).toHaveValue("Typed first");
  await page.evaluate(() => {
    const recognition = Reflect.get(window, "qaRecognition");
    recognition.onresult({ results: [Object.assign([{ transcript: "first sentence" }], { isFinal: true })] });
    recognition.onend();
  });
  await expect(input).toHaveValue("Typed first sentence");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(input).toHaveValue("");
  await expect(page.getByText("You: Typed first sentence", { exact: true })).toHaveCount(1);

  await mic.click();
  await page.evaluate(() => Reflect.get(window, "qaRecognition").onerror({ error: "not-allowed" }));
  const micError = page.getByRole("alert").filter({ hasText: "Microphone access is blocked" });
  await expect(micError).toBeVisible();
  await expect(mic).toBeEnabled();
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(micError).toHaveCount(0);

  let sends = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/group-chat/message") && request.method() === "POST") sends++;
  });
  await page.getByRole("checkbox", { name: "Hands-free" }).check();
  await mic.click();
  await page.evaluate(() => {
    const recognition = Reflect.get(window, "qaRecognition");
    recognition.onresult({ results: [Object.assign([{ transcript: "Send this once" }], { isFinal: true })] });
    recognition.onend();
    recognition.onend?.();
  });
  await expect(page.getByText("You: Send this once", { exact: true })).toHaveCount(1);
  await expect.poll(() => sends).toBe(1);
  await expect(input).toHaveValue("");
});

for (const room of LIVE_ROOMS) {
  test(`${room.title} runs its bundled demo and playback controls`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(room.href);
    expect(response?.ok()).toBe(true);
    await page.getByRole("button", { name: "Watch a demo" }).click();
    const controls = page.getByRole("region", { name: "Replay controls" });
    await expect(controls).toContainText("Replay of an example conversation");
    await controls.getByRole("button", { name: "Pause", exact: true }).click();
    await controls.getByRole("button", { name: "Resume", exact: true }).click();
    await controls.getByRole("button", { name: /Playback speed 1x/ }).click();
    await expect(controls.getByRole("button", { name: /Playback speed 2x/ })).toBeVisible();
    await controls.getByRole("button", { name: "Skip to end" }).click();
    await expect(controls).toContainText("finished");
    await expect(page.getByRole("button", { name: "Download PDF report" }).last()).toBeVisible();
    await controls.getByRole("button", { name: "Exit replay" }).click();
    await expect(controls).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  if (room.id === "debate") continue;
  const config = ROOM_CHATS[room.id as keyof typeof ROOM_CHATS];
  test(`${room.title} creates a room, sends and renders its summary`, async ({ page }) => {
    await page.goto(room.href);
    await page.getByRole("button", { name: "Try this example" }).first().click();
    await page.getByRole("button", { name: config.copy.create }).click();
    const input = page.locator("#chat-input");
    await expect(input).toHaveValue(room.example.fill.message);
    const sent = page.waitForRequest((request) => request.url().endsWith(`/${room.id}/message`) && request.method() === "POST");
    await page.getByRole("button", { name: "Send message" }).click();
    expect((await sent).postDataJSON().message).toBe(room.example.fill.message);
    await expect(page.locator('li[id^="msg-qa-reply-"]')).toBeVisible();
    await page.getByRole("button", { name: config.summary.button }).click();
    await expect(page.getByRole("button", { name: "Download PDF report" })).toBeVisible();
    await page.getByRole("button", { name: "Chat options" }).click();
    await page.getByRole("menuitem", { name: config.copy.editMenu }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator('li[id^="msg-qa-reply-"]')).toBeVisible();
  });
}

test("debate topic, rounds, live verdict, and reset work together", async ({ page }) => {
  const debate = LIVE_ROOMS[0];
  await page.route(`${api}/api/debate`, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    expect(route.request().postDataJSON().rounds).toBe(1);
    await route.fulfill({
      headers: responseHeaders,
      contentType: "text/event-stream",
      body: sse([
        ["turn_start", { speaker: "pro", round: 1 }],
        ["turn_end", { speaker: "pro", round: 1, text: "A test argument" }],
        ["judge", debate.example.result.data],
        ["done", {}],
      ]),
    });
  });
  await page.goto("/debate");
  await page.getByRole("button", { name: "Try this example" }).click();
  await expect(page.getByLabel("What should they debate?")).toHaveValue(debate.example.fill.message);
  const rounds = page.getByRole("group", { name: "Number of rounds" });
  await rounds.getByText("1", { exact: true }).click();
  await expect(rounds.getByRole("radio", { name: "1", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Start Debate" }).click();
  await expect(page.getByRole("button", { name: "Download PDF report" })).toBeVisible();
  await page.getByRole("button", { name: "New debate", exact: true }).first().click();
  await expect(page.getByLabel("What should they debate?")).toHaveValue("");
});

test("a live failure shows the demo and retries without losing the user's message", async ({ page }) => {
  await openGroup(page);
  await page.route(`${api}/api/rooms/group-chat/message`, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    await route.fulfill({
      status: 429,
      json: { detail: "Request limit reached." },
      headers: responseHeaders,
    });
    await page.unroute(`${api}/api/rooms/group-chat/message`);
  });
  await page.locator("#chat-input").fill("Retry this QA message");
  await page.getByRole("button", { name: "Send message" }).click();
  const alert = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "Try again" }) });
  await expect(alert.getByRole("button", { name: "Watch the demo" })).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator('li[id^="msg-qa-reply-"]')).toBeVisible();
  await expect(page.getByText("You: Retry this QA message", { exact: true })).toHaveCount(1);
});

test("call and chat share a draft and release a camera that resolves after exit", async ({ page }) => {
  await page.addInitScript(() => {
    let resolveCamera: (stream: unknown) => void;
    let closed = false;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: () => new Promise((resolve) => { resolveCamera = resolve; }) },
    });
    Object.assign(window, {
      qaResolveCamera: () => resolveCamera({ getTracks: () => [{ stop: () => { closed = true; } }] }),
      qaCameraClosed: () => closed,
    });
  });
  await openGroup(page);
  await page.locator("#chat-input").fill("Draft shared across views");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Call", exact: true }).click();
  await page.getByRole("button", { name: "Join call" }).click();
  await expect(page.locator("#call-input")).toHaveValue("Draft shared across views");
  await page.getByRole("button", { name: "Camera self-view" }).click();
  await page.getByRole("button", { name: "End call" }).click();
  await expect(page.locator("#chat-input")).toHaveValue("Draft shared across views");
  await page.evaluate(() => Reflect.get(window, "qaResolveCamera")());
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "qaCameraClosed")())).toBe(true);
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Call", exact: true }).click();
  await expect(page.getByRole("button", { name: "Join call" })).toBeVisible();
});

test("document paste validation, preview, remove, and upload", async ({ page }) => {
  const document = {
    doc_type: "resume",
    filename: "qa-resume.txt",
    pages: 1,
    char_count: 75,
    digest: "Synthetic resume digest for QA.",
  };
  await page.route(`${api}/api/documents/**`, async (route) => {
    await route.fulfill({ json: document, headers: responseHeaders });
  });
  await page.goto("/rooms/interview-panel");
  const resume = page.getByRole("heading", { name: "Resume Recommended" }).locator("../..");
  await resume.getByRole("button", { name: "Paste text instead" }).click();
  const useText = resume.getByRole("button", { name: "Use this text" });
  await expect(useText).toBeDisabled();
  await resume.getByLabel("Paste your resume").fill("A test candidate built an app and added automated tests for the dashboard.");
  await useText.click();
  await expect(resume.getByText(document.digest)).toBeVisible();
  await resume.getByRole("button", { name: "Remove resume" }).click();
  await expect(resume.getByText(document.digest)).toHaveCount(0);
  await resume.locator('input[type="file"]').setInputFiles({
    name: document.filename,
    mimeType: "text/plain",
    buffer: Buffer.from("A synthetic test resume for the interview flow."),
  });
  await expect(resume.getByText(document.digest)).toBeVisible();
  await page.reload();
  await expect(page.getByText(document.digest)).toHaveCount(0);
});

test("custom friend generation, editing, persistence and deletion", async ({ page }) => {
  await page.route(`${api}/api/personas/generate`, async (route) => {
    await route.fulfill({
      headers: responseHeaders,
      json: {
        name: "QA Coach", emoji: "🙂", colour: "#7B61A8",
        personality: "A patient coach", speaking_habits: "Brief sentences", typical_stance: "Try an example",
        avatar: { face: "round", skin: 3, hair: "short", hair_colour: "dark", accessory: "none", expression: "smile" },
      },
    });
  });
  await page.goto("/friends");
  const build = page.getByRole("button", { name: "Build my friend" });
  await expect(build).toBeDisabled();
  await page.locator("#friend-description").fill("A patient coach who suggests a short practical exercise.");
  await build.click();
  await page.getByRole("button", { name: "Save friend" }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.locator('input[id^="edit-name-"]').fill("QA Tutor");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  const friend = page.getByRole("heading", { name: "QA Tutor", exact: true });
  await expect(friend).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(friend).toHaveCount(0);
});

test("share privacy, card sizing and an actual PDF download", async ({ page }) => {
  await page.goto("/rooms/group-chat?demo=1");
  const controls = page.getByRole("region", { name: "Replay controls" });
  await controls.getByRole("button", { name: "Skip to end" }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const share = page.getByRole("dialog", { name: "Share your result" });
  await expect(share.getByRole("checkbox")).not.toBeChecked();
  await share.getByRole("radio", { name: /story/i }).click();
  await expect(share.getByRole("radio", { name: /story/i })).toBeChecked();
  await share.getByRole("button", { name: "Close" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF report" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  expect(await download.failure()).toBeNull();
});

test("public pages and account availability are reachable at this viewport", async ({ page }) => {
  for (const pathname of ["/", "/about", "/privacy", "/friends", "/offline", "/settings", "/conversations"]) {
    expect((await page.goto(pathname))?.ok()).toBe(true);
    await expect(page.getByRole("main")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }
  await expect(page.getByText("Accounts aren't available on this site.", { exact: false })).toBeVisible();
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).icons.length).toBeGreaterThan(0);
  expect((await page.request.get("/sw.js")).ok()).toBe(true);
});

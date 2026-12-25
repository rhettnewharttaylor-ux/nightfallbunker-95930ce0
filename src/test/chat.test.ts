import { describe, expect, it } from "vitest";
import { activeTypers, canSendChat, isUnreadMessage, readersOfMessage, type ChatMessage } from "@/game/chat";

const message: ChatMessage = { id: "message", user_id: "sender", sender_name: "Sam", body: "Hello", created_at: "2026-12-25T22:00:00Z" };
describe("world chat rules", () => {
  it("counts only other players' messages newer than their read progress", () => {
    expect(isUnreadMessage(message, "reader")).toBe(true);
    expect(isUnreadMessage(message, "sender")).toBe(false);
    expect(isUnreadMessage(message, "reader", "2026-12-25T21:59:59Z")).toBe(true);
    expect(isUnreadMessage(message, "reader", message.created_at)).toBe(false);
  });
  it("shows readers only after they reach the message, excluding the sender", () => {
    expect(readersOfMessage(message, [
      { user_id: "sender", read_at: message.created_at },
      { user_id: "reader", read_at: message.created_at },
      { user_id: "late", read_at: "2026-12-25T21:59:59Z" },
    ])).toBe(1);
  });
  it("expires typing, excludes yourself and lists each player once across tabs", () => {
    const entry = { id: "reader", name: "Riley", typing: true, expiresAt: 5000 };
    expect(activeTypers([entry, entry, { ...entry, id: "self" }, { ...entry, id: "idle", typing: false }], "self", 1000)).toEqual(["Riley"]);
    expect(activeTypers([entry], "self", 5000)).toEqual([]);
  });
  it("rejects empty, oversized and too-fast messages", () => {
    expect(canSendChat(" ", 0, 1000)).toBe(false);
    expect(canSendChat("a".repeat(241), 0, 1000)).toBe(false);
    expect(canSendChat("Hi", 0, 999)).toBe(false);
    expect(canSendChat("Hi", 0, 1000)).toBe(true);
  });
});
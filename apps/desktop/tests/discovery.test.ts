import { deviceUrl } from "../electron/platform/socket.ts";
import { describe, expect, it, vi } from "vitest";
import { createRegistry, toFound, type ServiceRecord } from "../electron/platform/discoveryMap.ts";

const record = (patch: Partial<ServiceRecord> = {}): ServiceRecord => ({
  fqdn: "desk._displayhub._tcp.local", port: 7780, host: "desk.local", addresses: ["fe80::1", "fd00::2", "192.168.1.20"],
  txt: { id: "AABBCCDDEEFF" }, ...patch,
});

describe("discovery mapping", () => {
  it("prefers IPv4 and takes the id from TXT", () => {
    expect(toFound(record())).toEqual({ id: "aabbccddeeff", host: "192.168.1.20", port: 7780 });
  });

  it("falls back past link-local addresses to IPv6, then the host name", () => {
    expect(toFound(record({ addresses: ["fe80::1", "fd00::2"] }))?.host).toBe("fd00::2");
    expect(toFound(record({ addresses: ["fe80::1"] }))?.host).toBe("desk.local");
  });

  it("ignores services without an id", () => {
    expect(toFound(record({ txt: {} }))).toBeNull();
    expect(toFound(record({ txt: undefined }))).toBeNull();
  });

  it("reports the full list only when it changes, and handles down", () => {
    const onChange = vi.fn();
    const registry = createRegistry(onChange);
    registry.up(record());
    registry.up(record());
    expect(onChange).toHaveBeenCalledTimes(1);
    registry.up(record({ addresses: ["192.168.1.21"] }));
    expect(onChange).toHaveBeenLastCalledWith([{ id: "aabbccddeeff", host: "192.168.1.21", port: 7780 }]);
    registry.down(record());
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("forgets a display only after several silent rounds", () => {
    const onChange = vi.fn();
    const registry = createRegistry(onChange);
    registry.up(record());
    for (let i = 0; i < 3; i++) registry.nextRound();
    expect(onChange).toHaveBeenCalledTimes(1);
    registry.up(record());
    registry.nextRound();
    expect(onChange).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 3; i++) registry.nextRound();
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});

it("dials only plain hosts", () => {
  expect(deviceUrl("192.168.1.5", 7780)).toBe("ws://192.168.1.5:7780/ws");
  expect(deviceUrl("fd00::5", 7780)).toBe("ws://[fd00::5]:7780/ws");
  for (const host of ["evil/x?", "user@host", "a#b", "a b", ""]) expect(() => deviceUrl(host, 7780)).toThrow();
});

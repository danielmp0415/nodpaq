import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
vi.mock("@prisma/client", () => ({
  PrismaClient: class {
    $queryRaw = queryRaw;
  },
}));

const { app } = await import("./app.js");

let server: Server;
let baseUrl: string;

beforeAll(() => {
  server = app.listen(0);
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

describe("GET /health", () => {
  it("responde ok cuando la base de datos contesta", async () => {
    queryRaw.mockResolvedValueOnce([1]);
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", database: "connected" });
  });

  it("responde 503 cuando la base de datos falla", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    queryRaw.mockRejectedValueOnce(new Error("sin conexión"));
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "error", database: "unreachable" });
  });
});

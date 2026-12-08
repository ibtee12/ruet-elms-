import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const { mockGetToken, mockProcessReminders, mockRunAnalyticsSnapshotJob } =
  vi.hoisted(() => ({
    mockGetToken: vi.fn(),
    mockProcessReminders: vi.fn(),
    mockRunAnalyticsSnapshotJob: vi.fn(),
  }));

vi.mock("next-auth/jwt", () => ({
  getToken: mockGetToken,
}));

vi.mock("@/services/reminders", () => ({
  processReminders: mockProcessReminders,
}));

vi.mock("@/services/analytics", () => ({
  runAnalyticsSnapshotJob: mockRunAnalyticsSnapshotJob,
}));

import { middleware } from "@/middleware";
import {
  GET as remindersGet,
  POST as remindersPost,
} from "@/app/api/cron/reminders/route";
import {
  GET as analyticsGet,
  POST as analyticsPost,
} from "@/app/api/cron/analytics/route";

describe("T0: Middleware & Cron Route Stabilization", () => {
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-cron-secret-value";
  });

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  describe("/api/cron/reminders", () => {
    it("accepts GET with valid CRON_SECRET", async () => {
      const summary = { processed: 3, sent: 2 };
      mockProcessReminders.mockResolvedValue(summary);

      const req = new NextRequest("http://localhost:3000/api/cron/reminders", {
        method: "GET",
        headers: {
          authorization: "Bearer test-cron-secret-value",
        },
      });

      const res = await remindersGet(req);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ success: true, summary });
      expect(mockProcessReminders).toHaveBeenCalledTimes(1);
    });

    it("accepts POST with valid CRON_SECRET", async () => {
      const summary = { processed: 1, sent: 1 };
      mockProcessReminders.mockResolvedValue(summary);

      const req = new NextRequest("http://localhost:3000/api/cron/reminders", {
        method: "POST",
        headers: {
          authorization: "Bearer test-cron-secret-value",
        },
      });

      const res = await remindersPost(req);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ success: true, summary });
      expect(mockProcessReminders).toHaveBeenCalledTimes(1);
    });

    it("rejects missing or invalid secret with 401 for GET and POST", async () => {
      const missingGet = new NextRequest(
        "http://localhost:3000/api/cron/reminders",
        { method: "GET" }
      );
      const wrongPost = new NextRequest(
        "http://localhost:3000/api/cron/reminders",
        {
          method: "POST",
          headers: { authorization: "Bearer wrong-secret" },
        }
      );

      expect((await remindersGet(missingGet)).status).toBe(401);
      expect((await remindersPost(wrongPost)).status).toBe(401);
      expect(mockProcessReminders).not.toHaveBeenCalled();
    });
  });

  describe("/api/cron/analytics", () => {
    it("accepts GET with valid CRON_SECRET and forwards query params", async () => {
      const summary = { snapshotsCreated: 12 };
      mockRunAnalyticsSnapshotJob.mockResolvedValue(summary);

      const req = new NextRequest(
        "http://localhost:3000/api/cron/analytics?date=2026-10-10&offeringId=off_123",
        {
          method: "GET",
          headers: {
            authorization: "Bearer test-cron-secret-value",
          },
        }
      );

      const res = await analyticsGet(req);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ success: true, summary });
      expect(mockRunAnalyticsSnapshotJob).toHaveBeenCalledWith({
        date: new Date("2026-10-10"),
        offeringId: "off_123",
      });
    });

    it("accepts POST with valid CRON_SECRET and forwards JSON body", async () => {
      const summary = { snapshotsCreated: 5 };
      mockRunAnalyticsSnapshotJob.mockResolvedValue(summary);

      const req = new NextRequest("http://localhost:3000/api/cron/analytics", {
        method: "POST",
        headers: {
          authorization: "Bearer test-cron-secret-value",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          date: "2026-10-11",
          offeringId: "off_456",
        }),
      });

      const res = await analyticsPost(req);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ success: true, summary });
      expect(mockRunAnalyticsSnapshotJob).toHaveBeenCalledWith({
        date: new Date("2026-10-11"),
        offeringId: "off_456",
      });
    });

    it("rejects missing or invalid secret with 401 for GET and POST", async () => {
      const missingGet = new NextRequest(
        "http://localhost:3000/api/cron/analytics",
        { method: "GET" }
      );
      const wrongPost = new NextRequest(
        "http://localhost:3000/api/cron/analytics",
        {
          method: "POST",
          headers: { authorization: "Bearer invalid" },
        }
      );

      expect((await analyticsGet(missingGet)).status).toBe(401);
      expect((await analyticsPost(wrongPost)).status).toBe(401);
      expect(mockRunAnalyticsSnapshotJob).not.toHaveBeenCalled();
    });
  });

  describe("middleware", () => {
    it("allows /api/cron/reminders and /api/cron/analytics without a session token", async () => {
      const remRes = await middleware(
        new NextRequest("http://localhost:3000/api/cron/reminders")
      );
      const anaRes = await middleware(
        new NextRequest("http://localhost:3000/api/cron/analytics")
      );

      expect(remRes.status).toBe(200);
      expect(remRes.headers.get("location")).toBeNull();
      expect(anaRes.status).toBe(200);
      expect(anaRes.headers.get("location")).toBeNull();
      expect(mockGetToken).not.toHaveBeenCalled();
    });

    it("allows DEPT_ADMIN on /teach/*/analytics and /api/teach/*/analytics/export", async () => {
      mockGetToken.mockResolvedValue({
        id: "dept_admin_1",
        role: "DEPT_ADMIN",
        mustChangePassword: false,
      });

      const analyticsRes = await middleware(
        new NextRequest("http://localhost:3000/teach/off123/analytics")
      );
      const analyticsSubRes = await middleware(
        new NextRequest("http://localhost:3000/teach/off123/analytics/sub")
      );
      const exportApiRes = await middleware(
        new NextRequest(
          "http://localhost:3000/api/teach/off123/analytics/export"
        )
      );

      expect(analyticsRes.status).toBe(200);
      expect(analyticsRes.headers.get("location")).toBeNull();
      expect(analyticsSubRes.status).toBe(200);
      expect(analyticsSubRes.headers.get("location")).toBeNull();
      expect(exportApiRes.status).toBe(200);
      expect(exportApiRes.headers.get("location")).toBeNull();
    });

    it("redirects DEPT_ADMIN to /forbidden on /teach/off123/assignments and /teach", async () => {
      mockGetToken.mockResolvedValue({
        id: "dept_admin_1",
        role: "DEPT_ADMIN",
        mustChangePassword: false,
      });

      const assignmentsRes = await middleware(
        new NextRequest("http://localhost:3000/teach/off123/assignments")
      );
      const teachRootRes = await middleware(
        new NextRequest("http://localhost:3000/teach")
      );

      expect(assignmentsRes.status).toBe(307);
      expect(assignmentsRes.headers.get("location")).toBe(
        "http://localhost:3000/forbidden"
      );
      expect(teachRootRes.status).toBe(307);
      expect(teachRootRes.headers.get("location")).toBe(
        "http://localhost:3000/forbidden"
      );
    });

    it("redirects STUDENT to /forbidden on /teach/off123/analytics", async () => {
      mockGetToken.mockResolvedValue({
        id: "student_1",
        role: "STUDENT",
        mustChangePassword: false,
      });

      const res = await middleware(
        new NextRequest("http://localhost:3000/teach/off123/analytics")
      );

      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        "http://localhost:3000/forbidden"
      );
    });

    it("allows TEACHER and SUPER_ADMIN on /teach/off123/analytics and /teach/off123/assignments", async () => {
      for (const role of ["TEACHER", "SUPER_ADMIN"] as const) {
        mockGetToken.mockResolvedValue({
          id: `${role.toLowerCase()}_1`,
          role,
          mustChangePassword: false,
        });

        const analyticsRes = await middleware(
          new NextRequest("http://localhost:3000/teach/off123/analytics")
        );
        const assignmentsRes = await middleware(
          new NextRequest("http://localhost:3000/teach/off123/assignments")
        );

        expect(analyticsRes.status).toBe(200);
        expect(analyticsRes.headers.get("location")).toBeNull();
        expect(assignmentsRes.status).toBe(200);
        expect(assignmentsRes.headers.get("location")).toBeNull();
      }
    });
  });
});

import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "fs/promises";
import path from "path";
import {
  createLocalFileDownloadResponse,
  deleteFromSupabaseBucket,
  getSignedDownloadUrl,
  isLocalStorageFallbackEnabled,
  LOCAL_STORAGE_URL_PREFIX,
  uploadToSupabaseBucket,
} from "@/lib/storage";

describe("Local Filesystem Storage Fallback", () => {
  const origUrl = process.env.SUPABASE_URL;
  const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const testKeys: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    if (origUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = origUrl;

    if (origKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origKey;

    for (const k of testKeys.splice(0)) {
      await deleteFromSupabaseBucket(k);
    }
  });

  it("enables local fallback ONLY when Supabase URL or key is missing or placeholder", () => {
    process.env.SUPABASE_URL = "https://your-project-id.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "your-supabase-service-role-key";
    expect(isLocalStorageFallbackEnabled()).toBe(true);

    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real_looking_jwt_payload_signature_value";
    expect(isLocalStorageFallbackEnabled()).toBe(true);

    process.env.SUPABASE_URL = "https://realproject123.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real_looking_jwt_payload_signature_value";
    expect(isLocalStorageFallbackEnabled()).toBe(false);
  });

  it("uploads, streams, and deletes PDF files locally without calling fetch when placeholders are configured", async () => {
    process.env.SUPABASE_URL = "https://your-project-id.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "your-supabase-service-role-key";

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const fileKey = `submissions/test-${Date.now()}/CSE_3205_Grades_2203010_2026.pdf`;
    testKeys.push(fileKey);

    const pdfBytes = Buffer.from("%PDF-1.4\n%RUET ELMS Test Submission\n");
    const uploadRes = await uploadToSupabaseBucket(
      fileKey,
      pdfBytes,
      "application/pdf"
    );
    expect(uploadRes).toEqual({ success: true });
    expect(fetchSpy).not.toHaveBeenCalled();

    const localDiskPath = path.resolve(process.cwd(), ".local-uploads", fileKey);
    const stat = await fs.stat(localDiskPath);
    expect(stat.size).toBe(pdfBytes.length);

    const signedUrl = await getSignedDownloadUrl(fileKey, 60);
    expect(signedUrl).toBe(`${LOCAL_STORAGE_URL_PREFIX}${fileKey}`);
    expect(fetchSpy).not.toHaveBeenCalled();

    const downloadRes = await createLocalFileDownloadResponse(
      fileKey,
      "CSE_3205_Grades_2203010_2026.pdf",
      "application/pdf"
    );
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("Content-Type")).toBe("application/pdf");
    expect(downloadRes.headers.get("Content-Disposition")).toBe(
      'inline; filename="CSE_3205_Grades_2203010_2026.pdf"'
    );

    const returnedBytes = Buffer.from(await downloadRes.arrayBuffer());
    expect(returnedBytes.equals(pdfBytes)).toBe(true);

    await deleteFromSupabaseBucket(fileKey);
    await expect(fs.stat(localDiskPath)).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects path traversal file keys in local storage helpers", async () => {
    process.env.SUPABASE_URL = "https://your-project-id.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "your-supabase-service-role-key";

    const badUpload = await uploadToSupabaseBucket(
      "../../etc/passwd",
      Buffer.from("bad"),
      "text/plain"
    );
    expect(badUpload.success).toBe(false);
    await expect(getSignedDownloadUrl("../../etc/passwd")).rejects.toThrow(
      /Invalid storage file key/
    );
  });
});

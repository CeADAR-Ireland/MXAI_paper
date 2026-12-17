import { Router, Request, Response } from "express";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../config/storage";
import { StorageController } from "../controllers/storage.controller";

const router = Router();

router.get("/download/folder/*", StorageController.getFolder);

router.get("/download/url/*key", StorageController.getDownloadUrl);

router.get("/:key(*)", async (req: Request, res: Response) => {
  const key = req.params.key;
  console.log("key:", key);

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: process.env.MINIO_BUCKET_RESULT,
        Key: key,
      }),
    );
    res.setHeader(
      "Content-Type",
      response.ContentType || "application/octet-stream",
    );
    (response.Body as any).pipe(res);
  } catch (error) {
    console.log("MinIO error:", error);
    res.status(404).json({ message: "File not found" });
  }
});

export default router;

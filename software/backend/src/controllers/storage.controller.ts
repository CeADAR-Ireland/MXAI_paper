import { Request, Response } from "express";
import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

import { v4 as uuidv4 } from "uuid";
import { PassThrough, Readable } from "stream";
const MINIO_BUCKET = process.env.MINIO_BUCKET;
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { asyncHandler } from "../utils/asyncHandler";
import { AuthenticatedRequest } from "../types/keyCloak.types";
import { storageService } from "../services/storage.service";

// Change import at top
import { s3Client, s3PublicClient, BUCKET_NAME } from "../config/storage";

// Internal endpoint for server-to-server communication (e.g. http://minio:8000)
const MINIO_INTERNAL_ENDPOINT =
  process.env.MINIO_ENDPOINT || "http://minio:8000";

// Public endpoint for browser-accessible URLs
// On local: same as internal (http://localhost:8000)
const MINIO_PUBLIC_ENDPOINT =
  process.env.MINIO_PUBLIC_ENDPOINT || MINIO_INTERNAL_ENDPOINT;

export class StorageController {
  /**
   * Upload file
   */
  static async uploadFile(req: Request, res: Response) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
        });
      }

      const file = req.file;
      const key = `${uuidv4()}-${file.originalname}`;

      const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      });

      await s3Client.send(command);

      return res.status(200).json({
        success: true,
        message: "File uploaded successfully",
        data: {
          key,
          bucket: BUCKET_NAME,
        },
      });
    } catch (error) {
      console.error("Upload error:", error);

      return res.status(500).json({
        success: false,
        message: "Upload failed",
        error,
      });
    }
  }

  /**
   * Get file
   */
  static async getFile(req: Request, res: Response) {
    try {
      const key = (req.params as any)[0] || req.params.key;
      console.log("🔑 getFile key:", key);

      const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
      });

      const response = await s3Client.send(command);

      if (!response.Body) {
        return res
          .status(404)
          .json({ success: false, message: "File not found" });
      }

      // ── Resolve content-type from extension if MinIO returns generic ──
      const ext = key.split(".").pop()?.toLowerCase();
      const extContentTypeMap: Record<string, string> = {
        html: "text/html; charset=utf-8",
        json: "application/json",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        csv: "text/csv",
        txt: "text/plain",
        ttl: "text/turtle",
        pkl: "application/octet-stream",
      };

      const resolvedContentType =
        response.ContentType &&
        response.ContentType !== "application/octet-stream"
          ? response.ContentType
          : extContentTypeMap[ext || ""] || "application/octet-stream";

      res.setHeader("Content-Type", resolvedContentType);

      // Allow iframe rendering
      res.setHeader("X-Frame-Options", "ALLOWALL");
      res.setHeader("Content-Security-Policy", "frame-ancestors *");

      const stream = response.Body as Readable;
      return stream.pipe(res);
    } catch (error: any) {
      if (error.name === "NoSuchKey" || error.Code === "NoSuchKey") {
        return res
          .status(404)
          .json({ success: false, message: "File not found" });
      }
      if (error.name === "NoSuchBucket" || error.Code === "NoSuchBucket") {
        return res
          .status(404)
          .json({ success: false, message: "File not found" });
      }
      console.error("Get file error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to fetch file" });
    }
  }

  /**
   * Delete file
   */
  static async deleteFile(req: Request, res: Response) {
    try {
      const { key } = req.params;

      const command = new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
      });

      await s3Client.send(command);

      return res.status(200).json({
        success: true,
        message: "File deleted successfully",
      });
    } catch (error) {
      console.error("Delete error:", error);

      return res.status(500).json({
        success: false,
        message: "Delete failed",
      });
    }
  }

  /**
   * List files
   */
  static async listFiles(req: Request, res: Response) {
    try {
      const command = new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
      });

      const response = await s3Client.send(command);

      return res.status(200).json({
        success: true,
        data: response.Contents || [],
      });
    } catch (error: any) {
      if (error.name === "NoSuchBucket" || error.Code === "NoSuchBucket") {
        return res.status(200).json({ success: true, data: [] });
      }
      return res.status(500).json({
        success: false,
        message: "Failed to list files",
      });
    }
  }

  /**
   * Generate pre-signed upload URL
   */
  static async generateUploadUrl(req: Request, res: Response) {
    try {
      const { fileName, contentType, folder } = req.body;

      if (!fileName || !contentType) {
        return res.status(400).json({
          success: false,
          message: "fileName and contentType required",
        });
      }

      const key = folder
        ? `${folder}/${uuidv4()}-${fileName}`
        : `${uuidv4()}-${fileName}`;

      const command = new PutObjectCommand({
        Bucket: MINIO_BUCKET,
        Key: key,
        ContentType: contentType,
      });

      // Generate presigned URL using internal client
      const rawUploadUrl = await getSignedUrl(
        s3PublicClient, // ← was s3Client
        command,
        { expiresIn: 300 },
      );

      // Replace internal MinIO host with public endpoint so browser can reach it
      //const uploadUrl = rawUploadUrl.replace(MINIO_INTERNAL_ENDPOINT, MINIO_PUBLIC_ENDPOINT);
      const uploadUrl = rawUploadUrl;

      // Public file URL for accessing after upload
      const fileUrl = `${MINIO_PUBLIC_ENDPOINT}/${MINIO_BUCKET}/${key}`;

      return res.status(200).json({
        success: true,
        data: {
          uploadUrl,
          key,
          fileUrl,
        },
      });
    } catch (error) {
      console.error("generateUploadUrl error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to generate upload URL",
      });
    }
  }

  /**
   * Save file metadata (optional but recommended)
   */
  static async saveFileMetadata(req: Request, res: Response) {
    try {
      const { key, fileName, fileUrl, size, contentType } = req.body;

      return res.status(200).json({
        success: true,
        message: "File metadata saved",
        data: {
          key,
          fileUrl,
        },
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
      });
    }
  }

  static async getFolder(
    req: Request,
    res: Response,
  ): Promise<Response | void> {
    try {
      const prefix = (req.params as any)[0] || req.params.key;
      const normalizedPrefix = prefix.endsWith("/") ? prefix : `${prefix}/`;
      console.log("📁 getFolder prefix:", normalizedPrefix);

      const listCommand = new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: normalizedPrefix,
      });

      const listResponse = await s3Client.send(listCommand);

      if (!listResponse.Contents || listResponse.Contents.length === 0) {
        return res
          .status(404)
          .json({ success: false, message: "Folder not found or empty" });
      }

      const folderName =
        normalizedPrefix.split("/").filter(Boolean).pop() || "download";
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${folderName}.zip"`,
      );

      const { ZipArchive } = require("archiver");

      const archive = new ZipArchive({ zlib: { level: 6 } });
      archive.on("error", (err) => {
        console.error("Archive error:", err);
        if (!res.headersSent) {
          res
            .status(500)
            .json({ success: false, message: "Failed to build archive" });
        }
      });

      archive.pipe(res);

      for (const obj of listResponse.Contents) {
        if (!obj.Key) continue;
        const getCommand = new GetObjectCommand({
          Bucket: BUCKET_NAME,
          Key: obj.Key,
        });
        const objResponse = await s3Client.send(getCommand);
        if (!objResponse.Body) continue;

        const relativePath = obj.Key.slice(normalizedPrefix.length);
        archive.append(objResponse.Body as Readable, {
          name: relativePath || obj.Key,
        });
      }

      await archive.finalize();
      return; // explicit — response already streamed via archive.pipe(res)
    } catch (error: any) {
      console.error("Get folder error:", error);
      if (!res.headersSent) {
        return res
          .status(500)
          .json({ success: false, message: "Failed to fetch folder" });
      }
      return; // headers already sent, nothing more we can send
    }
  }

  static async getDownloadUrl(req: Request, res: Response) {
    try {
      const key = (req.params as any)[0] || req.params.key;

      // TODO: check req.user (from your Keycloak JWT middleware) owns/can access this key's job

      const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        // optional: forces a real "Save As" download instead of inline
        ResponseContentDisposition: `attachment; filename="${key.split("/").pop()}"`,
      });

      const url = await getSignedUrl(s3Client, command, { expiresIn: 900 }); // 15 min

      return res.json({ success: true, url });
    } catch (error: any) {
      if (error.name === "NoSuchKey" || error.Code === "NoSuchKey") {
        return res
          .status(404)
          .json({ success: false, message: "File not found" });
      }
      console.error("Get download URL error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to generate download URL" });
    }
  }

  uploadWithStream = asyncHandler(
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const fileName =
          (req.headers["x-file-name"] as string) || `video-${Date.now()}.mp4`;

        const contentType =
          req.headers["content-type"] || "application/octet-stream";

        const passThrough = new PassThrough();

        req.pipe(passThrough);

        const result = await storageService.uploadVideoStream({
          stream: passThrough,
          fileName,
          folder: "videos",
          contentType,
        });

        res.json({
          success: true,
          data: result,
        });
      } catch (error) {
        console.error(error);

        res.status(500).json({
          error: "Video upload failed",
        });
      }
    },
  );
}

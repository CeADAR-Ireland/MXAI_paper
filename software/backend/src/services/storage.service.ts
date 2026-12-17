import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";

import { Upload } from "@aws-sdk/lib-storage";
import { s3Client } from "../config/storage";
import { v4 as uuid } from "uuid";
import mime from "mime-types";
import { Readable } from "stream";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET = process.env.MINIO_BUCKET!;

export interface UploadFileInput {
  buffer: Buffer;
  originalName: string;
  folder?: string;
}

export interface UploadStreamInput {
  stream: Readable;
  fileName: string;
  contentType?: string;
  folder?: string;
}

export interface UploadResult {
  key: string;
  url: string;
}

export interface StreamUploadOptions {
  stream: Readable;
  fileName: string;
  folder?: string;
  contentType?: string;
}

export interface StreamUploadResult {
  key: string;
  url: string;
}

export class StorageService {
  private bucket = BUCKET;

  async uploadFile(input: UploadFileInput): Promise<UploadResult> {
    const { buffer, originalName, folder = "" } = input;

    const extension = originalName.split(".").pop();
    const key = `${folder}/${uuid()}.${extension}`;

    const contentType = mime.lookup(originalName) || "application/octet-stream";

    const upload = new Upload({
      client: s3Client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      },
    });

    await upload.done();

    return {
      key,
      url: `${process.env.MINIO_ENDPOINT}/${this.bucket}/${key}`,
    };
  }

  async uploadVideoStream(
    options: StreamUploadOptions,
  ): Promise<StreamUploadResult> {
    const { stream, fileName, folder = "videos", contentType } = options;

    const extension = fileName.split(".").pop();

    const key = `${folder}/${uuid()}.${extension}`;

    const upload = new Upload({
      client: s3Client,

      params: {
        Bucket: BUCKET,
        Key: key,
        Body: stream,

        ContentType:
          contentType || mime.lookup(fileName) || "application/octet-stream",
      },

      // important for large files
      queueSize: 4,
      partSize: 10 * 1024 * 1024, // 10MB per part

      leavePartsOnError: false,
    });

    await upload.done();

    return {
      key,
      url: `${process.env.MINIO_ENDPOINT}/${BUCKET}/${key}`,
    };
  }

  async uploadStream(input: UploadStreamInput): Promise<UploadResult> {
    const { stream, fileName, folder = "", contentType } = input;

    const extension = fileName.split(".").pop();
    const key = `${folder}/${uuid()}.${extension}`;

    const upload = new Upload({
      client: s3Client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: stream,
        ContentType:
          contentType || mime.lookup(fileName) || "application/octet-stream",
      },
    });

    await upload.done();

    return {
      key,
      url: `${process.env.MINIO_ENDPOINT}/${this.bucket}/${key}`,
    };
  }

  async deleteFile(key: string): Promise<void> {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getFile(key: string) {
    return s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async generateSignedUrl(
    key: string,
    expiresIn: number = 3600,
  ): Promise<string> {
    console.log("🔑 generating signed url for key:", key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    // const signedUrl = await getSignedUrl(s3Client, command, { expiresIn });
    const signedUrl = await Promise.race([
      getSignedUrl(s3Client, command, { expiresIn }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("getSignedUrl timeout after 10s")),
          10000,
        ),
      ),
    ]);

    console.log("✅ signed url generated");
    //
    return signedUrl as string;
  }

  /*** Copy an object to a new key within the same bucket. Server-side copy —* no bytes pass through Node.*/
  async copyFile(sourceKey: string, destKey: string): Promise<void> {
    const copySource = encodeURIComponent(`${this.bucket}/${sourceKey}`);

    await s3Client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: copySource,
        Key: destKey,
      }),
    );
  }

  /*** Confirm an object exists at the given key.*/
  async fileExists(key: string): Promise<boolean> {
    try {
      await s3Client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return true;
    } catch (err: any) {
      if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
        return false;
      }
      throw err;
    }
  }

  /*** Move a file: copy to destKey, verify, then delete sourceKey.* Throws if copy or verification fails — source is left untouched.*/
  async moveFile(sourceKey: string, destKey: string): Promise<void> {
    await this.copyFile(sourceKey, destKey);

    const copied = await this.fileExists(destKey);
    if (!copied) {
      throw new Error(`Copy verification failed for ${destKey}`);
    }

    await this.deleteFile(sourceKey);
  }

  /**
   * Delete all objects under a given prefix (a "folder").
   * Batches deletes in groups of 1000 (S3 DeleteObjects limit).
   */
  async deleteFolder(prefix: string): Promise<number> {
    const normalizedPrefix = prefix.endsWith("/") ? prefix : `${prefix}/`;
    let deletedCount = 0;
    let continuationToken: string | undefined;

    do {
      const listResponse = await s3Client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: normalizedPrefix,
          ContinuationToken: continuationToken,
        }),
      );

      const objects = listResponse.Contents || [];
      if (objects.length > 0) {
        await s3Client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: {
              Objects: objects.map((obj) => ({ Key: obj.Key! })),
              Quiet: true,
            },
          }),
        );
        deletedCount += objects.length;
      }

      continuationToken = listResponse.IsTruncated
        ? listResponse.NextContinuationToken
        : undefined;
    } while (continuationToken);

    return deletedCount;
  }
}

export const storageService = new StorageService();

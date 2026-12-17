import { CreateBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

import { s3Client } from "../config/storage";

export async function initStorage(): Promise<void> {
  const bucket = process.env.MINIO_BUCKET!;

  for (let i = 0; i < 10; i++) {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));
      console.log("✅ Bucket exists:", bucket);
      return;
    } catch (err: any) {
      if (err?.code === "ECONNREFUSED" || err?.errno === -111) {
        console.warn(`⚠️ MinIO not ready, retrying in 3s... (${i + 1}/10)`);
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      try {
        console.log("Creating bucket:", bucket);
        await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
        console.log("✅ Bucket created:", bucket);
        return;
      } catch (createErr: any) {
        if (
          createErr.name === "BucketAlreadyOwnedByYou" ||
          createErr.Code === "BucketAlreadyOwnedByYou"
        ) {
          console.log("Bucket already exists:", bucket);
          return;
        }
        throw createErr;
      }
    }
  }
  console.warn("⚠️ MinIO not reachable after 10 retries, continuing anyway");
}

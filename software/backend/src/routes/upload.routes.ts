import { Router } from "express";
import { StorageController } from "../controllers/storage.controller";
import { upload } from "../middleware/upload.middleware";
import { protect } from "../middleware/keycloak.middleware";

const router = Router();

router.post("/upload", upload.single("file"), StorageController.uploadFile);

router.get("/file/*", StorageController.getFile);

router.delete("/file/:key", StorageController.deleteFile);

router.get("/files", StorageController.listFiles);

router.post("/presigned", StorageController.generateUploadUrl);

router.post("/save-file", StorageController.saveFileMetadata);

export default router;

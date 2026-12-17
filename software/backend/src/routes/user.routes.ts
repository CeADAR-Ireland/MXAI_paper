import { Router } from "express";
import { StorageController } from "../controllers/storage.controller";
import { upload } from "../middleware/upload.middleware";
import { protect } from "../middleware/keycloak.middleware";
import UserController from "../controllers/user.controller";

const router = Router();

router.get("/premium/status", protect(), UserController.checkIfPremium);

export default router;

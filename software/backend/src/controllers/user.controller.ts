import { checkPremiumEnabled } from "../services/ceadarAuth.service";
import { AuthenticatedRequest } from "../types/keyCloak.types";
import { asyncHandler } from "../utils/asyncHandler";

class UserController {
  checkIfPremium = asyncHandler(async (req, res) => {
    //const authReq = req as AuthenticatedRequest;

    try {
      res.json({ isPremium: await checkPremiumEnabled() });
    } catch (err) {
      res.status(500).send({ err: err });
    }
  });
}

export default new UserController();

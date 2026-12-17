import { checkPremiumEnabled } from "../services/ceadarAuth.service";
import { AppError } from "../utils/appError";

/**
 * Validate intent creation/update
 */
export const validateIntent = (
  req: {
    body: {
      intent_id?: any;
      dataset_id?: any;
      model_id?: any;
      mxai_purpose?: any;
      intent_desc?: any;
      mxai_method?: any;
      user_id?: any;
      modality?: any;
    };
  },
  res: any,
  next: (err?: AppError) => void,
) => {
  const {
    dataset_id,
    model_id,
    mxai_purpose,
    intent_desc,
    mxai_method,
    user_id,
    modality,
  } = req.body;

  const errors: string[] = [];

  // Required fields
  if (!dataset_id) errors.push("dataset_id is required");
  if (!model_id) errors.push("model_id is required");
  if (!mxai_purpose) errors.push("mxai_purpose is required");
  if (!intent_desc) errors.push("intent_desc is required");
  if (!mxai_method) errors.push("mxai_method is required");
  if (!user_id) errors.push("user_id is required");

  // Validate modality if provided
  if (modality) {
    const validModalities = [
      "Tabular",
      "Image",
      "Time Series",
      "Text",
      "Video",
      "Audio",
    ];
    if (!validModalities.includes(modality)) {
      errors.push(`modality must be one of: ${validModalities.join(", ")}`);
    }
  }

  // Validate intent_id format if provided
  if (req.body.intent_id && !/^INT-\d{4}$/.test(req.body.intent_id)) {
    errors.push("intent_id must follow format: INT-XXXX");
  }

  if (errors.length > 0) {
    return next(new AppError(errors.join("; "), 400));
  }

  next();
};

/**
 * Validate explanation creation/update
 */
export const validateExplanation = async (
  req: {
    body: {
      explnation_id?: any;
      version?: any;
      dataset_id?: any;
      model_id?: any;
      mxai_purpose?: any;
      explnation_desc?: any;
      mxai_method?: any;
      user_id?: any;
      modality?: any;
      status?: any;
      confidence_score?: any;
    };
  },
  res: any,
  next: (arg0?: AppError | undefined) => void,
) => {
  const {
    mxai_purpose,
    mxai_method,
    user_id,
    modality,
    status,
    confidence_score,
  } = req.body;

  const errors: string[] = [];

  // Required fields

  if (!mxai_purpose) errors.push("mxai_purpose is required");
  if (!mxai_method) errors.push("mxai_method is required");

  // Validate modality if provided
  if (modality) {
    const validModalities = [
      "Tabular",
      "Image",
      "TimeSeries",
      "Text",
      "Video",
      "Audio",
    ];
    if (!validModalities.includes(modality)) {
      errors.push(`modality must be one of: ${validModalities.join(", ")}`);
    }
  }

  // Validate status if provided
  if (status) {
    const validStatuses = ["Processing", "Explained", "Canceled", "Failed"];
    if (!validStatuses.includes(status)) {
      errors.push(`status must be one of: ${validStatuses.join(", ")}`);
    }
  }

  // Validate confidence_score if provided
  if (confidence_score !== undefined) {
    if (
      typeof confidence_score !== "number" ||
      confidence_score < 0 ||
      confidence_score > 1
    ) {
      errors.push("confidence_score must be a number between 0 and 1");
    }
  }

  // Validate explnation_id format if provided
  if (
    req.body.explnation_id &&
    !/^(XAI|MXAI)-\d{3}$/.test(req.body.explnation_id)
  ) {
    errors.push("explnation_id must follow format: XAI-XXX or MXAI-XXX");
  }

  // Validate version format if provided
  if (req.body.version && !/^\d+\.\d+$/.test(req.body.version)) {
    errors.push("version must follow format: X.X");
  }

  if (errors.length > 0) {
    return next(new AppError(errors.join("; "), 400));
  }

  const PREMIUM_MODALITIES = ["TimeSeries", "Text", "Image"];
  if (modality && PREMIUM_MODALITIES.includes(modality)) {
    try {
      const premiumEnabled = await checkPremiumEnabled();
      if (!premiumEnabled) {
        return next(
          new AppError(
            `modality '${modality}' requires Advanced tier, which is not enabled on this deployment`,
            403,
          ),
        );
      }
    } catch (err) {
      return next(
        err instanceof AppError
          ? err
          : new AppError("Unable to verify tier entitlement", 500),
      );
    }
  }

  next();
};

export const validateStatusUpdateExplanation = (
  req: { body: { explanation_id?: any; error_message?: any; status: any } },
  res: any,
  next: (err?: AppError) => void,
) => {
  const { explanation_id, status, error_message } = req.body;

  const errors: string[] = [];

  // Required fields

  if (!explanation_id) errors.push("explanation_id is required");
  if (!status) errors.push("status is required");

  // Validate status if provided
  if (status) {
    let validStatuses = [
      "Processing",
      "Explained",
      "Canceled",
      "Failed",
      "success",
      "pending",
      "Success",
      "Pending",
      "failed",
    ];

    if (!validStatuses.includes(status)) {
      errors.push(`status must be one of: ${validStatuses.join(", ")}`);
    }
  }

  if (errors.length > 0) {
    return next(new AppError(errors.join("; "), 400));
  }

  next();
};

/**
 * Validate pagination parameters
 */
export const validatePagination = (
  req: { query: { page: any; limit: any } },
  res: any,
  next: (err?: AppError) => void,
) => {
  const { page, limit } = req.query;

  if (page && (isNaN(page) || page < 1)) {
    return next(new AppError("page must be a positive integer", 400));
  }

  if (limit && (isNaN(limit) || limit < 1 || limit > 100)) {
    return next(new AppError("limit must be between 1 and 100", 400));
  }

  next();
};

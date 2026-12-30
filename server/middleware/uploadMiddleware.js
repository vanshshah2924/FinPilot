
// middleware/uploadMiddleware.js

"use strict";

const multer = require("multer");
const path = require("path");

const {
  detectFileType,
  SUPPORTED_EXTENSIONS,
  MAX_FILE_SIZE,
} = require("../services/parseFile");

// ==========================================
// ALLOWED FILE EXTENSIONS
// ==========================================

const ALLOWED_EXTENSIONS = [
  ...SUPPORTED_EXTENSIONS,
  ".xls",
];

// ==========================================
// CUSTOM UPLOAD ERROR
// ==========================================

class UploadError extends Error {
  constructor(message, code) {
    super(message);

    this.name = "UploadError";
    this.code = code;
  }
}

// ==========================================
// FILE EXTENSION VALIDATION
// ==========================================

function validateExtension(filename) {
  const extension = path
    .extname(String(filename || ""))
    .toLowerCase();

  if (
    !ALLOWED_EXTENSIONS.includes(extension)
  ) {
    throw new UploadError(
      "Unsupported file type. Please upload a CSV, Excel (.xlsx), or PDF statement.",
      "UNSUPPORTED_FILE_TYPE"
    );
  }

  if (extension === ".xls") {
    throw new UploadError(
      "Legacy .xls files are not supported. Open the file in Excel and save it as .xlsx.",
      "LEGACY_EXCEL_FORMAT"
    );
  }

  return extension;
}

// ==========================================
// FILE CONTENT VALIDATION
// ==========================================

function validateUploadedFile(file) {
  if (!file) {
    throw new UploadError(
      "Please select a bank statement file to upload.",
      "FILE_REQUIRED"
    );
  }

  validateExtension(
    file.originalname
  );

  if (
    !Buffer.isBuffer(file.buffer) ||
    file.buffer.length === 0
  ) {
    throw new UploadError(
      "The uploaded file is empty.",
      "EMPTY_FILE"
    );
  }

  if (
    file.buffer.length > MAX_FILE_SIZE
  ) {
    throw new UploadError(
      "The uploaded file exceeds the maximum size of 5 MB.",
      "LIMIT_FILE_SIZE"
    );
  }

  // Verify actual file content.
  // Do not trust the browser MIME type alone.

  let fileType;

  try {
    fileType = detectFileType(
      file.buffer,
      file.originalname
    );
  } catch (error) {
    throw new UploadError(
      error.message,
      "INVALID_FILE_CONTENT"
    );
  }

  return fileType;
}

// ==========================================
// MULTER CONFIGURATION
// ==========================================

const upload = multer({
  // Keep files temporarily in memory.
  // Do not save uploaded statements to disk.

  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,

    // Only one statement per upload.
    files: 1,

    // Limit additional multipart fields.
    fields: 5,

    // Maximum size of each text field.
    fieldSize: 1024,

    // Maximum multipart sections.
    parts: 7,

    fieldNameSize: 100,
  },

  fileFilter: (req, file, cb) => {
    try {
      validateExtension(
        file.originalname
      );

      cb(null, true);
    } catch (error) {
      cb(error);
    }
  },
});

// ==========================================
// UPLOAD ERROR MESSAGES
// ==========================================

function getUploadErrorMessage(error) {
  switch (error.code) {
    case "LIMIT_FILE_SIZE":
      return "File is too large. Maximum supported size is 5 MB.";

    case "LIMIT_FILE_COUNT":
      return "Only one bank statement can be uploaded at a time.";

    case "LIMIT_UNEXPECTED_FILE":
      return 'Upload exactly one file using the "file" field.';

    case "LIMIT_FIELD_COUNT":
      return "Too many additional upload fields.";

    case "LIMIT_FIELD_VALUE":
      return "An upload field exceeds the maximum allowed size.";

    case "LIMIT_FIELD_KEY":
      return "An upload field name is too long.";

    case "LIMIT_PART_COUNT":
      return "The upload request contains too many sections.";

    default:
      return (
        error.message ||
        "Unable to upload the statement."
      );
  }
}

// ==========================================
// STANDARD ERROR RESPONSE
// ==========================================

function sendUploadError(res, error) {
  const status =
    error.code === "LIMIT_FILE_SIZE"
      ? 413
      : 400;

  return res.status(status).json({
    success: false,

    code:
      error.code ||
      "UPLOAD_ERROR",

    message:
      getUploadErrorMessage(error),
  });
}

// ==========================================
// SINGLE FILE UPLOAD MIDDLEWARE
// ==========================================

const uploadSingleFile = (
  req,
  res,
  next
) => {
  upload.single("file")(
    req,
    res,
    (error) => {
      // Handle Multer errors.
      if (error) {
        return sendUploadError(
          res,
          error
        );
      }

      try {
        // Validate file content.
        const fileType =
          validateUploadedFile(
            req.file
          );

        // Make detected format available
        // to the import controller.
        req.file.detectedType = fileType;

        // Prepare optional PDF password.
        const password =
          req.body?.password;

        if (
          password !== undefined &&
          (
            typeof password !== "string" ||
            password.length > 256
          )
        ) {
          throw new UploadError(
            "Invalid PDF password field.",
            "INVALID_PASSWORD_FIELD"
          );
        }

        // Keep password temporary.
        // Do not persist it to MongoDB.
        req.importOptions = {
          password:
            fileType === "pdf" &&
            typeof password === "string"
              ? password
              : undefined,
        };

        // Remove password from the
        // standard request body.
        if (
          req.body &&
          Object.hasOwn(
            req.body,
            "password"
          )
        ) {
          delete req.body.password;
        }

        // Continue to importController.

        console.log("[PDF DEBUG]", {
  fileType: req.file?.detectedType,
  passwordReceived: Boolean(
    req.importOptions?.password
  ),
  passwordLength:
    req.importOptions?.password?.length || 0,
});

        return next();
      } catch (validationError) {
        return sendUploadError(
          res,
          validationError
        );
      }
    }
  );
};

// ==========================================
// BACKWARD COMPATIBILITY
// ==========================================

// Existing importRoutes.js imports
// uploadSingleCsv. Preserve this alias.

const uploadSingleCsv =
  uploadSingleFile;

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  upload,
  uploadSingleFile,
  uploadSingleCsv,

  validateExtension,
  validateUploadedFile,

  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE,
};

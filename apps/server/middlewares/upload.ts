import multer from "multer";
import { Request, Response, NextFunction } from "express";
import { PAYLOAD_TOO_LARGE_ERROR } from "@tc/utils/common";

interface UploadOptions {
    maxFiles?: number;
    allowedTypes?: string[];
    maxFileSize?: number;
}

const defaultOptions: UploadOptions = {
    maxFiles: 5,
    maxFileSize: 5 * 1024 * 1024, // 5MB
    allowedTypes: [
        "image/jpeg",
        "image/png",
        "application/zip",
        "application/x-zip",
        "application/x-zip-compressed",
        "application/octet-stream",
        "application/x-rar-compressed",
        "text/plain",
    ],
};

export const createUploadMiddleware = (options: UploadOptions = {}) => {
    const finalOptions = { ...defaultOptions, ...options };

    const middleware = multer({
        storage: multer.memoryStorage(),
        limits: {
            files: finalOptions.maxFiles,
            fileSize: finalOptions.maxFileSize,
        },
        fileFilter: (_req, file, cb) => {
            if (!finalOptions.allowedTypes?.includes(file.mimetype)) {
                cb(new Error("Invalid file type"));
                return;
            }
            cb(null, true);
        },
    }).array("files", finalOptions.maxFiles);

    return (req: Request, res: Response, next: NextFunction): void => {
        // SAFETY: multer's handler requires Response.locals; this app's Response.locals is optional.
        middleware(req, res as never, (err) => {
            if (err instanceof multer.MulterError) {
                if (err.code === "LIMIT_FILE_SIZE") {
                    res.status(413).json({ error: PAYLOAD_TOO_LARGE_ERROR });
                    return;
                }
                res.status(400).json({ error: `Upload error: ${err.message}` });
                return;
            } else if (err) {
                res.status(400).json({ error: err.message });
                return;
            }
            next();
        });
    };
};

/**
 * Files uploaded via `createUploadMiddleware` (which uses `multer().array()`).
 * Multer types `req.files` as `File[] | Record<string, File[]>` to cover `.fields()`; narrow it at runtime.
 */
export const getUploadedFiles = (req: Request): Express.Multer.File[] | undefined =>
    Array.isArray(req.files) ? req.files : undefined;

// For backward compatibility
export const handleUpload = createUploadMiddleware();

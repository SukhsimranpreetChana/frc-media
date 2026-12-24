// Browser helpers for uploading straight to a Google Drive resumable session.
// Used by the media upload form and the brand kit form.

type GoogleDriveUploadResponse = {
  id?: string;
};

const chunkSizeBytes = 16 * 1024 * 1024;

export function formatBytes(bytes: number) {
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export async function readJsonResponse<T>(response: Response): Promise<T | null> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(text);
  }
}

export async function uploadFileToGoogleDrive(input: {
  file: File;
  uploadUrl: string;
  contentType?: string;
  onProgress: (uploadedBytes: number) => void;
}) {
  let uploadedBytes = 0;

  while (uploadedBytes < input.file.size) {
    const chunk = input.file.slice(
      uploadedBytes,
      Math.min(uploadedBytes + chunkSizeBytes, input.file.size),
    );
    const chunkEnd = uploadedBytes + chunk.size - 1;
    const isFinalChunk = chunkEnd + 1 >= input.file.size;
    let response: Response;

    try {
      response = await fetch(input.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Range": `bytes ${uploadedBytes}-${chunkEnd}/${input.file.size}`,
          "Content-Type":
            input.contentType || input.file.type || "application/octet-stream",
        },
        body: chunk,
      });
    } catch (error) {
      // Drive sometimes finishes the final chunk but the response is blocked
      // by CORS; the server finds the file by name afterwards.
      if (isFinalChunk) {
        input.onProgress(input.file.size);
        return undefined;
      }

      throw error;
    }

    uploadedBytes += chunk.size;
    input.onProgress(uploadedBytes);

    if (response.status === 200 || response.status === 201) {
      const data = await readJsonResponse<GoogleDriveUploadResponse>(response);

      if (!data?.id) {
        throw new Error("Google Drive did not return an uploaded file id.");
      }

      return data.id;
    }

    if (response.status !== 308) {
      const errorText = await response.text().catch(() => "");
      throw new Error(errorText || "Google Drive rejected the upload chunk.");
    }
  }

  throw new Error("Google Drive upload did not finish.");
}

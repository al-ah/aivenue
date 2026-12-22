import { IIdeMessenger } from "../../../../context/IdeMessenger";

const IMAGE_RESOLUTION = 1024;

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg",
};

export function getImageMimeTypeForPath(filePath: string): string | undefined {
  const cleaned = filePath.split(/[?#]/)[0].toLowerCase();
  const dotIndex = cleaned.lastIndexOf(".");
  if (dotIndex === -1) {
    return undefined;
  }
  return IMAGE_MIME_BY_EXTENSION[cleaned.slice(dotIndex)];
}

export function getDataUrlForFile(
  file: File,
  img: HTMLImageElement,
): string | undefined {
  const targetWidth = IMAGE_RESOLUTION;
  const targetHeight = IMAGE_RESOLUTION;
  const scaleFactor = Math.min(
    targetWidth / img.width,
    targetHeight / img.height,
  );

  const canvas = document.createElement("canvas");
  canvas.width = img.width * scaleFactor;
  canvas.height = img.height * scaleFactor;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Error getting image data url: 2d context not found");
    return;
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const downsizedDataUrl = canvas.toDataURL("image/jpeg", 0.7);
  return downsizedDataUrl;
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function handleImageFileFromPath(
  ideMessenger: IIdeMessenger,
  filePath: string,
): Promise<[HTMLImageElement, string] | undefined> {
  const mimeType = getImageMimeTypeForPath(filePath);
  if (!mimeType) {
    return undefined;
  }

  const errorMessage = "Could not read this image file.";
  try {
    const base64 = await ideMessenger.ide.readFile(filePath, "base64");
    if (!base64 || !/^[A-Za-z0-9+/=\s]+$/.test(base64)) {
      ideMessenger.post("showToast", ["error", errorMessage]);
      return undefined;
    }
    const blobMime = mimeType === "image/svg" ? "image/svg+xml" : mimeType;
    const blob = base64ToBlob(base64, blobMime);
    const fileName = filePath.split(/[\\/]/).pop() || "image";
    // Use the same file type check list as uploaded images
    const file = new File([blob], fileName, { type: mimeType });
    return await handleImageFile(ideMessenger, file);
  } catch (e) {
    console.error("Error reading image file:", e);
    ideMessenger.post("showToast", ["error", errorMessage]);
    return undefined;
  }
}

export async function handleImageFile(
  ideMessenger: IIdeMessenger,
  file: File,
): Promise<[HTMLImageElement, string] | undefined> {
  let filesize = file.size / 1024 / 1024; // filesize in MB
  // check image type and size
  if (
    [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/svg",
      "image/webp",
    ].includes(file.type) &&
    filesize < 10
  ) {
    // check dimensions
    let _URL = window.URL || window.webkitURL;
    let img = new window.Image();
    img.src = _URL.createObjectURL(file);

    return await new Promise((resolve) => {
      img.onload = function () {
        const dataUrl = getDataUrlForFile(file, img);
        if (!dataUrl) {
          return;
        }

        let image = new window.Image();
        image.src = dataUrl;
        image.onload = function () {
          resolve([image, dataUrl]);
        };
      };
    });
  } else {
    ideMessenger.post("showToast", [
      "error",
      "Images need to be in jpg or png format and less than 10MB in size.",
    ]);
  }
}

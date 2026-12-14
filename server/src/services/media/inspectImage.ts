import crypto from "crypto";
import fs from "fs";

export interface ImageDimensions {
  width: number;
  height: number;
}

/** Return null for undecodable or unsupported image formats. */
export async function inspectImageDimensions(filePath: string): Promise<ImageDimensions | null> {
  try {
    const sharp = (await import("sharp")).default;
    const metadata = await sharp(filePath, { failOn: "none" }).rotate().metadata();
    if (!metadata.width || !metadata.height) return null;
    return { width: metadata.width, height: metadata.height };
  } catch {
    return null;
  }
}

export async function sha256File(filePath: string): Promise<string | null> {
  try {
    const hash = crypto.createHash("sha256");
    await new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(filePath);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", resolve);
      stream.on("error", reject);
    });
    return hash.digest("hex");
  } catch {
    return null;
  }
}


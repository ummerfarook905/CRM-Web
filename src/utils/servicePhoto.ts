import type { AppDispatch } from "../app/Store";
import { setServiceImage } from "../services/ServicesSlice";

/** What the service form wants done with the photo when it is saved. */
export interface ServicePhotoChange {
  file: File | null;
  remove: boolean;
}

export const NO_PHOTO_CHANGE: ServicePhotoChange = { file: null, remove: false };

export const SERVICE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const SERVICE_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Why a chosen file can't be used, or "" when it is fine. */
export function servicePhotoProblem(file: File): string {
  if (!SERVICE_PHOTO_TYPES.includes(file.type)) return "Choose a JPG, PNG or WEBP image.";
  if (file.size > SERVICE_PHOTO_MAX_BYTES) return "This photo is larger than 5 MB. Choose a smaller one.";
  return "";
}

/**
 * Applies the photo choice to a saved service. Returns an error message when
 * the photo step failed (the service itself is already saved), otherwise "".
 */
export async function saveServicePhoto(
  dispatch: AppDispatch,
  serviceId: number | string,
  change: ServicePhotoChange,
): Promise<string> {
  if (!change.file && !change.remove) return "";
  try {
    await dispatch(setServiceImage({ id: serviceId, file: change.file })).unwrap();
    return "";
  } catch (error) {
    return typeof error === "string" ? error : "The service photo could not be saved.";
  }
}

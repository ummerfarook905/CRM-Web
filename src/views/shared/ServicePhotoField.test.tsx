import { configureStore } from "@reduxjs/toolkit";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../../api/axios";
import servicesReducer, { fetchServices } from "../../services/ServicesSlice";
import type { Service } from "../../models/admin/Service";
import { NO_PHOTO_CHANGE, saveServicePhoto, type ServicePhotoChange } from "../../utils/servicePhoto";
import ServicePhotoField from "./ServicePhotoField";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const button = (name: string) => [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === name);
let root: Root | undefined;
let latest: ServicePhotoChange = NO_PHOTO_CHANGE;

function Harness({ currentImage }: { currentImage?: string | null }) {
  const [value, setValue] = useState<ServicePhotoChange>(NO_PHOTO_CHANGE);
  latest = value;
  return <ServicePhotoField currentImage={currentImage} value={value} onChange={setValue} />;
}

const render = async (currentImage?: string | null) => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<Harness currentImage={currentImage} />));
};

const pick = async (file: File) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
};

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  latest = NO_PHOTO_CHANGE;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

it("previews a chosen photo and refuses non-images and files over 5 MB", async () => {
  await render();
  expect(document.body.textContent).toContain("Upload photo");
  expect(document.body.textContent).toContain("No photo yet");

  await pick(new File(["%PDF"], "brochure.pdf", { type: "application/pdf" }));
  expect(document.body.textContent).toContain("Choose a JPG, PNG or WEBP image.");
  expect(latest.file).toBeNull();

  const big = new File(["x"], "huge.jpg", { type: "image/jpeg" });
  Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
  await pick(big);
  expect(document.body.textContent).toContain("larger than 5 MB");
  expect(latest.file).toBeNull();

  const photo = new File(["img"], "ro-plant.jpg", { type: "image/jpeg" });
  await pick(photo);
  expect(latest).toEqual({ file: photo, remove: false });
  expect(document.querySelector("img")?.getAttribute("src")).toBe("blob:preview");
  expect(document.body.textContent).toContain("ro-plant.jpg");
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it("shows the saved photo and marks it for removal", async () => {
  await render("/api/v1/services/images/abc.jpg");
  expect(document.querySelector("img")?.getAttribute("src")).toMatch(/\/api\/v1\/services\/images\/abc\.jpg$/);
  expect(document.body.textContent).toContain("Change photo");
  await act(async () => button("Remove")!.click());
  expect(latest).toEqual({ file: null, remove: true });
  expect(document.querySelector("img")).toBeNull();
  expect(document.body.textContent).toContain("The photo will be removed when you save.");
});

it("uploads or removes the photo for a saved service and updates the list", async () => {
  const store = configureStore({ reducer: { services: servicesReducer } });
  store.dispatch(fetchServices.fulfilled({ items: [{ id: "s1", name: "RO", image: "" } as Service], total: 1 }, "load"));
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { id: "s1", image: "/api/v1/services/images/new.jpg" } } });
  const del = vi.spyOn(api, "delete").mockResolvedValue({ data: { data: { id: "s1", image: null } } });
  const photo = new File(["img"], "ro.jpg", { type: "image/jpeg" });

  expect(await saveServicePhoto(store.dispatch, "s1", NO_PHOTO_CHANGE)).toBe("");
  expect(post).not.toHaveBeenCalled();

  expect(await saveServicePhoto(store.dispatch, "s1", { file: photo, remove: false })).toBe("");
  const [path, form, config] = post.mock.calls[0];
  expect(path).toBe("/services/s1/image");
  expect((form as FormData).get("image")).toBe(photo);
  expect(config).toEqual({ headers: { "Content-Type": "multipart/form-data" } });
  expect(store.getState().services.items[0].image).toBe("/api/v1/services/images/new.jpg");

  expect(await saveServicePhoto(store.dispatch, "s1", { file: null, remove: true })).toBe("");
  expect(del).toHaveBeenCalledWith("/services/s1/image");
  expect(store.getState().services.items[0].image).toBeNull();

  post.mockRejectedValueOnce({ response: { data: { message: "File too large. Maximum size is 5 MB" } } });
  expect(await saveServicePhoto(store.dispatch, "s1", { file: photo, remove: false })).toBe("File too large. Maximum size is 5 MB");
});

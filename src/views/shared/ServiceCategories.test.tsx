import { configureStore } from "@reduxjs/toolkit";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../../api/axios";
import categories, { type Category } from "../../services/CategoriesSlice";
import ServiceCategoriesPanel from "./ServiceCategories";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const button = (name: string) =>
  [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === name)!;
const type = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value);
  element.dispatchEvent(new Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
};
const render = async (items: Category[], canDelete: boolean) => {
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => createRoot(host).render(
    <Provider store={configureStore({ reducer: { categories } })}>
      <ServiceCategoriesPanel categories={items} services={[]} canDelete={canDelete} onNotice={() => {}} />
    </Provider>,
  ));
};

afterEach(() => { document.body.innerHTML = ""; });

it("always shows Add Subcategory, enabled once a category exists", async () => {
  await render([], true);
  expect(button("Add Subcategory").disabled).toBe(true);
});

// canDelete is true for admins and false for managers.
it.each([true, false])("creates a subcategory from the top button (canDelete=%s)", async (canDelete) => {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { data: { id: "s", name: "RO", parentId: "b" } } });
  await render([{ id: "a", name: "Lab", parentId: null }, { id: "b", name: "Water", parentId: null }], canDelete);
  await act(async () => button("Add Subcategory").click());
  const dialog = document.querySelector('[role="dialog"]')!;
  await act(async () => type(dialog.querySelector("select")!, "b"));
  await act(async () => type(dialog.querySelector("input")!, "RO"));
  await act(async () => button("Save").click());
  expect(post).toHaveBeenCalledWith("/service-categories", { name: "RO", parentId: "b" });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

import { CornerDownRight, Edit, FolderTree, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useAppDispatch } from "../../app/Hooks";
import type { Service } from "../../models/admin/Service";
import {
  createCategory,
  deleteCategory,
  updateCategory,
  type Category,
} from "../../services/CategoriesSlice";

const inputStyle =
  "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-400";
const labelStyle = "mb-1.5 block text-xs font-semibold text-slate-700";

const mainCategories = (categories: Category[]) =>
  categories.filter((category) => !category.parentId);
const subcategoriesOf = (categories: Category[], parentId: string) =>
  categories.filter((category) => category.parentId === parentId);
const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Category then subcategory; `value` is the subcategory the service is saved in. */
export function SubcategorySelect({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string;
  onChange: (categoryId: string) => void;
}) {
  const id = useId();
  const selected = categories.find((category) => category.id === value);
  const [pickedMain, setPickedMain] = useState("");
  const mainId = pickedMain || selected?.parentId || selected?.id || "";
  const subcategories = subcategoriesOf(categories, mainId);
  // A service saved before subcategories existed sits on the main category.
  const isDirect = Boolean(selected && !selected.parentId && selected.id === mainId);

  return (
    <>
      <div>
        <label htmlFor={`${id}-main`} className={labelStyle}>Category *</label>
        <select
          id={`${id}-main`}
          required
          value={mainId}
          onChange={(event) => {
            setPickedMain(event.target.value);
            onChange("");
          }}
          className={inputStyle}
        >
          <option value="">Select category</option>
          {mainCategories(categories).map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-sub`} className={labelStyle}>Subcategory *</label>
        <select
          id={`${id}-sub`}
          required
          disabled={!mainId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputStyle}
        >
          <option value="">{mainId ? "Select subcategory" : "Select a category first"}</option>
          {isDirect && <option value={value}>No subcategory</option>}
          {subcategories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        {mainId && subcategories.length === 0 && (
          <p className="mt-1 text-xs text-amber-700">
            This category has no subcategories yet. Add one in the Categories tab.
          </p>
        )}
      </div>
    </>
  );
}

/** parentId: null for a main category, "" while a subcategory's category is unchosen. */
type Editor = { category: Category | null; parentId: string | null; name: string };

export default function ServiceCategoriesPanel({
  categories,
  services,
  canDelete,
  onNotice,
}: {
  categories: Category[];
  services: Service[];
  canDelete: boolean;
  onNotice: (message: string) => void;
}) {
  const dispatch = useAppDispatch();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const countIn = (id: string) =>
    services.filter((service) => service.categoryId === id).length;

  const openEditor = (next: Editor) => {
    setError("");
    setEditor(next);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || saving) return;
    const name = editor.name.trim();
    const label = editor.parentId !== null ? "Subcategory" : "Category";
    if (editor.parentId === "") return setError("Select a category.");
    if (!name) return setError(`Enter a ${label.toLowerCase()} name.`);

    const duplicate = categories.some(
      (category) =>
        category.id !== editor.category?.id &&
        category.parentId === editor.parentId &&
        category.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) return setError(`That ${label.toLowerCase()} already exists here.`);

    const parentId = editor.parentId ?? undefined;
    setSaving(true);
    try {
      if (editor.category) {
        await dispatch(updateCategory({ id: editor.category.id, name, parentId })).unwrap();
      } else {
        await dispatch(createCategory({ name, parentId })).unwrap();
      }
      onNotice(`${label} ${editor.category ? "updated" : "added"} successfully.`);
      setEditor(null);
    } catch (failure) {
      setError(typeof failure === "string" ? failure : `Failed to save the ${label.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (category: Category) => {
    const label = category.parentId ? "subcategory" : "category";
    if (!window.confirm(`Are you sure you want to delete the ${label} "${category.name}"?`)) return;
    try {
      await dispatch(deleteCategory(category.id)).unwrap();
      onNotice(`${category.name} deleted successfully.`);
    } catch (failure) {
      onNotice(typeof failure === "string" ? failure : `Failed to delete the ${label}.`);
    }
  };

  const actions = (category: Category, blockedBy: string) => (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => openEditor({ category, parentId: category.parentId, name: category.name })}
        title="Edit"
        aria-label={`Edit ${category.name}`}
        className="rounded-lg p-2 text-emerald-700 transition hover:bg-emerald-50"
      >
        <Edit size={16} />
      </button>
      {canDelete && (
        <button
          type="button"
          onClick={() => void remove(category)}
          disabled={Boolean(blockedBy)}
          title={blockedBy || "Delete"}
          aria-label={`Delete ${category.name}`}
          className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );

  const mains = mainCategories(categories);

  return (
    <>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold text-slate-900">Service Categories</h2>
          <p className="mt-1 text-xs text-slate-500">
            Add a category, then its subcategories. Services go inside a subcategory.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => openEditor({ category: null, parentId: null, name: "" })}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            <Plus size={16} /> Add Category
          </button>
          <button
            type="button"
            disabled={mains.length === 0}
            title={mains.length === 0 ? "Add a category first" : undefined}
            onClick={() => openEditor({ category: null, parentId: mains.length === 1 ? mains[0].id : "", name: "" })}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={16} /> Add Subcategory
          </button>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        {mains.map((main) => {
          const subcategories = subcategoriesOf(categories, main.id);
          const direct = countIn(main.id);
          const total = subcategories.reduce((sum, sub) => sum + countIn(sub.id), direct);
          return (
            <section key={main.id} aria-label={main.name} className="min-w-0 rounded-xl border border-slate-200">
              <header className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                    <FolderTree size={17} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold text-slate-800">{main.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {plural(subcategories.length, "subcategory", "subcategories")} · {plural(total, "service", "services")}
                    </p>
                  </div>
                </div>
                {actions(
                  main,
                  subcategories.length ? "Delete its subcategories first" : direct ? "Move its services first" : "",
                )}
              </header>
              <ul className="divide-y divide-slate-100">
                {subcategories.map((sub) => {
                  const count = countIn(sub.id);
                  return (
                    <li key={sub.id} className="flex items-center justify-between gap-3 py-2 pl-5 pr-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <CornerDownRight size={14} className="shrink-0 text-slate-300" />
                        <p className="min-w-0 break-words text-sm text-slate-700">{sub.name}</p>
                        <span className="shrink-0 text-xs text-slate-400">{plural(count, "service", "services")}</span>
                      </div>
                      {actions(sub, count ? "Move its services first" : "")}
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                onClick={() => openEditor({ category: null, parentId: main.id, name: "" })}
                aria-label={`Add subcategory to ${main.name}`}
                className="flex w-full items-center gap-2 rounded-b-xl border-t border-slate-100 px-5 py-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                <Plus size={14} /> Add subcategory
              </button>
            </section>
          );
        })}
        {mains.length === 0 && (
          <p className="col-span-full py-8 text-center text-sm text-slate-500">
            No categories yet. Add a category first, then you can add subcategories inside it.
          </p>
        )}
      </div>

      {editor && (
        <EditorDialog
          title={`${editor.category ? "Edit" : "Add"} ${editor.parentId !== null ? "Subcategory" : "Category"}`}
          onClose={() => setEditor(null)}
        >
          <form onSubmit={(event) => void save(event)} className="space-y-4">
            {editor.parentId !== null && (
              <label className="block">
                <span className={labelStyle}>Category *</span>
                <select
                  required
                  value={editor.parentId}
                  onChange={(event) => setEditor({ ...editor, parentId: event.target.value })}
                  className={inputStyle}
                >
                  <option value="">Select category</option>
                  {mains.map((main) => <option key={main.id} value={main.id}>{main.name}</option>)}
                </select>
              </label>
            )}
            <label className="block">
              <span className={labelStyle}>{editor.parentId !== null ? "Subcategory" : "Category"} Name *</span>
              <input
                autoFocus
                required
                maxLength={150}
                value={editor.name}
                onChange={(event) => setEditor({ ...editor, name: event.target.value })}
                placeholder={editor.parentId !== null ? "e.g. RO Service" : "e.g. Water Treatment"}
                className={inputStyle}
              />
            </label>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </EditorDialog>
      )}
    </>
  );
}

function EditorDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="p-4 sm:p-6">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
